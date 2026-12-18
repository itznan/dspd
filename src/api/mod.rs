// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Reusable, front-end-agnostic API over dspd's benchmark engines and drive telemetry.
//!
//! Used by the Tauri desktop app (and available to any other host). The CLI in `main.rs`
//! keeps using `runner.rs` unchanged.

pub mod config;
pub mod events;
pub mod session;

pub use config::{
    plan_stages, BenchConfig, BenchMode, CustomProfile, ResolvedConfig, Stage, StageKind,
};
pub use events::{list_profiles, BenchEvent, DriveSummary, Phase, ProfileInfo, SmartSnapshot};
pub use session::{
    drive_smart, export_report, list_drives, preflight, run, sweep_orphans, CancelToken, EventSink,
    ExportFormat, Preflight,
};
