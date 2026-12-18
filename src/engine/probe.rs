// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

//! Lock-free live progress probe.
//!
//! The I/O engines bump three relaxed atomic counters per completed I/O inside the
//! measured window. A separate sampler thread reads them a few times per second to derive
//! live MB/s, IOPS, and average latency without touching the hot loop's data structures
//! (no allocation, no locking, no callbacks).

use std::sync::atomic::{AtomicU64, Ordering};

/// Cumulative counters for one benchmark pass, written by the engine thread.
#[derive(Debug, Default)]
pub struct LiveProbe {
    bytes: AtomicU64,
    ios: AtomicU64,
    lat_sum_us: AtomicU64,
}

/// Point-in-time copy of a [`LiveProbe`].
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ProbeSnapshot {
    pub bytes: u64,
    pub ios: u64,
    pub lat_sum_us: u64,
}

impl LiveProbe {
    pub fn new() -> Self {
        Self::default()
    }

    /// Record one completed I/O. Called from the engine hot loop.
    #[inline]
    pub fn record(&self, bytes: u64, latency_us: u64) {
        self.bytes.fetch_add(bytes, Ordering::Relaxed);
        self.ios.fetch_add(1, Ordering::Relaxed);
        self.lat_sum_us.fetch_add(latency_us, Ordering::Relaxed);
    }

    pub fn snapshot(&self) -> ProbeSnapshot {
        ProbeSnapshot {
            bytes: self.bytes.load(Ordering::Relaxed),
            ios: self.ios.load(Ordering::Relaxed),
            lat_sum_us: self.lat_sum_us.load(Ordering::Relaxed),
        }
    }
}

/// Derive `(MB/s, IOPS, average latency in µs)` between two snapshots taken `dt_secs` apart.
/// MB is 1,000,000 bytes, matching the final report.
pub fn window_rates(prev: &ProbeSnapshot, cur: &ProbeSnapshot, dt_secs: f64) -> (f64, f64, f64) {
    if dt_secs <= 0.0 {
        return (0.0, 0.0, 0.0);
    }
    let d_bytes = cur.bytes.saturating_sub(prev.bytes) as f64;
    let d_ios = cur.ios.saturating_sub(prev.ios) as f64;
    let d_lat = cur.lat_sum_us.saturating_sub(prev.lat_sum_us) as f64;
    let mb_s = d_bytes / dt_secs / 1_000_000.0;
    let iops = d_ios / dt_secs;
    let avg_lat_us = if d_ios > 0.0 { d_lat / d_ios } else { 0.0 };
    (mb_s, iops, avg_lat_us)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rates_basic() {
        let p = LiveProbe::new();
        let a = p.snapshot();
        for _ in 0..1000 {
            p.record(4096, 100);
        }
        let b = p.snapshot();
        let (mb_s, iops, lat) = window_rates(&a, &b, 0.5);
        assert!((iops - 2000.0).abs() < 1e-9);
        assert!((mb_s - 8.192).abs() < 1e-9);
        assert!((lat - 100.0).abs() < 1e-9);
    }

    #[test]
    fn zero_window_is_safe() {
        let s = ProbeSnapshot::default();
        assert_eq!(window_rates(&s, &s, 0.0), (0.0, 0.0, 0.0));
        assert_eq!(window_rates(&s, &s, 1.0), (0.0, 0.0, 0.0));
    }
}
