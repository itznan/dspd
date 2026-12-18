// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::Path;
use std::sync::{Arc, Mutex};

use dspd::api::{
    self, BenchConfig, BenchEvent, CancelToken, DriveSummary, ExportFormat, Preflight, ProfileInfo,
    SmartSnapshot,
};
use dspd::report::json::JsonReport;
use tauri::ipc::Channel;
use tauri::State;

#[derive(Default)]
struct SessionState {
    active: Mutex<Option<CancelToken>>,
}

struct ActiveGuard<'a>(&'a SessionState);

impl Drop for ActiveGuard<'_> {
    fn drop(&mut self) {
        *self.0.active.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

#[tauri::command]
fn list_drives(include_removable: bool) -> Vec<DriveSummary> {
    api::list_drives(include_removable)
}

#[tauri::command]
fn list_profiles() -> Vec<ProfileInfo> {
    api::list_profiles()
}

#[tauri::command]
fn drive_smart(letter: String) -> Option<SmartSnapshot> {
    let ch = letter.chars().next()?;
    api::drive_smart(ch)
}

#[tauri::command]
fn preflight(config: BenchConfig) -> Preflight {
    api::preflight(&config)
}

#[tauri::command]
fn sweep_orphans() -> Vec<String> {
    api::sweep_orphans()
        .into_iter()
        .map(|p| p.display().to_string())
        .collect()
}

#[tauri::command]
fn is_running(state: State<'_, Arc<SessionState>>) -> bool {
    state
        .active
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .is_some()
}

#[tauri::command]
fn cancel_benchmark(state: State<'_, Arc<SessionState>>) -> bool {
    let guard = state.active.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(token) = guard.as_ref() {
        token.cancel();
        true
    } else {
        false
    }
}

#[tauri::command]
fn start_benchmark(
    config: BenchConfig,
    on_event: Channel<BenchEvent>,
    state: State<'_, Arc<SessionState>>,
) -> Result<(), String> {
    let token = CancelToken::new();
    {
        let mut guard = state.active.lock().unwrap_or_else(|e| e.into_inner());
        if guard.is_some() {
            return Err("A benchmark is already running.".to_string());
        }
        *guard = Some(token.clone());
    }

    let session = Arc::clone(state.inner());
    let sink: api::EventSink = Arc::new(move |ev: BenchEvent| {
        let _ = on_event.send(ev);
    });
    let err_sink = Arc::clone(&sink);

    std::thread::Builder::new()
        .name("dspd-bench".into())
        .spawn(move || {
            let _active = ActiveGuard(&session);
            if let Err(err) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                let _ = api::run(&config, sink, &token);
            })) {
                let msg = err
                    .downcast_ref::<&str>()
                    .copied()
                    .or_else(|| err.downcast_ref::<String>().map(String::as_str))
                    .unwrap_or("Benchmark worker panicked");
                err_sink(BenchEvent::Error {
                    message: msg.to_string(),
                });
            }
        })
        .map_err(|e| {
            *state.active.lock().unwrap_or_else(|e| e.into_inner()) = None;
            format!("Failed to start benchmark thread: {e}")
        })?;

    Ok(())
}

#[tauri::command]
fn export_report(path: String, report: JsonReport, format: ExportFormat) -> Result<(), String> {
    api::export_report(Path::new(&path), &report, format).map_err(|e| format!("{e:#}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(Arc::new(SessionState::default()))
        .invoke_handler(tauri::generate_handler![
            list_drives,
            list_profiles,
            drive_smart,
            preflight,
            sweep_orphans,
            is_running,
            cancel_benchmark,
            start_benchmark,
            export_report,
        ])
        .run(tauri::generate_context!())
        .expect("error while running dspd desktop");
}
