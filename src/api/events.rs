// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Event and info types streamed to GUI front-ends. Everything here is `Serialize`
//! with camelCase fields so it maps directly onto TypeScript.

use serde::Serialize;

use crate::drives::{DriveInfo, NvmeSmartData};
use crate::engine::profile::{Profile, ALL_AVAILABLE_PROFILES, ALL_PROFILES};
use crate::report::json::JsonReport;
use crate::report::ReportRow;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveSummary {
    pub letter: String,
    pub model: String,
    pub bus_type: String,
    pub media_type: String,
    pub capacity_bytes: u64,
    pub free_bytes: u64,
}

impl From<&DriveInfo> for DriveSummary {
    fn from(d: &DriveInfo) -> Self {
        Self {
            letter: d.letter.to_string(),
            model: d.model.clone(),
            bus_type: d.bus_type.to_string(),
            media_type: d.media_type.to_string(),
            capacity_bytes: d.capacity,
            free_bytes: d.free,
        }
    }
}

/// One-shot NVMe SMART snapshot for the drive selector.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartSnapshot {
    pub temp_c: i32,
    pub available_spare_pct: u8,
    pub percentage_used_pct: u8,
    pub warning_temp_time_mins: u32,
    pub critical_temp_time_mins: u32,
}

impl From<NvmeSmartData> for SmartSnapshot {
    fn from(d: NvmeSmartData) -> Self {
        Self {
            temp_c: d.composite_temp_c,
            available_spare_pct: d.available_spare_pct,
            percentage_used_pct: d.percentage_used_pct,
            warning_temp_time_mins: d.warning_temp_time_mins,
            critical_temp_time_mins: d.critical_temp_time_mins,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileInfo {
    pub name: String,
    pub block_size: u64,
    pub block_size_alt: Option<u64>,
    pub queue_depth: usize,
    pub random: bool,
    pub read_only: bool,
    pub default_rw_mix: Option<String>,
    /// True for the four profiles run when no profile is selected.
    pub standard: bool,
    pub description: String,
}

impl ProfileInfo {
    pub fn from_profile(p: &Profile) -> Self {
        let description = match p.name {
            "directstorage" => "32/64 KiB random reads at QD64, GPU asset streaming",
            "llm-stream" => "2 MiB sequential reads at QD8, reports 16 GiB model load time",
            "oltp-db" => "8 KiB random 70:30 mixed R/W at QD32 with periodic flushes",
            _ => "",
        };
        Self {
            name: p.name.to_string(),
            block_size: p.block_size,
            block_size_alt: p.block_size_alt,
            queue_depth: p.queue_depth,
            random: p.is_random,
            read_only: p.is_read_only,
            default_rw_mix: p
                .default_rw_mix
                .map(|m| format!("{}:{}", m.read_pct, m.write_pct)),
            standard: ALL_PROFILES.iter().any(|s| s.name == p.name),
            description: description.to_string(),
        }
    }
}

pub fn list_profiles() -> Vec<ProfileInfo> {
    ALL_AVAILABLE_PROFILES
        .iter()
        .map(ProfileInfo::from_profile)
        .collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    Preparing,
    Warmup,
    Measuring,
}

/// Events streamed during a run, in order. `type` is the discriminator on the wire.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum BenchEvent {
    #[serde(rename_all = "camelCase")]
    Started {
        drive: DriveSummary,
        total_stages: u32,
        passes: u32,
        estimated_write_gib: f64,
        sustained: bool,
    },
    /// Test file is being created.
    #[serde(rename_all = "camelCase")]
    Preparing {
        done_mib: u64,
        total_mib: u64,
    },
    /// A pass of a stage is starting.
    #[serde(rename_all = "camelCase")]
    StageStart {
        stage_index: u32,
        total_stages: u32,
        profile: String,
        direction: String,
        pass: u32,
        passes: u32,
    },
    /// Live sample (about 4 per second). Rates are smoothed over roughly one second.
    #[serde(rename_all = "camelCase")]
    Progress {
        stage_index: u32,
        pass: u32,
        phase: Phase,
        elapsed_secs: f64,
        pass_secs: f64,
        mb_s: f64,
        iops: f64,
        avg_lat_us: f64,
        temp_c: Option<i32>,
    },
    /// Final averaged metrics for one profile direction.
    #[serde(rename_all = "camelCase")]
    StageDone {
        stage_index: u32,
        row: ReportRow,
    },
    /// Sustained write sample, one per second.
    #[serde(rename_all = "camelCase")]
    SustainedProgress {
        elapsed_secs: f64,
        cumulative_gib: f64,
        target_gib: f64,
        mb_s: f64,
        temp_c: Option<i32>,
    },
    Note {
        message: String,
    },
    /// Non-fatal condition (thermal throttling, fallback engine, ...).
    Warning {
        message: String,
    },
    #[serde(rename_all = "camelCase")]
    Finished {
        report: Box<JsonReport>,
        markdown: String,
    },
    Cancelled,
    Error {
        message: String,
    },
}
