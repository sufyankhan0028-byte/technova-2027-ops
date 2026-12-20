import { useMemo, useState } from 'react'
import { RefreshCw, Megaphone, AlertTriangle, Loader2, AlertCircle } from 'lucide-react'
import StatusBadge from '../components/StatusBadge'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'past', label: 'Past' },
]

function formatDateTime(iso) {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function BroadcastsPage({
  announcements = [],
  loading = false,
  error = '',
  onRefresh,
}) {
  const [filter, setFilter] = useState('all')
  const [refreshing, setRefreshing] = useState(false)

  const handleSync = async () => {
    if (!onRefresh || refreshing) {
      return
    }
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  const counts = useMemo(() => {
    let active = 0
    for (const item of announcements) {
      if (item.active) {
        active += 1
      }
    }
    return {
      all: announcements.length,
      active,
      past: announcements.length - active,
    }
  }, [announcements])

  const filtered = useMemo(() => {
    if (filter === 'active') {
      return announcements.filter((item) => Boolean(item.active))
    }
    if (filter === 'past') {
      return announcements.filter((item) => !item.active)
    }
    return announcements
  }, [announcements, filter])

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Broadcasts
          </h1>
          <p className="mt-1 text-sm text-[#6B6258]">
            Live announcements and event-day updates from the organizing desk.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
            Live
          </span>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={handleSync}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-1.5">
        {FILTERS.map((item) => {
          const isActive = filter === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={
                isActive
                  ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917] bg-[#1C1917] px-3 py-2 text-xs font-medium text-[#FAF7F2] transition'
                  : 'inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
              }
            >
              <span>{item.label}</span>
              <span className="tabular-nums opacity-75">{counts[item.id]}</span>
            </button>
          )
        })}
      </div>

      {error && (
        <div className="mt-5 flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-sm text-[#5C241E]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8C3A32]" />
          <div className="flex-1">
            <div className="font-semibold text-[#8C3A32]">Connection error</div>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
          <button
            type="button"
            onClick={handleSync}
            className="rounded-lg border border-[#8C3A32]/30 bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#8C3A32] transition hover:bg-[#EFE9DD]"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-10 flex flex-col items-center justify-center gap-2 py-12 text-[#6B6258]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
          <span className="text-sm">Loading broadcasts...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">
            {announcements.length === 0
              ? 'No broadcasts have been posted yet.'
              : `No ${filter} broadcasts.`}
          </p>
          <p className="mt-1 text-xs text-[#6B6258]">
            New announcements from the organizing desk will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {filtered.map((item) => {
            const isActive = Boolean(item.active)
            const level = String(item.level || item.type || item.priority || '').toLowerCase()
            const isCritical =
              level === 'critical' ||
              level === 'urgent' ||
              level === 'alert' ||
              level === 'error'
            const message = item.message || item.content || item.body || ''
            const title = item.title || ''
            const timestamp = formatDateTime(item.created)

            return (
              <article
                key={item.id}
                className={
                  isActive
                    ? 'rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] p-5'
                    : 'rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        isActive && isCritical
                          ? 'text-[#8C3A32]'
                          : isActive
                            ? 'text-[#2D5A43]'
                            : 'text-[#6B6258]'
                      }
                    >
                      {isCritical ? (
                        <AlertTriangle className="h-4 w-4" />
                      ) : (
                        <Megaphone className="h-4 w-4" />
                      )}
                    </span>
                    <StatusBadge
                      label={isActive ? 'Active' : 'Past'}
                      variant={isActive ? (isCritical ? 'red' : 'emerald') : 'neutral'}
                      dot={isActive}
                    />
                  </div>
                  {timestamp && (
                    <span className="text-xs tabular-nums text-[#6B6258]">{timestamp}</span>
                  )}
                </div>

                {title && (
                  <h2 className="mt-3 text-base font-semibold tracking-tight text-[#1C1917]">
                    {title}
                  </h2>
                )}
                <p className="mt-1.5 text-sm leading-relaxed text-[#1C1917]">{message}</p>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
