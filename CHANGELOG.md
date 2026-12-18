# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.6] - 2026-12-19
### Fixed
- Cleared stale cached `app/src-tauri/target/release/bundle` outputs before `npm run tauri build` in `release.yml`, matched installer filenames by exact `${ver}`, and verified the decoded `.sig` payload matches `${ver}` so `latest.json` can never point at a previous version's installer.
- Updated `Cargo.lock` compatible dependencies (`serde 1.0.230`, `serde_json 1.0.157`, `chrono 0.4.46`, `windows-sys 0.101.0`, etc.).

## [0.3.5] - 2026-12-19
### Changed
- Upgraded the `windows` crate from `0.62` to `0.101` (`IncursSeekPenalty` check updated for `u8` Win32 `BOOLEAN`).
- Upgraded GitHub Actions workflows to Node 24–native major versions.

## [0.3.4] - 2026-12-19
### Changed
- Switched desktop bento UI to the cohesive dark instrument palette (`#09090b` backdrop, `#111114` frame, `#18181c` cavities, `#23232a` active surfaces, `#38bdf8` live data accent, `#34d399` nominal, `#f59e0b` warning, `#ef4444` critical).
- Configured `release.yml` to automatically create a signed GitHub Release on `main` pushes whenever `Cargo.toml` introduces an untagged strict 3-part semver version.

### Removed
- Removed unused `app/src/components/PreflightBar.tsx`.

## [0.3.3] - 2026-12-19
### Changed
- Redesigned the desktop app UI with a light-frame (`#e4e4e7`) + deep-charcoal bento cavity (`#1b1b1e`) layout, unified proportional corner radii and gutters, sliding pill tab bar, and capsule controls across all four tabs via a shared `BentoLayout` component.

### Removed
- Removed unused `PreflightBar` component after integrating preflight status lines and actions into the bento control zone.

## [0.3.2] - 2026-12-19
### Changed
- Rotated the Tauri updater signing key to a 32-character password-protected keypair and updated the embedded public key.
- Added `*.key` and `*.password.txt` rules to `.gitignore`.

## [0.3.1] - 2026-12-19
### Added
- Signed Tauri v2 auto-updater (`tauri-plugin-updater` + `tauri-plugin-process`) with quiet startup check, header update button, release notes confirmation dialog, download progress indicator, and benchmark-active install guard.
- Unified signed release workflow generating `*.sig` artifacts and `latest.json` alongside CLI and GUI installers.

### Fixed
- Restored the required CI status check name (`fmt / clippy / test`) on `check-core` to match branch protection rules.

## [0.3.0] - 2026-12-19
### Added
- Front-end-agnostic `dspd::api` layer (`BenchConfig`, `BenchEvent`, `CancelToken`, `preflight`, `run`, `export_report`, `sweep_orphans`) and live lock-free throughput probe (`LiveProbe`).
- Markdown report generator (`src/report/markdown.rs`) and orphan benchmark file sweeper.
- Detached Tauri v2 desktop app (`app/`) with React 19, TypeScript, Tailwind v4, Recharts, local latin Poppins & Geist Mono fonts, and `transitions.dev` animations across four tabs: **Benchmark**, **Sustained**, **Telemetry**, and **Reports**.
- Automated CI/CD coverage and Windows installer publishing for both the CLI (`x86_64` / `arm64`) and Desktop GUI (NSIS `*-setup.exe` & MSI with SHA-256 checksums).

### Fixed
- `IoRingEngine::drain_in_flight()` now calls `CancelIoEx` and retries past `WAIT_TIMEOUT` before closing the ring or freeing DMA buffers; cached `IoRingApi::load()` via `OnceLock`.
- `query_seek_penalty()` now validates `bytes_returned` so short descriptors cannot mislabel HDDs as SSDs.
- Read-only benchmark passes skip RNG buffer fill (`AlignedBuffer::new_zeroed()`), thread-level CPU counters isolate the benchmark thread from WebView2/UI threads, and live progress sampling starts after buffer allocation.
- Sustained SLC cliff detection requires a 3-second baseline using the prefix median to ignore noisy first-second spikes; wear estimation weights read-only and mixed stages accurately.
- Removed redundant `package.homepage` warning from `Cargo.toml`.

## [0.2.0] - 2026-11-26
### Added
- Windows 11 `IoRing` storage engine (`--engine ioring`) with runtime symbol resolution and Windows 10 IOCP fallback.
- Domain workload presets (`directstorage`, `llm-stream`, `oltp-db`) and custom mixed Read/Write ratios (`--rw-mix`).
- Sustained sequential write profiler (`--sustained`, `--sustained-duration`) with automatic pseudo-SLC cache cliff detection and inline Unicode sparklines.
- CPU cycle accounting (`Cycles/IO`, `CPU Util`, `IOPS / Core`) and thread affinity pinning (`--affinity`).
- Non-elevated NVMe SMART & thermal throttling telemetry (`NvmeThermalMonitor`).
- Interactive PowerShell launcher (`dspd.ps1`) and Inno Setup Windows installers (`x86_64` and `arm64`) with SHA-256 release checksums.

### Changed
- Switched embedded application manifest to `asInvoker` for non-elevated execution by default.

### Fixed
- Prevented cross-drive `%TEMP%` test-file fallback, dual-block divide-by-zero on undersized files, and multi-pass flush-count truncation.
- Added async IRP cancellation (`CancelIoEx`) and completion draining before buffer release, `OVERLAPPED.Internal` error checks, and upfront CLI parameter validation.

## [0.1.0] - 2026-10-17
### Added
- Independent native Win32 I/O Completion Port (IOCP) storage engine.
- Benchmark profiles (`SEQ1M Q8T1`, `SEQ1M Q1T1`, `RND4K Q32T1`, `RND4K Q1T1`).
- Direct I/O with `FILE_FLAG_NO_BUFFERING` and `FILE_FLAG_WRITE_THROUGH` using sector-aligned `VirtualAlloc` buffers.
- Latency percentile tracking with `hdrhistogram` (average and p99 latency).
- Live progress reporting via `indicatif`.
- CSV and structured JSON report export.
- Physical storage query property detection via `IOCTL_STORAGE_QUERY_PROPERTY`.
- Embedded Administrator manifest via `winres`.
- Full CLI with profile specification flag (`--validate`).
