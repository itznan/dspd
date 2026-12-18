// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Serializable benchmark configuration for GUI / IPC front-ends, plus validation that
//! mirrors the checks the CLI performs in `main.rs`.

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

use crate::engine::cpu::parse_affinity_mask;
use crate::engine::profile::{Profile, RwMix, ALL_AVAILABLE_PROFILES, ALL_PROFILES};
use crate::engine::sustained::SUSTAINED_BLOCK_SIZE;
use crate::{parse_size, parse_sustained_size};

const GIB: f64 = 1024.0 * 1024.0 * 1024.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BenchMode {
    /// Standard read/write profiles (CrystalDiskMark-style).
    Standard,
    /// Sustained sequential write profiling with SLC cliff detection.
    Sustained,
}

/// User-defined profile. Block size is in bytes and must be a multiple of 4096.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomProfile {
    pub block_size: u64,
    pub queue_depth: usize,
    pub random: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct BenchConfig {
    /// Drive letter, e.g. 'C'.
    pub drive: char,
    pub mode: BenchMode,
    /// Named profile (e.g. "RND4K Q32T1", "directstorage"). `None` runs the 4 standard profiles.
    pub profile: Option<String>,
    /// Overrides `profile` with a custom block size / queue depth.
    pub custom: Option<CustomProfile>,
    /// Test file size, e.g. "1GiB".
    pub size: String,
    pub passes: u32,
    pub duration_secs: u64,
    pub warmup_secs: u64,
    /// "iocp" or "ioring".
    pub engine: String,
    /// Mixed ratio such as "70:30".
    pub rw_mix: Option<String>,
    /// CPU affinity mask or list, e.g. "0-3" or "0xF".
    pub affinity: Option<String>,
    /// Sustained mode target size, e.g. "50" (GiB) or "50GiB".
    pub sustained_size: Option<String>,
    pub sustained_duration_secs: Option<u64>,
    /// Must be true: replaces the CLI's interactive SSD-wear confirmation.
    pub acknowledge_wear: bool,
}

impl Default for BenchConfig {
    fn default() -> Self {
        Self {
            drive: 'C',
            mode: BenchMode::Standard,
            profile: None,
            custom: None,
            size: "1GiB".to_string(),
            passes: 3,
            duration_secs: 5,
            warmup_secs: 1,
            engine: "iocp".to_string(),
            rw_mix: None,
            affinity: None,
            sustained_size: None,
            sustained_duration_secs: None,
            acknowledge_wear: false,
        }
    }
}

/// A fully validated configuration.
#[derive(Debug, Clone)]
pub struct ResolvedConfig {
    pub drive: char,
    pub mode: BenchMode,
    pub profiles: Vec<Profile>,
    pub test_size: u64,
    pub passes: u32,
    pub duration_secs: u64,
    pub warmup_secs: u64,
    pub use_ioring: bool,
    pub rw_mix: Option<RwMix>,
    pub affinity: Option<String>,
    pub sustained_size: u64,
    pub sustained_duration_secs: Option<u64>,
}

/// What a stage measures.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StageKind {
    Read,
    Write,
    Mixed(RwMix),
}

#[derive(Debug, Clone)]
pub struct Stage {
    pub profile: Profile,
    pub kind: StageKind,
}

impl Stage {
    pub fn label(&self) -> String {
        match self.kind {
            StageKind::Read => "Read".to_string(),
            StageKind::Write => "Write".to_string(),
            StageKind::Mixed(m) => format!("Mixed {}:{}", m.read_pct, m.write_pct),
        }
    }
}

fn intern(name: String) -> &'static str {
    static NAMES: OnceLock<Mutex<HashMap<String, &'static str>>> = OnceLock::new();
    let map = NAMES.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = map.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(&existing) = guard.get(&name) {
        return existing;
    }
    let leaked: &'static str = Box::leak(name.clone().into_boxed_str());
    guard.insert(name, leaked);
    leaked
}

impl CustomProfile {
    pub fn validate(&self) -> Result<()> {
        if self.block_size < 4096 || self.block_size & 4095 != 0 {
            anyhow::bail!(
                "Custom block size must be a multiple of 4 KiB (got {} bytes)",
                self.block_size
            );
        }
        if self.block_size > 16 * 1024 * 1024 {
            anyhow::bail!("Custom block size must not exceed 16 MiB");
        }
        if self.queue_depth == 0 || self.queue_depth > 128 {
            anyhow::bail!("Custom queue depth must be between 1 and 128");
        }
        if self.block_size.saturating_mul(self.queue_depth as u64) > 1024 * 1024 * 1024 {
            anyhow::bail!("Block size x queue depth must not exceed 1 GiB of I/O buffers");
        }
        Ok(())
    }

    pub fn to_profile(&self) -> Result<Profile> {
        self.validate()?;
        let bs = if self.block_size >= 1024 * 1024 {
            format!("{}M", self.block_size / (1024 * 1024))
        } else {
            format!("{}K", self.block_size / 1024)
        };
        let name = format!(
            "CUSTOM {}{} Q{}",
            if self.random { "RND" } else { "SEQ" },
            bs,
            self.queue_depth
        );
        Ok(Profile {
            name: intern(name),
            block_size: self.block_size,
            block_size_alt: None,
            queue_depth: self.queue_depth,
            is_random: self.random,
            default_rw_mix: None,
            flush_interval_ios: None,
            is_llm_stream: false,
            is_read_only: false,
        })
    }
}

impl BenchConfig {
    /// Validate and resolve into engine-ready values. Mirrors the CLI's upfront checks.
    pub fn resolve(&self) -> Result<ResolvedConfig> {
        if !self.drive.is_ascii_alphabetic() {
            anyhow::bail!("Invalid drive letter '{}'", self.drive);
        }
        if self.passes == 0 || self.passes > 50 {
            anyhow::bail!("Passes must be between 1 and 50");
        }
        if self.duration_secs == 0 || self.duration_secs > 600 {
            anyhow::bail!("Duration must be between 1 and 600 seconds");
        }
        if self.warmup_secs > 60 {
            anyhow::bail!("Warmup must not exceed 60 seconds");
        }
        if self.sustained_duration_secs == Some(0) {
            anyhow::bail!("Sustained duration must be at least 1 second");
        }
        let engine = self.engine.to_ascii_lowercase();
        if engine != "iocp" && engine != "ioring" {
            anyhow::bail!(
                "Unknown engine '{}'. Valid engines: iocp, ioring",
                self.engine
            );
        }
        let rw_mix = match self
            .rw_mix
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(s) => Some(RwMix::parse(s)?),
            None => None,
        };
        let affinity = self
            .affinity
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        if let Some(ref a) = affinity {
            parse_affinity_mask(a)?;
        }

        let drive = self.drive.to_ascii_uppercase();

        if self.mode == BenchMode::Sustained {
            let sz = match self
                .sustained_size
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                Some(s) => parse_sustained_size(s)?,
                None => parse_size(&self.size)?,
            };
            if sz < SUSTAINED_BLOCK_SIZE {
                anyhow::bail!("Sustained target size must be at least 1 MiB");
            }
            return Ok(ResolvedConfig {
                drive,
                mode: BenchMode::Sustained,
                profiles: Vec::new(),
                test_size: 0,
                passes: 1,
                duration_secs: self.duration_secs,
                warmup_secs: 0,
                use_ioring: false,
                rw_mix: None,
                affinity,
                sustained_size: sz,
                sustained_duration_secs: self.sustained_duration_secs,
            });
        }

        let test_size = parse_size(&self.size)?;
        let profiles: Vec<Profile> = if let Some(custom) = self.custom {
            vec![custom.to_profile()?]
        } else if let Some(name) = self
            .profile
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            vec![ALL_AVAILABLE_PROFILES
                .iter()
                .find(|p| p.name.eq_ignore_ascii_case(name))
                .cloned()
                .with_context(|| {
                    let valid: Vec<&str> = ALL_AVAILABLE_PROFILES.iter().map(|p| p.name).collect();
                    format!(
                        "Unknown profile '{}'. Valid profiles: {}",
                        name,
                        valid.join(", ")
                    )
                })?]
        } else {
            ALL_PROFILES.to_vec()
        };

        for p in &profiles {
            let max_bs = p.block_size.max(p.block_size_alt.unwrap_or(0));
            if test_size < max_bs {
                anyhow::bail!(
                    "Test file size ({} bytes) is smaller than profile '{}' block size ({} bytes)",
                    test_size,
                    p.name,
                    max_bs
                );
            }
        }

        Ok(ResolvedConfig {
            drive,
            mode: BenchMode::Standard,
            profiles,
            test_size,
            passes: self.passes,
            duration_secs: self.duration_secs,
            warmup_secs: self.warmup_secs,
            use_ioring: engine == "ioring",
            rw_mix,
            affinity,
            sustained_size: 0,
            sustained_duration_secs: None,
        })
    }
}

/// Expand profiles into the ordered list of measured stages (same logic as the CLI runner).
pub fn plan_stages(profiles: &[Profile], mix_override: Option<RwMix>) -> Vec<Stage> {
    let mut stages = Vec::new();
    for profile in profiles {
        let effective = mix_override.or(profile.default_rw_mix);
        if let Some(mix) = effective.filter(|m| m.is_mixed()) {
            stages.push(Stage {
                profile: profile.clone(),
                kind: StageKind::Mixed(mix),
            });
        } else if profile.is_read_only || effective.is_some() {
            let is_write = effective.is_some_and(|m| m.write_pct == 100);
            stages.push(Stage {
                profile: profile.clone(),
                kind: if is_write {
                    StageKind::Write
                } else {
                    StageKind::Read
                },
            });
        } else {
            stages.push(Stage {
                profile: profile.clone(),
                kind: StageKind::Read,
            });
            stages.push(Stage {
                profile: profile.clone(),
                kind: StageKind::Write,
            });
        }
    }
    stages
}

impl ResolvedConfig {
    /// Total bytes the run is expected to write, in GiB.
    /// Counts the initial test file once plus each writing stage (weighted by `write_pct`).
    pub fn estimated_write_gib(&self) -> f64 {
        match self.mode {
            BenchMode::Sustained => self.sustained_size as f64 / GIB,
            BenchMode::Standard => {
                let stage_writes: f64 = plan_stages(&self.profiles, self.rw_mix)
                    .into_iter()
                    .map(|s| match s.kind {
                        StageKind::Read => 0.0,
                        StageKind::Write => 1.0,
                        StageKind::Mixed(m) => m.write_pct as f64 / 100.0,
                    })
                    .sum();
                (self.test_size as f64 / GIB) * (1.0 + stage_writes * self.passes as f64)
            }
        }
    }

    /// Bytes of free space the target drive must have (the CLI requires +10% headroom).
    pub fn required_bytes(&self) -> u64 {
        let base = match self.mode {
            BenchMode::Sustained => self.sustained_size,
            BenchMode::Standard => self.test_size,
        };
        (base as f64 * 1.1) as u64
    }
}
