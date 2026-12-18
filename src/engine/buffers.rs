// SPDX-License-Identifier: MIT
// Copyright (c) 2026 itznan

use std::sync::atomic::{AtomicU64, Ordering};

use anyhow::Result;
use rand_core::{Rng, SeedableRng};
use rand_xoshiro::Xoshiro256PlusPlus;
use windows::Win32::System::Memory::{
    VirtualAlloc, VirtualFree, MEM_COMMIT, MEM_RELEASE, MEM_RESERVE, PAGE_READWRITE,
};

/// A sector-aligned heap buffer allocated directly with Win32 `VirtualAlloc`.
///
/// # Safety invariants
/// - `ptr` is non-null, page-aligned (VirtualAlloc guarantees 64 KiB alignment),
///   which satisfies the 4096-byte alignment requirement for `FILE_FLAG_NO_BUFFERING`.
/// - `size` is a multiple of 4096 bytes.
/// - Exclusive access: each buffer slot is owned exclusively by its in-flight request.
pub struct AlignedBuffer {
    ptr: *mut u8,
    _size: usize,
}

// SAFETY: AlignedBuffer owns its allocation exclusively; no shared aliasing occurs.
unsafe impl Send for AlignedBuffer {}
unsafe impl Sync for AlignedBuffer {}

impl AlignedBuffer {
    /// Allocate `size` zero-filled bytes via `VirtualAlloc` (no RNG fill, for read-only passes).
    #[allow(clippy::manual_is_multiple_of)]
    pub fn new_zeroed(size: usize) -> Result<Self> {
        assert!(
            size > 0 && size % 4096 == 0,
            "Buffer size must be non-zero and sector-aligned (multiple of 4096)"
        );
        // SAFETY: VirtualAlloc MEM_RESERVE | MEM_COMMIT returns zero-initialized, page-aligned memory.
        let ptr = unsafe { VirtualAlloc(None, size, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE) };
        if ptr.is_null() {
            anyhow::bail!("VirtualAlloc failed: {}", std::io::Error::last_os_error());
        }
        Ok(Self {
            ptr: ptr as *mut u8,
            _size: size,
        })
    }

    /// Allocate `size` bytes via `VirtualAlloc` and initialize with non-zero random data.
    /// `size` must be non-zero and a multiple of 4096.
    #[allow(clippy::manual_is_multiple_of)]
    pub fn new_random(size: usize) -> Result<Self> {
        static SEED_SEQ: AtomicU64 = AtomicU64::new(0);
        let buf = Self::new_zeroed(size)?;

        // Fill buffer with distinct pseudo-random data so SSD controllers cannot deduplicate or compress.
        let seq = SEED_SEQ.fetch_add(1, Ordering::Relaxed);
        let seed = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos() as u64)
            .unwrap_or(0x9E3779B97F4A7C15)
            ^ seq.wrapping_mul(0x9E3779B97F4A7C15);
        let mut rng = Xoshiro256PlusPlus::seed_from_u64(seed);

        // SAFETY: buf.ptr is valid for `size` bytes, and u8 has alignment 1.
        let slice = unsafe { std::slice::from_raw_parts_mut(buf.ptr, size) };
        rng.fill_bytes(slice);

        Ok(buf)
    }

    /// Returns the raw pointer to the start of the buffer.
    pub fn as_ptr(&self) -> *mut u8 {
        self.ptr
    }
}

impl Drop for AlignedBuffer {
    fn drop(&mut self) {
        // SAFETY: ptr was allocated by VirtualAlloc with MEM_RESERVE | MEM_COMMIT.
        // size = 0 with MEM_RELEASE releases the entire allocation.
        unsafe {
            let _ = VirtualFree(self.ptr as _, 0, MEM_RELEASE);
        }
    }
}
