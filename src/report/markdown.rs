// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Markdown rendering of a [`JsonReport`] for clipboard copy and file export.

use std::fmt::Write;

use super::json::JsonReport;
use crate::ui::{format_latency, format_latency_u64};

/// Render a benchmark or sustained-write report as GitHub-flavoured Markdown.
pub fn to_markdown(r: &JsonReport) -> String {
    let mut out = String::new();
    let d = &r.drive;
    let _ = writeln!(out, "# dspd report");
    let _ = writeln!(out);
    let _ = writeln!(
        out,
        "**Drive:** {}: {} ({}, {}) - {:.1} GB, {:.1} GB free  ",
        d.letter, d.model, d.bus_type, d.media_type, d.capacity_gb, d.free_gb
    );
    let c = &r.configuration;
    if r.sustained.is_some() {
        let _ = writeln!(
            out,
            "**Test:** sustained write, {:.1} GiB target, max {}s  ",
            c.test_size_gib, c.duration_secs
        );
    } else {
        let _ = writeln!(
            out,
            "**Test:** {:.2} GiB file, {} pass(es) x {}s (warmup {}s)  ",
            c.test_size_gib, c.passes, c.duration_secs, c.warmup_secs
        );
    }
    let _ = writeln!(out, "**When:** {}  ", r.timestamp);
    let _ = writeln!(out, "**Tool:** {} v{}", r.tool, r.version);

    if !r.results.is_empty() {
        let _ = writeln!(out, "\n## Results\n");
        let _ = writeln!(
            out,
            "| Profile | Direction | MB/s | IOPS | Avg lat | p50 | p99 | p99.9 |"
        );
        let _ = writeln!(out, "|---|---|---:|---:|---:|---:|---:|---:|");
        for row in &r.results {
            let _ = writeln!(
                out,
                "| {} | {} | {:.2} | {:.0} | {} | {} | {} | {} |",
                row.profile,
                row.direction,
                row.mb_s,
                row.iops,
                format_latency(row.avg_lat_us),
                format_latency_u64(row.p50_lat_us),
                format_latency_u64(row.p99_lat_us),
                format_latency_u64(row.p999_lat_us)
            );
        }

        if r.results.iter().any(|x| x.cpu_util_pct.is_some()) {
            let _ = writeln!(out, "\n## CPU efficiency\n");
            let _ = writeln!(
                out,
                "| Profile | Direction | CPU util | Cycles/IO | IOPS/core |"
            );
            let _ = writeln!(out, "|---|---|---:|---:|---:|");
            for row in r.results.iter().filter(|x| x.cpu_util_pct.is_some()) {
                let _ = writeln!(
                    out,
                    "| {} | {} | {:.1}% | {} | {:.0} |",
                    row.profile,
                    row.direction,
                    row.cpu_util_pct.unwrap_or(0.0),
                    row.cycles_per_io.unwrap_or(0),
                    row.iops_per_core.unwrap_or(0.0)
                );
            }
        }
    }

    if let Some(s) = &r.sustained {
        let _ = writeln!(out, "\n## Sustained write\n");
        let _ = writeln!(out, "| Metric | Value |");
        let _ = writeln!(out, "|---|---:|");
        let _ = writeln!(out, "| Burst speed | {:.1} MB/s |", s.burst_speed_mb_s);
        match s.slc_cliff_gib {
            Some(g) => {
                let drop = s.cliff_drop_percent.unwrap_or(0.0);
                let _ = writeln!(out, "| SLC cache cliff | {:.1} GiB (-{:.1}%) |", g, drop);
            }
            None => {
                let _ = writeln!(out, "| SLC cache cliff | not detected |");
            }
        }
        if let Some(v) = s.sustained_speed_mb_s {
            let _ = writeln!(out, "| Sustained speed | {:.1} MB/s |", v);
        }
        let _ = writeln!(
            out,
            "| Peak / min | {:.1} / {:.1} MB/s |",
            s.peak_speed_mb_s, s.min_speed_mb_s
        );
        let _ = writeln!(out, "| Stability (CV) | {:.1}% |", s.cv_percent);
        let _ = writeln!(
            out,
            "| Written | {:.1} GiB in {}s |",
            s.total_gib_written, s.duration_secs
        );
    }

    if let Some(t) = &r.thermal {
        let _ = writeln!(out, "\n## Thermal and health\n");
        let _ = writeln!(
            out,
            "- Temperature: {} C start, {} C peak, {} C end{}",
            t.start_temp_c,
            t.peak_temp_c,
            t.end_temp_c,
            if t.throttled {
                " - **thermal throttling likely**"
            } else {
                ""
            }
        );
        let _ = writeln!(
            out,
            "- Available spare: {}% | Life used: {}% | Critical temp time: {} min",
            t.available_spare_pct, t.percentage_used_pct, t.critical_temp_time_end_mins
        );
    }
    out
}
