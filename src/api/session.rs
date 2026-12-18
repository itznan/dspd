// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Run orchestration for GUI hosts: drive discovery, preflight safety checks, a benchmark
//! session that streams [`BenchEvent`]s, cooperative cancellation, and report export.
//!
//! This reuses the same engines, file lifecycle guards, and report builders as the CLI;
//! it only replaces console output and the global Ctrl+C flag with an event sink and a
//! per-run [`CancelToken`].

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

use super::config::{plan_stages, BenchConfig, BenchMode, ResolvedConfig, Stage, StageKind};
use super::events::{BenchEvent, DriveSummary, Phase, SmartSnapshot};
use crate::drives::space::VolumeHandleGuard;
use crate::drives::{self, DriveInfo, NvmeThermalMonitor, THERMAL_THROTTLE_TEMP_THRESHOLD_C};
use crate::engine::cpu::{apply_thread_affinity, parse_affinity_mask, CpuMetrics};
use crate::engine::iocp::IocpEngine;
use crate::engine::ioring::IoRingEngine;
use crate::engine::probe::{window_rates, LiveProbe, ProbeSnapshot};
use crate::engine::stats::{average_passes, PassResult};
use crate::engine::sustained::{analyze_sustained_buckets, run_sustained_write_iocp};
use crate::file::{
    open_benchmark_file, preallocate_test_file, prepare_test_file_with, resolve_test_file_path,
    sweep_orphaned_test_files, FileGuard,
};
use crate::report::csv::{write_csv, write_sustained_csv};
use crate::report::json::{
    build_json_report, build_sustained_json_report, to_json_string, JsonReport,
};
use crate::report::markdown::to_markdown;
use crate::report::ReportRow;

const GIB: f64 = 1024.0 * 1024.0 * 1024.0;

/// Cooperative cancellation flag shared between the UI thread and the benchmark thread.
#[derive(Debug, Clone, Default)]
pub struct CancelToken(Arc<AtomicBool>);

impl CancelToken {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn cancel(&self) {
        self.0.store(true, Ordering::SeqCst);
    }
    pub fn is_cancelled(&self) -> bool {
        self.0.load(Ordering::Relaxed)
    }
    /// Raw flag handed to the engines.
    pub fn flag(&self) -> &AtomicBool {
        &self.0
    }
}

/// Receives events from the benchmark thread and its sampler thread.
pub type EventSink = Arc<dyn Fn(BenchEvent) + Send + Sync>;

fn emit(sink: &EventSink, event: BenchEvent) {
    (**sink)(event);
}

// ---------------------------------------------------------------------------------------
// Drive discovery and telemetry
// ---------------------------------------------------------------------------------------

pub fn list_drives(include_removable: bool) -> Vec<DriveSummary> {
    drives::discover(include_removable)
        .iter()
        .map(DriveSummary::from)
        .collect()
}

fn find_drive(letter: char) -> Option<DriveInfo> {
    drives::discover(true)
        .into_iter()
        .find(|d| d.letter.eq_ignore_ascii_case(&letter))
}

/// One-shot NVMe SMART read. `None` for SATA/USB/virtual drives or when unsupported.
pub fn drive_smart(letter: char) -> Option<SmartSnapshot> {
    let handle = drives::open_telemetry_handle(letter.to_ascii_uppercase()).ok()?;
    let _guard = VolumeHandleGuard(handle);
    drives::query_nvme_smart(handle)
        .ok()
        .map(SmartSnapshot::from)
}

/// Remove benchmark files left by crashed runs (owner process is gone).
pub fn sweep_orphans() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = drives::discover(true)
        .iter()
        .map(|d| PathBuf::from(format!("{}:\\", d.letter)))
        .collect();
    dirs.push(std::env::temp_dir());
    sweep_orphaned_test_files(&dirs)
}

// ---------------------------------------------------------------------------------------
// Preflight
// ---------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preflight {
    /// False when any error blocks the run (including insufficient free space).
    pub ok: bool,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
    pub estimated_write_gib: f64,
    pub required_free_gib: f64,
    pub free_gib: f64,
    pub stage_count: u32,
}

/// Validate a configuration against the selected drive without touching the disk.
pub fn preflight(cfg: &BenchConfig) -> Preflight {
    let mut pf = Preflight {
        ok: false,
        errors: Vec::new(),
        warnings: Vec::new(),
        estimated_write_gib: 0.0,
        required_free_gib: 0.0,
        free_gib: 0.0,
        stage_count: 0,
    };

    let rc = match cfg.resolve() {
        Ok(rc) => rc,
        Err(e) => {
            pf.errors.push(format!("{e:#}"));
            return pf;
        }
    };

    pf.estimated_write_gib = rc.estimated_write_gib();
    pf.stage_count = match rc.mode {
        BenchMode::Standard => plan_stages(&rc.profiles, rc.rw_mix).len() as u32,
        BenchMode::Sustained => 1,
    };
    let required = rc.required_bytes();
    pf.required_free_gib = required as f64 / GIB;

    match find_drive(rc.drive) {
        None => pf
            .errors
            .push(format!("Drive {}: was not found.", rc.drive)),
        Some(d) => {
            pf.free_gib = d.free as f64 / GIB;
            if d.free < required {
                pf.errors.push(format!(
                    "Drive {}: has insufficient free space ({:.2} GiB free, {:.2} GiB required including 10% headroom).",
                    d.letter,
                    d.free as f64 / GIB,
                    required as f64 / GIB
                ));
            } else {
                let after = d.free - required;
                let floor = (d.capacity / 10).max((5.0 * GIB) as u64);
                if after < floor {
                    pf.warnings.push(format!(
                        "Low disk space: only {:.1} GiB would remain free on {}: after the test.",
                        after as f64 / GIB,
                        d.letter
                    ));
                }
            }
        }
    }

    if rc.use_ioring && !IoRingEngine::is_available() {
        pf.warnings
            .push("Windows 11 IoRing is not available on this system; IOCP will be used.".into());
    }

    pf.ok = pf.errors.is_empty();
    pf
}

// ---------------------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------------------

/// Run a benchmark to completion, streaming events to `sink`.
///
/// Always ends with exactly one terminal event (`Finished`, `Cancelled`, or `Error`).
/// The test file is removed on every exit path, including cancellation and unwinding.
pub fn run(cfg: &BenchConfig, sink: EventSink, cancel: &CancelToken) -> Result<()> {
    match run_inner(cfg, &sink, cancel) {
        Ok(Some(report)) => {
            let markdown = to_markdown(&report);
            emit(
                &sink,
                BenchEvent::Finished {
                    report: Box::new(report),
                    markdown,
                },
            );
            Ok(())
        }
        Ok(None) => {
            emit(&sink, BenchEvent::Cancelled);
            Ok(())
        }
        Err(e) => {
            if cancel.is_cancelled() {
                emit(&sink, BenchEvent::Cancelled);
                Ok(())
            } else {
                emit(
                    &sink,
                    BenchEvent::Error {
                        message: format!("{e:#}"),
                    },
                );
                Err(e)
            }
        }
    }
}

fn run_inner(
    cfg: &BenchConfig,
    sink: &EventSink,
    cancel: &CancelToken,
) -> Result<Option<JsonReport>> {
    if !cfg.acknowledge_wear {
        anyhow::bail!("SSD wear acknowledgement is required before running a benchmark");
    }
    let rc = cfg.resolve()?;
    let drive =
        find_drive(rc.drive).with_context(|| format!("Drive {}: was not found", rc.drive))?;

    let required = rc.required_bytes();
    if drive.free < required {
        anyhow::bail!(
            "Drive {}: has insufficient free space ({:.2} GiB free, need {:.2} GiB). Run skipped.",
            drive.letter,
            drive.free as f64 / GIB,
            required as f64 / GIB
        );
    }
    if cancel.is_cancelled() {
        return Ok(None);
    }

    match rc.mode {
        BenchMode::Standard => run_standard(sink, cancel, &drive, &rc),
        BenchMode::Sustained => run_sustained(sink, cancel, &drive, &rc),
    }
}

fn apply_affinity(sink: &EventSink, affinity: Option<&str>) {
    let Some(spec) = affinity else { return };
    match parse_affinity_mask(spec) {
        Ok(mask) => {
            if let Err(e) = apply_thread_affinity(mask) {
                emit(
                    sink,
                    BenchEvent::Warning {
                        message: format!("Failed to apply thread affinity: {e}"),
                    },
                );
            }
        }
        Err(e) => emit(
            sink,
            BenchEvent::Warning {
                message: format!("Invalid affinity '{spec}': {e}"),
            },
        ),
    }
}

fn make_row(
    profile: &str,
    direction: &str,
    (mb_s, iops, avg_lat_us): (f64, f64, f64),
    (p50, p99, p999): (u64, u64, u64),
    cpu: Option<&CpuMetrics>,
) -> ReportRow {
    ReportRow {
        profile: profile.to_string(),
        direction: direction.to_string(),
        mb_s,
        iops,
        p50_lat_us: p50,
        avg_lat_us,
        p99_lat_us: p99,
        p999_lat_us: p999,
        cpu_util_pct: cpu.map(|c| c.cpu_util_pct),
        cycles_per_io: cpu.map(|c| c.cycles_per_io),
        iops_per_core: cpu.map(|c| c.iops_per_core),
    }
}

fn rows_for_stage(stage: &Stage, avg: &PassResult) -> Vec<ReportRow> {
    let p = &stage.profile;
    match stage.kind {
        StageKind::Mixed(_) => vec![
            make_row(
                p.name,
                "Read",
                (avg.read_mb_s(), avg.read_iops(), avg.read_avg_us()),
                (avg.read_p50_us(), avg.read_p99_us(), avg.read_p999_us()),
                None,
            ),
            make_row(
                p.name,
                "Write",
                (avg.write_mb_s(), avg.write_iops(), avg.write_avg_us()),
                (avg.write_p50_us(), avg.write_p99_us(), avg.write_p999_us()),
                avg.cpu.as_ref(),
            ),
        ],
        kind => {
            let direction = if kind == StageKind::Write {
                "Write"
            } else {
                "Read"
            };
            vec![make_row(
                p.name,
                direction,
                (
                    avg.throughput_mb_s(),
                    avg.iops(p.block_size),
                    avg.avg_latency_us(),
                ),
                (
                    avg.p50_latency_us(),
                    avg.p99_latency_us(),
                    avg.p999_latency_us(),
                ),
                avg.cpu.as_ref(),
            )]
        }
    }
}

fn run_standard(
    sink: &EventSink,
    cancel: &CancelToken,
    drive: &DriveInfo,
    rc: &ResolvedConfig,
) -> Result<Option<JsonReport>> {
    let stages = plan_stages(&rc.profiles, rc.rw_mix);
    let total_stages = stages.len() as u32;

    emit(
        sink,
        BenchEvent::Started {
            drive: DriveSummary::from(drive),
            total_stages,
            passes: rc.passes,
            estimated_write_gib: rc.estimated_write_gib(),
            sustained: false,
        },
    );

    let test_file_path = resolve_test_file_path(drive.letter)?;
    // Deletes the file on every exit path, including panic unwinding.
    let _file_guard = FileGuard {
        path: test_file_path.clone(),
    };

    apply_affinity(sink, rc.affinity.as_deref());
    if rc.use_ioring && IoRingEngine::is_available() && !IoRingEngine::supports_writes() {
        emit(
            sink,
            BenchEvent::Warning {
                message: "IoRing write support is unavailable on this OS build; write stages will use IOCP.".into(),
            },
        );
    }

    let monitor = NvmeThermalMonitor::start(drive.letter);

    let prepared = prepare_test_file_with(
        &test_file_path,
        rc.test_size,
        cancel.flag(),
        false,
        |done, total| {
            if done & 7 == 0 || done == total {
                emit(
                    sink,
                    BenchEvent::Preparing {
                        done_mib: done,
                        total_mib: total,
                    },
                );
            }
        },
    );
    if let Err(e) = prepared {
        if cancel.is_cancelled() {
            return Ok(None);
        }
        return Err(e);
    }

    let mut rows: Vec<ReportRow> = Vec::new();
    for (i, stage) in stages.iter().enumerate() {
        if cancel.is_cancelled() {
            return Ok(None);
        }
        let stage_index = i as u32;
        let Some(avg) = run_stage(
            sink,
            cancel,
            &test_file_path,
            rc,
            monitor.as_ref(),
            stage_index,
            total_stages,
            stage,
        )?
        else {
            return Ok(None);
        };

        for row in rows_for_stage(stage, &avg) {
            emit(
                sink,
                BenchEvent::StageDone {
                    stage_index,
                    row: row.clone(),
                },
            );
            rows.push(row);
        }

        if stage.profile.is_llm_stream && stage.kind == StageKind::Read {
            let mb_s = avg.throughput_mb_s();
            if mb_s > 0.0 {
                let secs = (16.0 * GIB) / (mb_s * 1_000_000.0);
                emit(
                    sink,
                    BenchEvent::Note {
                        message: format!("Estimated 16 GiB model load time: ~{secs:.2}s"),
                    },
                );
            }
        }
        if let Some(m) = monitor.as_ref() {
            m.sample();
        }
    }

    if cancel.is_cancelled() {
        return Ok(None);
    }

    let thermal = monitor.map(|m| m.stop());
    Ok(Some(build_json_report(
        &rows,
        drive,
        rc.test_size,
        rc.passes,
        rc.duration_secs,
        rc.warmup_secs,
        thermal,
    )))
}

/// Sets the flag when dropped so the sampler thread always terminates, even on panic.
struct DoneGuard<'a>(&'a AtomicBool);

impl Drop for DoneGuard<'_> {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

#[allow(clippy::too_many_arguments)]
fn run_stage(
    sink: &EventSink,
    cancel: &CancelToken,
    path: &Path,
    rc: &ResolvedConfig,
    monitor: Option<&NvmeThermalMonitor>,
    stage_index: u32,
    total_stages: u32,
    stage: &Stage,
) -> Result<Option<PassResult>> {
    let profile = &stage.profile;
    let (is_write, mix) = match stage.kind {
        StageKind::Read => (false, None),
        StageKind::Write => (true, None),
        StageKind::Mixed(m) => (false, Some(m)),
    };
    let needs_write = is_write
        || mix
            .or(profile.default_rw_mix)
            .is_some_and(|m| m.write_pct > 0);
    let use_ioring = rc.use_ioring
        && IoRingEngine::is_available()
        && (!needs_write || IoRingEngine::supports_writes());
    let total_secs = rc.duration_secs + rc.warmup_secs;

    let mut metrics: Vec<PassResult> = Vec::with_capacity(rc.passes as usize);
    for pass in 1..=rc.passes {
        if cancel.is_cancelled() {
            return Ok(None);
        }
        emit(
            sink,
            BenchEvent::StageStart {
                stage_index,
                total_stages,
                profile: profile.name.to_string(),
                direction: stage.label(),
                pass,
                passes: rc.passes,
            },
        );

        let file = VolumeHandleGuard(open_benchmark_file(path)?);
        let probe = LiveProbe::new();
        let done = AtomicBool::new(false);
        let sampler = Sampler {
            probe: &probe,
            done: &done,
            sink,
            thermal: monitor,
            stage_index,
            pass,
            warmup_secs: rc.warmup_secs as f64,
            total_secs: total_secs as f64,
        };

        let result: Result<PassResult> = if use_ioring {
            IoRingEngine::new_for_io(file.0, rc.test_size, profile, needs_write).and_then(
                |mut engine| {
                    std::thread::scope(|scope| {
                        let _done_guard = DoneGuard(&done);
                        scope.spawn(|| sampler.run());
                        engine.run_pass_probed(
                            total_secs,
                            rc.warmup_secs,
                            is_write,
                            mix,
                            cancel.flag(),
                            Some(&probe),
                        )
                    })
                },
            )
        } else {
            IocpEngine::new_for_io(file.0, rc.test_size, profile, needs_write).and_then(
                |mut engine| {
                    std::thread::scope(|scope| {
                        let _done_guard = DoneGuard(&done);
                        scope.spawn(|| sampler.run());
                        engine.run_pass_probed(
                            total_secs,
                            rc.warmup_secs,
                            is_write,
                            mix,
                            cancel.flag(),
                            Some(&probe),
                        )
                    })
                },
            )
        };
        drop(file);

        let pass_result = result?;
        if cancel.is_cancelled() {
            return Ok(None);
        }
        metrics.push(pass_result);
    }

    Ok(Some(average_passes(&metrics)?))
}

/// Reads the live probe about four times per second and emits smoothed `Progress` events.
struct Sampler<'a> {
    probe: &'a LiveProbe,
    done: &'a AtomicBool,
    sink: &'a EventSink,
    thermal: Option<&'a NvmeThermalMonitor>,
    stage_index: u32,
    pass: u32,
    warmup_secs: f64,
    total_secs: f64,
}

impl Sampler<'_> {
    fn run(&self) {
        const WINDOW: usize = 5; // ~1 second of 250 ms ticks
        let start = Instant::now();
        let mut ring: VecDeque<(f64, ProbeSnapshot)> = VecDeque::with_capacity(WINDOW + 1);
        ring.push_back((0.0, ProbeSnapshot::default()));
        let mut warned_thermal = false;

        loop {
            for _ in 0..10 {
                if self.done.load(Ordering::Relaxed) {
                    return;
                }
                std::thread::sleep(Duration::from_millis(25));
            }

            let t = start.elapsed().as_secs_f64();
            let snap = self.probe.snapshot();
            ring.push_back((t, snap));
            while ring.len() > WINDOW {
                ring.pop_front();
            }
            let (t0, s0) = ring[0];
            let (mb_s, iops, avg_lat_us) = window_rates(&s0, &snap, t - t0);

            let temp_c = self.thermal.map(|m| m.current().0);
            if let Some(tc) = temp_c {
                if tc >= THERMAL_THROTTLE_TEMP_THRESHOLD_C && !warned_thermal {
                    warned_thermal = true;
                    emit(
                        self.sink,
                        BenchEvent::Warning {
                            message: format!(
                                "Drive temperature reached {tc} C; thermal throttling may affect results."
                            ),
                        },
                    );
                }
            }

            emit(
                self.sink,
                BenchEvent::Progress {
                    stage_index: self.stage_index,
                    pass: self.pass,
                    phase: if t < self.warmup_secs {
                        Phase::Warmup
                    } else {
                        Phase::Measuring
                    },
                    elapsed_secs: t,
                    pass_secs: self.total_secs,
                    mb_s,
                    iops,
                    avg_lat_us,
                    temp_c,
                },
            );
        }
    }
}

fn run_sustained(
    sink: &EventSink,
    cancel: &CancelToken,
    drive: &DriveInfo,
    rc: &ResolvedConfig,
) -> Result<Option<JsonReport>> {
    let target = rc.sustained_size;
    let max_secs = rc
        .sustained_duration_secs
        .unwrap_or_else(|| (target / (50 * 1024 * 1024)).clamp(180, 7200));
    let target_gib = target as f64 / GIB;

    emit(
        sink,
        BenchEvent::Started {
            drive: DriveSummary::from(drive),
            total_stages: 1,
            passes: 1,
            estimated_write_gib: rc.estimated_write_gib(),
            sustained: true,
        },
    );

    let test_file_path = resolve_test_file_path(drive.letter)?;
    let _file_guard = FileGuard {
        path: test_file_path.clone(),
    };

    apply_affinity(sink, rc.affinity.as_deref());
    let monitor = NvmeThermalMonitor::start(drive.letter);

    emit(
        sink,
        BenchEvent::Note {
            message: format!("Allocating {target_gib:.1} GiB test file..."),
        },
    );
    preallocate_test_file(&test_file_path, target)?;
    if cancel.is_cancelled() {
        return Ok(None);
    }

    let file = VolumeHandleGuard(open_benchmark_file(&test_file_path)?);
    let start = Instant::now();
    let buckets = run_sustained_write_iocp(file.0, target, max_secs, cancel.flag(), |cum, mb_s| {
        emit(
            sink,
            BenchEvent::SustainedProgress {
                elapsed_secs: start.elapsed().as_secs_f64(),
                cumulative_gib: cum as f64 / GIB,
                target_gib,
                mb_s,
                temp_c: monitor.as_ref().map(|m| m.current().0),
            },
        );
    });
    drop(file);
    let buckets = buckets?;

    if cancel.is_cancelled() {
        return Ok(None);
    }

    let analysis = analyze_sustained_buckets(&buckets);
    let thermal = monitor.map(|m| m.stop());
    Ok(Some(build_sustained_json_report(
        drive, target, max_secs, &analysis, &buckets, thermal,
    )))
}

// ---------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    Json,
    Markdown,
    /// Result rows, or the per-second time series for sustained reports.
    Csv,
}

pub fn export_report(path: &Path, report: &JsonReport, format: ExportFormat) -> Result<()> {
    match format {
        ExportFormat::Json => std::fs::write(path, to_json_string(report)?)
            .with_context(|| format!("Failed to write JSON report to '{}'", path.display())),
        ExportFormat::Markdown => std::fs::write(path, to_markdown(report))
            .with_context(|| format!("Failed to write Markdown report to '{}'", path.display())),
        ExportFormat::Csv => match &report.sustained {
            Some(s) => write_sustained_csv(path, &s.buckets),
            None => write_csv(path, &report.results),
        },
    }
}
