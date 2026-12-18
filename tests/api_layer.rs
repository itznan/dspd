// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Tests for the GUI-facing `dspd::api` layer (config validation, stage planning,
//! serialization shape, markdown export, orphan-file parsing).

use dspd::api::{
    list_profiles, plan_stages, BenchConfig, BenchEvent, BenchMode, CancelToken, CustomProfile,
    StageKind,
};
use dspd::engine::profile::{RwMix, ALL_PROFILES, OLTP_DB};
use dspd::file::parse_test_file_pid;
use dspd::report::json::build_json_report;
use dspd::report::markdown::to_markdown;
use dspd::report::ReportRow;

#[test]
fn default_config_resolves_to_four_standard_profiles() {
    let rc = BenchConfig::default().resolve().unwrap();
    assert_eq!(rc.profiles.len(), 4);
    assert_eq!(rc.test_size, 1024 * 1024 * 1024);
    // 4 profiles x 3 passes + 1 prepare, 1 GiB each (same formula as the CLI prompt).
    assert!((rc.estimated_write_gib() - 13.0).abs() < 1e-9);
}

#[test]
fn validation_rejects_bad_input() {
    let c = BenchConfig {
        passes: 0,
        ..Default::default()
    };
    assert!(c.resolve().is_err());

    let c = BenchConfig {
        engine: "bogus".into(),
        ..Default::default()
    };
    assert!(c.resolve().is_err());

    let c = BenchConfig {
        rw_mix: Some("70:20".into()),
        ..Default::default()
    };
    assert!(c.resolve().is_err());

    let c = BenchConfig {
        profile: Some("nope".into()),
        ..Default::default()
    };
    assert!(c.resolve().is_err());

    let c = BenchConfig {
        size: "1KiB".into(),
        ..Default::default()
    };
    assert!(
        c.resolve().is_err(),
        "file smaller than the profile block size"
    );
}

#[test]
fn custom_profile_validation() {
    let ok = CustomProfile {
        block_size: 128 * 1024,
        queue_depth: 16,
        random: true,
    };
    assert!(ok.to_profile().is_ok());
    assert!(CustomProfile {
        block_size: 1000,
        ..ok
    }
    .to_profile()
    .is_err());
    assert!(CustomProfile {
        queue_depth: 0,
        ..ok
    }
    .to_profile()
    .is_err());
    assert!(CustomProfile {
        queue_depth: 129,
        ..ok
    }
    .to_profile()
    .is_err());
    let name = ok.to_profile().unwrap().name;
    assert_eq!(name, "CUSTOM RND128K Q16");
}

#[test]
fn sustained_mode_resolves() {
    let c = BenchConfig {
        mode: BenchMode::Sustained,
        sustained_size: Some("50".into()),
        ..Default::default()
    };
    let rc = c.resolve().unwrap();
    assert_eq!(rc.sustained_size, 50 * 1024 * 1024 * 1024);
    assert!((rc.estimated_write_gib() - 50.0).abs() < 1e-9);
    assert!(rc.required_bytes() > rc.sustained_size);
}

#[test]
fn stage_planning_matches_cli_logic() {
    // 4 standard profiles -> read + write each.
    assert_eq!(plan_stages(ALL_PROFILES, None).len(), 8);
    // oltp-db defaults to a mixed 70:30 single stage.
    let s = plan_stages(&[OLTP_DB], None);
    assert_eq!(s.len(), 1);
    assert_eq!(
        s[0].kind,
        StageKind::Mixed(RwMix {
            read_pct: 70,
            write_pct: 30
        })
    );
    // Pure write ratio becomes a single write stage.
    let s = plan_stages(
        &ALL_PROFILES[..1],
        Some(RwMix {
            read_pct: 0,
            write_pct: 100,
        }),
    );
    assert_eq!(s.len(), 1);
    assert_eq!(s[0].kind, StageKind::Write);
}

#[test]
fn events_serialize_with_camel_case_and_type_tag() {
    let ev = BenchEvent::Progress {
        stage_index: 1,
        pass: 2,
        phase: dspd::api::Phase::Measuring,
        elapsed_secs: 1.5,
        pass_secs: 6.0,
        mb_s: 100.0,
        iops: 25000.0,
        avg_lat_us: 40.0,
        temp_c: Some(55),
    };
    let v = serde_json::to_value(&ev).unwrap();
    assert_eq!(v["type"], "progress");
    assert_eq!(v["stageIndex"], 1);
    assert_eq!(v["phase"], "measuring");
    assert_eq!(v["tempC"], 55);
    let c = serde_json::to_value(BenchEvent::Cancelled).unwrap();
    assert_eq!(c["type"], "cancelled");
}

#[test]
fn config_deserializes_from_partial_camel_case_json() {
    let c: BenchConfig = serde_json::from_str(
        r#"{"drive":"D","passes":2,"acknowledgeWear":true,"mode":"sustained"}"#,
    )
    .unwrap();
    assert_eq!(c.drive, 'D');
    assert_eq!(c.passes, 2);
    assert!(c.acknowledge_wear);
    assert_eq!(c.mode, BenchMode::Sustained);
    assert_eq!(c.size, "1GiB");
}

#[test]
fn profile_catalog_lists_presets() {
    let p = list_profiles();
    assert_eq!(p.len(), 7);
    assert_eq!(p.iter().filter(|x| x.standard).count(), 4);
}

#[test]
fn cancel_token_is_shared_between_clones() {
    let a = CancelToken::new();
    let b = a.clone();
    assert!(!b.is_cancelled());
    a.cancel();
    assert!(b.is_cancelled());
}

#[test]
fn orphan_file_name_parsing() {
    assert_eq!(parse_test_file_pid("dspd_test_C_1234.dat"), Some(1234));
    assert_eq!(parse_test_file_pid("dspd_test_C_x.dat"), None);
    assert_eq!(parse_test_file_pid("notes.dat"), None);
    assert_eq!(parse_test_file_pid("dspd_test_CC_12.dat"), None);
}

#[test]
fn markdown_report_contains_table() {
    let rows = vec![ReportRow {
        profile: "SEQ1M Q8T1".into(),
        direction: "Read".into(),
        mb_s: 7120.4,
        iops: 6791.0,
        p50_lat_us: 1120,
        avg_lat_us: 1170.0,
        p99_lat_us: 2400,
        p999_lat_us: 3100,
        cpu_util_pct: None,
        cycles_per_io: None,
        iops_per_core: None,
    }];
    let drive = dspd::drives::DriveInfo {
        letter: 'C',
        model: "Test SSD".into(),
        bus_type: dspd::drives::BusType::NVMe,
        media_type: dspd::drives::MediaType::SSD,
        capacity: 1_000_000_000_000,
        free: 500_000_000_000,
    };
    let report = build_json_report(&rows, &drive, 1 << 30, 3, 5, 1, None);
    let md = to_markdown(&report);
    assert!(md.contains("| SEQ1M Q8T1 | Read | 7120.40 |"));
    assert!(md.contains("Test SSD"));
}

#[test]
fn estimated_write_gib_respects_read_only_and_mixed_profiles() {
    let ro = BenchConfig {
        profile: Some("llm-stream".into()),
        size: "1GiB".into(),
        passes: 3,
        ..Default::default()
    }
    .resolve()
    .unwrap();
    assert!((ro.estimated_write_gib() - 1.0).abs() < 1e-6);

    let mixed = BenchConfig {
        profile: Some("oltp-db".into()), // 70:30 R/W mix
        size: "1GiB".into(),
        passes: 2,
        ..Default::default()
    }
    .resolve()
    .unwrap();
    assert!((mixed.estimated_write_gib() - (1.0 + 0.3 * 2.0)).abs() < 1e-6);
}

#[test]
fn run_without_wear_ack_emits_error_and_export_writes_all_formats() {
    let events = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
    let sink_events = std::sync::Arc::clone(&events);
    let sink: dspd::api::EventSink = std::sync::Arc::new(move |ev| {
        sink_events.lock().unwrap().push(ev);
    });
    let res = dspd::api::run(&BenchConfig::default(), sink, &CancelToken::new());
    assert!(res.is_err());
    let recorded = events.lock().unwrap();
    assert_eq!(recorded.len(), 1);
    assert!(matches!(recorded[0], BenchEvent::Error { .. }));

    let rows = vec![ReportRow {
        profile: "SEQ1M Q8T1".into(),
        direction: "Read".into(),
        mb_s: 5000.0,
        iops: 4768.0,
        p50_lat_us: 1000,
        avg_lat_us: 1050.0,
        p99_lat_us: 2000,
        p999_lat_us: 2500,
        cpu_util_pct: None,
        cycles_per_io: None,
        iops_per_core: None,
    }];
    let drive = dspd::drives::DriveInfo {
        letter: 'C',
        model: "Export SSD".into(),
        bus_type: dspd::drives::BusType::NVMe,
        media_type: dspd::drives::MediaType::SSD,
        capacity: 1_000_000_000_000,
        free: 500_000_000_000,
    };
    let report = build_json_report(&rows, &drive, 1 << 30, 1, 5, 1, None);
    let dir = std::env::temp_dir();
    for (ext, fmt) in [
        ("json", dspd::api::ExportFormat::Json),
        ("md", dspd::api::ExportFormat::Markdown),
        ("csv", dspd::api::ExportFormat::Csv),
    ] {
        let path = dir.join(format!("dspd_api_export_test.{ext}"));
        dspd::api::export_report(&path, &report, fmt).unwrap();
        let meta = std::fs::metadata(&path).unwrap();
        assert!(meta.len() > 0, "empty {ext} export");
        let _ = std::fs::remove_file(&path);
    }
}
