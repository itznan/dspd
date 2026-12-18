import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Activity,
  Download,
  FileText,
  Flame,
  Gauge,
  HardDrive,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  BenchmarkTab,
  type StandardRunState,
} from '@/components/BenchmarkTab'
import {
  SustainedTab,
  type SustainedRunState,
} from '@/components/SustainedTab'
import { TelemetryTab } from '@/components/TelemetryTab'
import { ReportsTab } from '@/components/ReportsTab'
import { WearDialog } from '@/components/WearDialog'
import { UpdateDialog } from '@/components/UpdateDialog'
import { formatBytes, tempTone } from '@/lib/format'
import { api } from '@/lib/ipc'
import { checkForUpdate, type Update } from '@/lib/updater'
import type {
  BenchConfig,
  BenchEvent,
  DriveSummary,
  Preflight,
  ProfileInfo,
  SavedReport,
  SmartSnapshot,
  TempPoint,
} from '@/lib/types'

const STORAGE_KEY = 'dspd.savedReports.v1'
const MAX_SAVED_REPORTS = 50
const MAX_LIVE_SAMPLES = 240
const MAX_TEMP_POINTS = 120

const INITIAL_STD: StandardRunState = {
  status: 'idle',
  stageLabel: '',
  stageIndex: 0,
  totalStages: 0,
  pass: 0,
  passes: 0,
  progressPct: 0,
  phase: 'preparing',
  samples: [],
  rows: [],
  notes: [],
  warnings: [],
  error: null,
  lastTempC: null,
}

const INITIAL_SUS: SustainedRunState = {
  status: 'idle',
  elapsedSecs: 0,
  cumulativeGib: 0,
  targetGib: 0,
  lastMbS: 0,
  lastTempC: null,
  samples: [],
  result: null,
  warnings: [],
  notes: [],
  error: null,
}

function loadReports(): SavedReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function clockLabel(): string {
  return new Date().toTimeString().slice(0, 8)
}

export function App() {
  const [tab, setTab] = useState('benchmark')
  const [drives, setDrives] = useState<DriveSummary[]>([])
  const [profiles, setProfiles] = useState<ProfileInfo[]>([])
  const [includeRemovable, setIncludeRemovable] = useState(false)
  const [smart, setSmart] = useState<SmartSnapshot | null>(null)
  const [autoPoll, setAutoPoll] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [tempByDrive, setTempByDrive] = useState<Record<string, TempPoint[]>>({})
  const [toast, setToast] = useState<{ msg: string; isError?: boolean }>({
    msg: '',
  })
  const [toastOpen, setToastOpen] = useState(false)
  const tabsListRef = useRef<HTMLDivElement | null>(null)
  const pillRef = useRef<HTMLSpanElement | null>(null)
  const pillInitRef = useRef(false)

  const [config, setConfig] = useState<BenchConfig>({
    drive: 'C',
    mode: 'standard',
    profile: null,
    custom: null,
    size: '1GiB',
    passes: 3,
    durationSecs: 5,
    warmupSecs: 1,
    engine: 'iocp',
    rwMix: null,
    affinity: null,
    sustainedSize: '50',
    sustainedDurationSecs: null,
    acknowledgeWear: false,
  })

  const [preflight, setPreflight] = useState<Preflight | null>(null)
  const [running, setRunning] = useState(false)
  const [activeMode, setActiveMode] = useState<'standard' | 'sustained' | null>(
    null,
  )
  const [stdState, setStdState] = useState<StandardRunState>(INITIAL_STD)
  const [susState, setSusState] = useState<SustainedRunState>(INITIAL_SUS)
  const [reports, setReports] = useState<SavedReport[]>(loadReports)
  const [wearModalMode, setWearModalMode] = useState<
    'standard' | 'sustained' | null
  >(null)
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null)
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)

  const toastTimer = useRef<number | null>(null)
  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError })
    setToastOpen(true)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastOpen(false), 4000)
  }, [])

  // Sliding tabs pill (transitions.dev 16-tabs-sliding.md)
  const syncPill = useCallback((animate: boolean) => {
    const bar = tabsListRef.current
    const pill = pillRef.current
    if (!bar || !pill) return
    const active = bar.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!active) return
    if (!animate) {
      const prev = pill.style.transition
      pill.style.transition = 'none'
      pill.style.transform = `translateX(${active.offsetLeft}px)`
      pill.style.width = `${active.offsetWidth}px`
      void pill.offsetWidth
      pill.style.transition = prev
    } else {
      pill.style.transform = `translateX(${active.offsetLeft}px)`
      pill.style.width = `${active.offsetWidth}px`
    }
  }, [])

  useLayoutEffect(() => {
    syncPill(pillInitRef.current)
    pillInitRef.current = true
  }, [tab, reports.length, syncPill])

  useEffect(() => {
    const onResize = () => syncPill(false)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [syncPill])

  const pushTemp = useCallback((letter: string, tempC: number) => {
    const pt = { time: clockLabel(), tempC }
    setTempByDrive((prev) => {
      const next = [...(prev[letter] ?? []), pt].slice(-MAX_TEMP_POINTS)
      return { ...prev, [letter]: next }
    })
  }, [])

  const refreshDrives = useCallback(
    async (withRemovable: boolean) => {
      setRefreshing(true)
      try {
        const list = await api.listDrives(withRemovable)
        setDrives(list)
        if (list.length > 0 && !list.some((d) => d.letter === config.drive)) {
          setConfig((c) => ({ ...c, drive: list[0].letter }))
        }
      } catch (e) {
        notify(`Drive scan failed: ${String(e)}`, true)
      } finally {
        setRefreshing(false)
      }
    },
    [config.drive, notify],
  )

  const refreshSmart = useCallback(
    async (letter: string) => {
      try {
        const snap = await api.driveSmart(letter)
        setSmart(snap)
        if (snap) pushTemp(letter, snap.tempC)
      } catch {
        setSmart(null)
      }
    },
    [pushTemp],
  )

  // Initial load: profiles + drives
  useEffect(() => {
    api
      .listProfiles()
      .then(setProfiles)
      .catch((e) => notify(`Failed to load profiles: ${String(e)}`, true))
    api
      .listDrives(false)
      .then((list) => {
        setDrives(list)
        if (list.length > 0) {
          setConfig((c) =>
            list.some((d) => d.letter === c.drive)
              ? c
              : { ...c, drive: list[0].letter },
          )
        }
      })
      .catch((e) => notify(`Drive scan failed: ${String(e)}`, true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Quiet startup update check (errors are intentionally ignored on launch).
  useEffect(() => {
    let active = true
    checkForUpdate()
      .then((u) => {
        if (active && u) setAvailableUpdate(u)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const handleCheckUpdates = useCallback(async () => {
    if (availableUpdate) {
      setUpdateDialogOpen(true)
      return
    }
    setCheckingUpdate(true)
    try {
      const u = await checkForUpdate()
      if (u) {
        setAvailableUpdate(u)
        setUpdateDialogOpen(true)
      } else {
        notify('dspd is up to date.')
      }
    } catch (e) {
      notify(`Update check failed: ${String(e)}`, true)
    } finally {
      setCheckingUpdate(false)
    }
  }, [availableUpdate, notify])

  // Refresh SMART when selected drive changes
  useEffect(() => {
    if (!config.drive) return
    void refreshSmart(config.drive)
  }, [config.drive, refreshSmart])

  // Optional 2s auto-poll
  useEffect(() => {
    if (!autoPoll || !config.drive) return
    const id = window.setInterval(() => {
      void refreshSmart(config.drive)
    }, 2000)
    return () => window.clearInterval(id)
  }, [autoPoll, config.drive, refreshSmart])

  // Debounced preflight check with cancellation for out-of-order responses
  const effectiveMode: 'standard' | 'sustained' =
    tab === 'sustained' ? 'sustained' : 'standard'

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      api
        .preflight({ ...config, mode: effectiveMode })
        .then((res) => {
          if (!cancelled) setPreflight(res)
        })
        .catch(() => {
          if (!cancelled) setPreflight(null)
        })
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [config, effectiveMode])

  // Persist reports
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reports))
    } catch {
      // Ignore quota errors in WebView storage.
    }
  }, [reports])

  const updateConfig = useCallback((patch: Partial<BenchConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }, [])

  const saveReport = useCallback(
    (report: SavedReport['report'], markdown: string) => {
      const entry: SavedReport = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        report,
        markdown,
      }
      setReports((prev) => [entry, ...prev].slice(0, MAX_SAVED_REPORTS))
    },
    [],
  )

  const runSession = useCallback(
    async (mode: 'standard' | 'sustained') => {
      const runCfg: BenchConfig = {
        ...config,
        mode,
        acknowledgeWear: true,
      }

      setRunning(true)
      setActiveMode(mode)
      if (mode === 'standard') {
        setStdState({ ...INITIAL_STD, status: 'starting' })
      } else {
        setSusState({ ...INITIAL_SUS, status: 'allocating' })
      }

      const handleEvent = (ev: BenchEvent) => {
        switch (ev.type) {
          case 'started':
            if (ev.sustained) {
              setSusState((s) => ({ ...s, status: 'running' }))
            } else {
              setStdState((s) => ({
                ...s,
                status: 'running',
                totalStages: ev.totalStages,
                passes: ev.passes,
              }))
            }
            break

          case 'preparing': {
            const pct =
              ev.totalMib > 0 ? (ev.doneMib / ev.totalMib) * 100 : 0
            setStdState((s) => ({
              ...s,
              phase: 'preparing',
              stageLabel: `Preparing ${ev.doneMib}/${ev.totalMib} MiB`,
              progressPct: pct,
            }))
            break
          }

          case 'stageStart':
            setStdState((s) => ({
              ...s,
              stageIndex: ev.stageIndex,
              totalStages: ev.totalStages,
              pass: ev.pass,
              passes: ev.passes,
              stageLabel: `${ev.profile} · ${ev.direction}`,
              phase: 'warmup',
              samples: [],
            }))
            break

          case 'progress': {
            if (ev.tempC != null) pushTemp(runCfg.drive, ev.tempC)
            setStdState((s) => {
              const totalUnits = Math.max(1, s.totalStages * s.passes)
              const doneUnits = ev.stageIndex * s.passes + (ev.pass - 1)
              const passFrac =
                ev.passSecs > 0 ? Math.min(1, ev.elapsedSecs / ev.passSecs) : 0
              const progressPct = ((doneUnits + passFrac) / totalUnits) * 100
              const samples = [
                ...s.samples,
                {
                  t: ev.elapsedSecs,
                  mbS: ev.mbS,
                  iops: ev.iops,
                  avgLatUs: ev.avgLatUs,
                  tempC: ev.tempC,
                  phase: ev.phase,
                },
              ].slice(-MAX_LIVE_SAMPLES)
              return {
                ...s,
                phase: ev.phase,
                progressPct,
                lastTempC: ev.tempC ?? s.lastTempC,
                samples,
              }
            })
            break
          }

          case 'stageDone':
            setStdState((s) => ({ ...s, rows: [...s.rows, ev.row] }))
            break

          case 'sustainedProgress':
            if (ev.tempC != null) pushTemp(runCfg.drive, ev.tempC)
            setSusState((s) => ({
              ...s,
              status: 'running',
              elapsedSecs: ev.elapsedSecs,
              cumulativeGib: ev.cumulativeGib,
              targetGib: ev.targetGib,
              lastMbS: ev.mbS,
              lastTempC: ev.tempC ?? s.lastTempC,
              samples: [
                ...s.samples,
                {
                  elapsedSecs: ev.elapsedSecs,
                  cumulativeGib: ev.cumulativeGib,
                  targetGib: ev.targetGib,
                  mbS: ev.mbS,
                  tempC: ev.tempC,
                },
              ],
            }))
            break

          case 'note':
            if (mode === 'standard') {
              setStdState((s) => ({ ...s, notes: [...s.notes, ev.message] }))
            } else {
              setSusState((s) => ({ ...s, notes: [...s.notes, ev.message] }))
            }
            break

          case 'warning':
            if (mode === 'standard') {
              setStdState((s) => ({
                ...s,
                warnings: [...s.warnings, ev.message],
              }))
            } else {
              setSusState((s) => ({
                ...s,
                warnings: [...s.warnings, ev.message],
              }))
            }
            break

          case 'finished':
            saveReport(ev.report, ev.markdown)
            if (mode === 'standard') {
              setStdState((s) => ({
                ...s,
                status: 'complete',
                progressPct: 100,
              }))
            } else {
              setSusState((s) => ({
                ...s,
                status: 'complete',
                result: ev.report.sustained ?? null,
                cumulativeGib:
                  ev.report.sustained?.total_gib_written ?? s.cumulativeGib,
              }))
            }
            setRunning(false)
            setActiveMode(null)
            notify('Run complete — report saved.')
            void refreshSmart(runCfg.drive)
            void refreshDrives(includeRemovable)
            break

          case 'cancelled':
            if (mode === 'standard') {
              setStdState((s) => ({ ...s, status: 'cancelled' }))
            } else {
              setSusState((s) => ({ ...s, status: 'cancelled' }))
            }
            setRunning(false)
            setActiveMode(null)
            notify('Benchmark cancelled.')
            void refreshDrives(includeRemovable)
            break

          case 'error':
            if (mode === 'standard') {
              setStdState((s) => ({ ...s, status: 'error', error: ev.message }))
            } else {
              setSusState((s) => ({ ...s, status: 'error', error: ev.message }))
            }
            setRunning(false)
            setActiveMode(null)
            notify(ev.message, true)
            void refreshDrives(includeRemovable)
            break
        }
      }

      try {
        await api.startBenchmark(runCfg, handleEvent)
      } catch (e) {
        const msg = String(e)
        if (mode === 'standard') {
          setStdState((s) => ({ ...s, status: 'error', error: msg }))
        } else {
          setSusState((s) => ({ ...s, status: 'error', error: msg }))
        }
        setRunning(false)
        setActiveMode(null)
        notify(msg, true)
      }
    },
    [
      config,
      includeRemovable,
      notify,
      pushTemp,
      refreshDrives,
      refreshSmart,
      saveReport,
    ],
  )

  const handleCancel = useCallback(async () => {
    try {
      await api.cancelBenchmark()
    } catch (e) {
      notify(`Failed to cancel: ${String(e)}`, true)
    }
  }, [notify])

  const handleSweep = useCallback(async () => {
    try {
      const removed = await api.sweepOrphans()
      notify(
        removed.length === 0
          ? 'No orphaned test files found.'
          : `Removed ${removed.length} orphaned test file(s).`,
      )
    } catch (e) {
      notify(`Sweep failed: ${String(e)}`, true)
    }
  }, [notify])

  const selectedDrive = drives.find((d) => d.letter === config.drive) ?? null
  const tone = tempTone(smart?.tempC ?? null)

  return (
    <div className="flex h-screen w-screen bg-shell-backdrop p-[var(--bento-gap)]">
      {/* Outer light rounded bento frame matching reference */}
      <div className="bento-frame flex h-full w-full min-h-0 min-w-0 flex-col gap-[var(--bento-gap)] overflow-hidden shadow-2xl">
        {/* Top bar: 4-pill tab track (left) + dark header capsule & utility pills (right) */}
        <header className="flex shrink-0 flex-wrap items-center gap-[var(--bento-gap)]">
          <Tabs value={tab} onValueChange={setTab} className="shrink-0">
            <TabsList ref={tabsListRef}>
              <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
              <TabsTrigger value="benchmark">
                <Gauge className="h-3.5 w-3.5" />
                <span>Bench</span>
              </TabsTrigger>
              <TabsTrigger value="sustained">
                <Flame className="h-3.5 w-3.5" />
                <span>Sustained</span>
              </TabsTrigger>
              <TabsTrigger value="telemetry">
                <Activity className="h-3.5 w-3.5" />
                <span>Telemetry</span>
              </TabsTrigger>
              <TabsTrigger value="reports">
                <FileText className="h-3.5 w-3.5" />
                <span>Reports</span>
                {reports.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-current/15 px-1.5 font-mono text-[9px] leading-tight tabular-nums">
                    {reports.length}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Right dark header bar with top-right utility notch */}
          <div className="flex flex-1 min-w-[260px] items-center justify-between gap-2 rounded-full border border-cavity-border bg-cavity px-4 py-1.5 text-[#f4f4f5]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-sm font-bold tracking-tight text-[#f4f4f5]">
                dspd
              </span>
              <span className="font-mono text-[10px] text-[#6b7280]">v0.3.4</span>
              {smart && (
                <Badge
                  variant={
                    tone === 'crit'
                      ? 'destructive'
                      : tone === 'warn'
                        ? 'warning'
                        : 'nominal'
                  }
                  className="ml-1"
                >
                  {smart.tempC}°C
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <HardDrive className="hidden h-3.5 w-3.5 text-[#6b7280] sm:block" />
              <Select
                disabled={running}
                value={config.drive}
                onValueChange={(val) => updateConfig({ drive: val })}
              >
                <SelectTrigger className="h-7 w-[clamp(140px,18vw,230px)] border-cavity-raised-border bg-cavity-raised font-mono text-[11px] hover:bg-[#2a2a33]">
                  <SelectValue placeholder="Drive" />
                </SelectTrigger>
                <SelectContent>
                  {drives.map((d) => (
                    <SelectItem
                      key={d.letter}
                      value={d.letter}
                      className="font-mono text-[11px]"
                    >
                      {d.letter}: {d.model} ({formatBytes(d.freeBytes)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <button
                type="button"
                title="Refresh drives"
                disabled={refreshing}
                onClick={() => {
                  void refreshDrives(includeRemovable)
                  void refreshSmart(config.drive)
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-cavity-raised-border bg-surface-dim text-[#9ca3af] transition-colors hover:bg-surface-dim-hover hover:text-[#f4f4f5] disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
              </button>

              <button
                type="button"
                title="Sweep orphaned test files"
                disabled={running}
                onClick={() => void handleSweep()}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-cavity-raised-border bg-surface-dim text-[#9ca3af] transition-colors hover:bg-surface-dim-hover hover:text-[#f4f4f5] disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                title={
                  availableUpdate
                    ? `Update available: v${availableUpdate.version}`
                    : 'Check for updates'
                }
                disabled={checkingUpdate}
                onClick={() => void handleCheckUpdates()}
                className="relative flex h-7 w-7 items-center justify-center rounded-full border border-cavity-raised-border bg-surface-dim text-[#9ca3af] transition-colors hover:bg-surface-dim-hover hover:text-[#f4f4f5] disabled:opacity-45 cursor-pointer"
              >
                <Download
                  className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-pulse' : ''}`}
                />
                {availableUpdate && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#f59e0b] ring-2 ring-cavity"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main L-shaped bento content area */}
        <main className="flex flex-1 min-h-0 flex-col overflow-hidden">
          <Tabs
            value={tab}
            onValueChange={setTab}
            className="flex h-full min-h-0 flex-col"
          >
            <TabsContent
              value="benchmark"
              className="flex-1 min-h-0 data-[state=inactive]:hidden"
            >
              <BenchmarkTab
                config={config}
                onChange={updateConfig}
                profiles={profiles}
                preflight={effectiveMode === 'standard' ? preflight : null}
                running={running}
                activeMode={activeMode}
                state={stdState}
                onStart={() => setWearModalMode('standard')}
                onCancel={() => void handleCancel()}
              />
            </TabsContent>

            <TabsContent
              value="sustained"
              className="flex-1 min-h-0 data-[state=inactive]:hidden"
            >
              <SustainedTab
                config={config}
                onChange={updateConfig}
                preflight={effectiveMode === 'sustained' ? preflight : null}
                running={running}
                activeMode={activeMode}
                state={susState}
                onStart={() => setWearModalMode('sustained')}
                onCancel={() => void handleCancel()}
              />
            </TabsContent>

            <TabsContent
              value="telemetry"
              className="flex-1 min-h-0 data-[state=inactive]:hidden"
            >
              <TelemetryTab
                drives={drives}
                selectedDrive={config.drive}
                onSelectDrive={(letter) => updateConfig({ drive: letter })}
                includeRemovable={includeRemovable}
                onToggleRemovable={(checked) => {
                  setIncludeRemovable(checked)
                  void refreshDrives(checked)
                }}
                smart={smart}
                autoPoll={autoPoll}
                onToggleAutoPoll={setAutoPoll}
                tempHistory={tempByDrive[config.drive] ?? []}
                onRefresh={() => {
                  void refreshDrives(includeRemovable)
                  void refreshSmart(config.drive)
                }}
                refreshing={refreshing}
              />
            </TabsContent>

            <TabsContent
              value="reports"
              className="flex-1 min-h-0 data-[state=inactive]:hidden"
            >
              <ReportsTab
                reports={reports}
                onDelete={(id) =>
                  setReports((prev) => prev.filter((r) => r.id !== id))
                }
                onNotify={notify}
              />
            </TabsContent>
          </Tabs>
        </main>
      </div>

      {/* Toast (transitions.dev 22-toast.md) */}
      <div
        role="status"
        aria-live="polite"
        className={`t-toast fixed bottom-6 right-6 z-50 rounded-full border px-4 py-2 font-mono text-xs shadow-2xl ${
          toastOpen ? 'is-open' : ''
        } ${
          toast.isError
            ? 'border-[#ef4444]/35 bg-[#231416] text-[#f87171]'
            : 'border-cavity-raised-border bg-cavity-raised text-[#f4f4f5]'
        }`}
      >
        {toast.msg}
      </div>

      <WearDialog
        open={wearModalMode != null}
        onOpenChange={(open) => {
          if (!open) setWearModalMode(null)
        }}
        drive={selectedDrive}
        estimatedWriteGib={preflight?.estimatedWriteGib ?? 0}
        mode={wearModalMode ?? 'standard'}
        onConfirm={() => {
          const mode = wearModalMode
          setWearModalMode(null)
          if (mode) void runSession(mode)
        }}
      />

      <UpdateDialog
        open={updateDialogOpen}
        onOpenChange={setUpdateDialogOpen}
        update={availableUpdate}
        running={running}
      />
    </div>
  )
}
