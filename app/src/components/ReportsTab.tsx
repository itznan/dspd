import { useState } from 'react'
import { Check, Copy, Download, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { BentoLayout } from '@/components/BentoLayout'
import { formatLatencyUs, formatNumber } from '@/lib/format'
import { api } from '@/lib/ipc'
import type { ExportFormat, SavedReport } from '@/lib/types'

interface ReportsTabProps {
  reports: SavedReport[]
  onDelete: (id: string) => void
  onNotify: (msg: string, isError?: boolean) => void
}

export function ReportsTab({ reports, onDelete, onNotify }: ReportsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    reports[0]?.id ?? null,
  )
  const [copied, setCopied] = useState(false)
  const [view, setView] = useState<'table' | 'markdown'>('table')

  const active =
    reports.find((r) => r.id === selectedId) ?? reports[0] ?? null
  const throttledCount = reports.filter((r) => r.report.thermal?.throttled).length

  const handleCopy = async () => {
    if (!active) return
    try {
      await navigator.clipboard.writeText(active.markdown)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      onNotify('Clipboard copy failed.', true)
    }
  }

  const handleExport = async (format: ExportFormat) => {
    if (!active) return
    try {
      const saved = await api.exportReport(active.report, format)
      if (saved) onNotify(`Exported ${format.toUpperCase()} to ${saved}`)
    } catch (e) {
      onNotify(`Export failed: ${String(e)}`, true)
    }
  }

  const tiles: [
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit' },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit' },
    { label: string; value: string; pill: string; tone?: 'normal' | 'nominal' | 'warn' | 'crit' },
  ] = [
    {
      label: 'Saved',
      value: String(reports.length),
      pill: 'REPORTS',
    },
    {
      label: 'Active',
      value: active ? `${active.report.drive.letter}:` : '—',
      pill: active?.report.sustained ? 'SUST' : 'STD',
      tone: active?.report.sustained ? 'warn' : 'normal',
    },
    {
      label: 'Throttled',
      value: String(throttledCount),
      pill: throttledCount > 0 ? 'ALERT' : 'OK',
      tone: throttledCount > 0 ? 'crit' : 'nominal',
    },
  ]

  const controls = (
    <>
      <div className="flex flex-1 min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5">
        {reports.length === 0 ? (
          <div className="rounded-[18px] border border-cavity-border bg-surface-dim p-4 text-center text-xs text-[#6b7280]">
            Completed runs save here automatically.
          </div>
        ) : (
          reports.map((entry) => {
            const isSelected = active?.id === entry.id
            const r = entry.report
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedId(entry.id)}
                className={`flex flex-col gap-1 rounded-[18px] border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-cavity-raised-border bg-cavity-raised text-[#f4f4f5]'
                    : 'border-cavity-raised bg-surface-dim text-[#f4f4f5] hover:bg-surface-dim-hover'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-semibold">
                    {r.drive.letter}: {r.drive.model}
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                      r.sustained
                        ? 'border-[#f59e0b]/35 bg-[#f59e0b]/14 text-[#fbbf24]'
                        : isSelected
                          ? 'border-transparent bg-[#f4f4f5] text-[#09090b]'
                          : 'border-cavity-raised-border bg-cavity text-[#9ca3af]'
                    }`}
                  >
                    {r.sustained ? 'SUST' : 'STD'}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[#6b7280]">
                  <span>{r.timestamp.slice(0, 19).replace('T', ' ')}</span>
                  <span className="text-[#9ca3af]">
                    {r.sustained
                      ? `${r.sustained.total_gib_written.toFixed(1)}G`
                      : `${r.results.length} rows`}
                  </span>
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* Bottom compact pill export actions */}
      <div className="flex flex-wrap gap-1.5 pt-2">
        <button
          type="button"
          disabled={!active}
          onClick={() => void handleCopy()}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f4f4f5] px-3.5 font-mono text-[10px] font-semibold text-[#09090b] hover:bg-white disabled:opacity-35 cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy MD'}
        </button>
        <button
          type="button"
          disabled={!active}
          onClick={() => void handleExport('json')}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-cavity-raised-border bg-surface-dim px-3 font-mono text-[10px] font-semibold text-[#f4f4f5] hover:bg-surface-dim-hover disabled:opacity-35 cursor-pointer"
        >
          <Download className="h-3 w-3" />
          JSON
        </button>
        <button
          type="button"
          disabled={!active}
          onClick={() => void handleExport('csv')}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-cavity-raised-border bg-surface-dim px-3 font-mono text-[10px] font-semibold text-[#f4f4f5] hover:bg-surface-dim-hover disabled:opacity-35 cursor-pointer"
        >
          <Download className="h-3 w-3" />
          CSV
        </button>
        <button
          type="button"
          disabled={!active}
          onClick={() => void handleExport('markdown')}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-cavity-raised-border bg-surface-dim px-3 font-mono text-[10px] font-semibold text-[#f4f4f5] hover:bg-surface-dim-hover disabled:opacity-35 cursor-pointer"
        >
          <Download className="h-3 w-3" />
          MD
        </button>
      </div>
    </>
  )

  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider">
            {active
              ? `${active.report.drive.letter}: ${active.report.drive.model}`
              : 'Report Detail'}
          </span>
          {active?.report.thermal?.throttled && (
            <Badge variant="destructive">THROTTLED</Badge>
          )}
        </div>
        {active && (
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-full border border-cavity-border bg-surface-dim p-0.5">
              <button
                type="button"
                onClick={() => setView('table')}
                className={`rounded-full px-3 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                  view === 'table'
                    ? 'bg-[#f4f4f5] text-[#09090b]'
                    : 'text-[#9ca3af] hover:text-[#f4f4f5]'
                }`}
              >
                VIEW
              </button>
              <button
                type="button"
                onClick={() => setView('markdown')}
                className={`rounded-full px-3 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                  view === 'markdown'
                    ? 'bg-[#f4f4f5] text-[#09090b]'
                    : 'text-[#9ca3af] hover:text-[#f4f4f5]'
                }`}
              >
                MD
              </button>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-[#9ca3af] hover:text-[#f87171]"
              title="Delete report"
              onClick={() => {
                onDelete(active.id)
                if (selectedId === active.id) setSelectedId(null)
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto rounded-[16px] border border-cavity-border bg-surface-dim p-4">
        {!active ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <span className="cavity-pill px-3 py-1 font-mono text-[10px] font-semibold uppercase">
              Empty
            </span>
            <p className="max-w-xs text-xs text-[#9ca3af]">
              Select a saved report on the left to inspect metrics or export to
              JSON, CSV, or Markdown.
            </p>
          </div>
        ) : view === 'markdown' ? (
          <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#f4f4f5]">
            {active.markdown}
          </pre>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-full border border-cavity-border bg-cavity px-4 py-2 font-mono text-[11px] text-[#6b7280] tabular-nums">
              <span>
                WHEN{' '}
                <span className="text-[#f4f4f5]">
                  {active.report.timestamp.slice(0, 19).replace('T', ' ')}
                </span>
              </span>
              <span>
                SIZE{' '}
                <span className="text-[#f4f4f5]">
                  {active.report.configuration.test_size_gib.toFixed(2)} GiB
                </span>
              </span>
              <span>
                BUS{' '}
                <span className="text-[#f4f4f5]">
                  {active.report.drive.bus_type} / {active.report.drive.media_type}
                </span>
              </span>
              {active.report.thermal && (
                <span>
                  TEMP{' '}
                  <span
                    className={
                      active.report.thermal.throttled
                        ? 'text-[#f87171]'
                        : 'text-[#34d399]'
                    }
                  >
                    {active.report.thermal.start_temp_c}° →{' '}
                    {active.report.thermal.peak_temp_c}° →{' '}
                    {active.report.thermal.end_temp_c}°C
                  </span>
                </span>
              )}
            </div>

            {active.report.sustained ? (
              <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums md:grid-cols-3">
                <Kv
                  k="Burst Speed"
                  v={`${formatNumber(active.report.sustained.burst_speed_mb_s, 1)} MB/s`}
                />
                <Kv
                  k="SLC Cliff"
                  v={
                    active.report.sustained.slc_cliff_gib != null
                      ? `${active.report.sustained.slc_cliff_gib.toFixed(1)} GiB (-${(active.report.sustained.cliff_drop_percent ?? 0).toFixed(1)}%)`
                      : 'Not detected'
                  }
                  warn={active.report.sustained.slc_cliff_gib != null}
                />
                <Kv
                  k="Sustained"
                  v={
                    active.report.sustained.sustained_speed_mb_s != null
                      ? `${formatNumber(active.report.sustained.sustained_speed_mb_s, 1)} MB/s`
                      : '—'
                  }
                />
                <Kv
                  k="Peak / Min"
                  v={`${formatNumber(active.report.sustained.peak_speed_mb_s, 0)} / ${formatNumber(active.report.sustained.min_speed_mb_s, 0)} MB/s`}
                />
                <Kv
                  k="Stability (CV)"
                  v={`${active.report.sustained.cv_percent.toFixed(1)}%`}
                />
                <Kv
                  k="Total Written"
                  v={`${active.report.sustained.total_gib_written.toFixed(1)} GiB / ${active.report.sustained.duration_secs}s`}
                />
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[14px] border border-cavity-border bg-cavity">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-cavity-border font-mono text-[10px] uppercase text-[#6b7280]">
                      <th className="px-3.5 py-2.5 font-medium">Profile</th>
                      <th className="px-2 py-2.5 font-medium">Dir</th>
                      <th className="px-2 py-2.5 text-right font-medium">MB/s</th>
                      <th className="px-2 py-2.5 text-right font-medium">IOPS</th>
                      <th className="px-2 py-2.5 text-right font-medium">Avg</th>
                      <th className="px-2 py-2.5 text-right font-medium">p50</th>
                      <th className="px-2 py-2.5 text-right font-medium">p99</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">p99.9</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    {active.report.results.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b border-cavity-border/50 last:border-0 hover:bg-surface-dim-hover"
                      >
                        <td className="px-3.5 py-2 text-[#f4f4f5]">{row.profile}</td>
                        <td className="px-2 py-2 text-[#9ca3af]">{row.direction}</td>
                        <td className="px-2 py-2 text-right font-semibold text-[#f4f4f5]">
                          {formatNumber(row.mb_s, 1)}
                        </td>
                        <td className="px-2 py-2 text-right text-[#9ca3af]">
                          {formatNumber(row.iops, 0)}
                        </td>
                        <td className="px-2 py-2 text-right text-[#9ca3af]">
                          {formatLatencyUs(row.avg_lat_us)}
                        </td>
                        <td className="px-2 py-2 text-right text-[#6b7280]">
                          {formatLatencyUs(row.p50_lat_us)}
                        </td>
                        <td className="px-2 py-2 text-right text-[#6b7280]">
                          {formatLatencyUs(row.p99_lat_us)}
                        </td>
                        <td className="px-3.5 py-2 text-right text-[#6b7280]">
                          {formatLatencyUs(row.p999_lat_us)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )

  return <BentoLayout tiles={tiles} controls={controls} canvas={canvas} />
}

function Kv({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div
      className={`rounded-[16px] border p-3.5 ${
        warn
          ? 'border-[#f59e0b]/35 bg-[#f59e0b]/14'
          : 'border-cavity-border bg-cavity'
      }`}
    >
      <div className="font-sans text-[10px] uppercase tracking-wider text-[#6b7280]">
        {k}
      </div>
      <div
        className={`mt-1 font-semibold ${
          warn ? 'text-[#fbbf24]' : 'text-[#f4f4f5]'
        }`}
      >
        {v}
      </div>
    </div>
  )
}
