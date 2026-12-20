import { useCallback, useEffect, useState } from 'react'
import { Megaphone, AlertTriangle, Send, Trash2, Loader2 } from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from './StatusBadge'

function formatTime(iso) {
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
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AdminBroadcastTab({ showToast }) {
  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [level, setLevel] = useState('info')
  const [publishing, setPublishing] = useState(false)
  const [clearing, setClearing] = useState(false)

  const fetchAnnouncements = useCallback(async () => {
    try {
      const list = await pb.collection('announcements').getList(1, 10, {
        sort: '-created',
      })
      setAnnouncements(list.items)
    } catch {
      setAnnouncements([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAnnouncements()
    let active = true

    pb.collection('announcements')
      .subscribe('*', () => {
        if (active) {
          fetchAnnouncements()
        }
      })
      .catch(() => {})

    return () => {
      active = false
      pb.collection('announcements').unsubscribe('*').catch(() => {})
    }
  }, [fetchAnnouncements])

  const activeBanner = announcements.find((item) => Boolean(item.active)) || null
  const isCriticalActive =
    activeBanner &&
    ['critical', 'urgent', 'alert', 'error'].includes(
      String(activeBanner.level || activeBanner.type || activeBanner.priority || '').toLowerCase()
    )

  const handlePublish = async (event) => {
    event.preventDefault()
    const cleanMessage = message.trim()
    if (!cleanMessage || publishing) {
      return
    }
    setPublishing(true)
    try {
      const currentlyActive = await pb.collection('announcements').getFullList({
        filter: 'active = true',
      })
      await Promise.all(
        currentlyActive.map((item) =>
          pb.collection('announcements').update(item.id, { active: false })
        )
      )
      await pb.collection('announcements').create({
        title: title.trim(),
        message: cleanMessage,
        level,
        active: true,
      })
      setTitle('')
      setMessage('')
      await fetchAnnouncements()
      showToast({
        variant: 'success',
        title: 'Broadcast Published',
        message: cleanMessage,
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Publish Failed',
        message: err?.message || 'Could not publish announcement.',
      })
    } finally {
      setPublishing(false)
    }
  }

  const handleClearBanner = async () => {
    if (clearing) {
      return
    }
    setClearing(true)
    try {
      const currentlyActive = await pb.collection('announcements').getFullList({
        filter: 'active = true',
      })
      if (currentlyActive.length === 0) {
        showToast({
          variant: 'success',
          title: 'Already Clear',
          message: 'No active banner is currently displayed.',
        })
        return
      }
      await Promise.all(
        currentlyActive.map((item) =>
          pb.collection('announcements').update(item.id, { active: false })
        )
      )
      await fetchAnnouncements()
      showToast({
        variant: 'success',
        title: 'Banner Cleared',
        message: 'Removed the active broadcast from all devices.',
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Clear Failed',
        message: err?.message || 'Could not clear broadcast banner.',
      })
    } finally {
      setClearing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD4C4] pb-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#1C1917]">
              Live Broadcast Banner
            </h2>
            <p className="mt-0.5 text-xs text-[#6B6258]">
              Pushes instantly to the global alert bar across all open screens.
            </p>
          </div>
          <button
            type="button"
            disabled={clearing || !activeBanner}
            onClick={handleClearBanner}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#8C3A32]/35 bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#8C3A32] transition hover:bg-[#F4E8E6] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {clearing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            <span>Clear Banner</span>
          </button>
        </div>

        <div className="mt-5">
          <div className="mb-2 text-xs font-medium text-[#6B6258]">Currently active</div>
          {loading ? (
            <div className="rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-4 py-3 text-xs text-[#6B6258]">
              Checking active broadcast...
            </div>
          ) : activeBanner ? (
            <div
              className={
                isCriticalActive
                  ? 'flex items-start gap-2.5 rounded-lg border border-[#8C3A32]/25 bg-[#F4E8E6] px-4 py-3 text-sm text-[#5C241E]'
                  : 'flex items-start gap-2.5 rounded-lg border border-[#2D5A43]/25 bg-[#E9F0EC] px-4 py-3 text-sm text-[#1D3B2C]'
              }
            >
              {isCriticalActive ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8C3A32]" />
              ) : (
                <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#2D5A43]" />
              )}
              <div className="min-w-0 flex-1">
                {activeBanner.title && (
                  <span className="mr-2 font-semibold text-[#1C1917]">{activeBanner.title}</span>
                )}
                <span>{activeBanner.message || activeBanner.content || activeBanner.body}</span>
              </div>
              <StatusBadge label="Live" variant={isCriticalActive ? 'red' : 'emerald'} />
            </div>
          ) : (
            <div className="rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-4 py-3 text-xs text-[#6B6258]">
              No active banner. Publish a message below to display one globally.
            </div>
          )}
        </div>

        <form onSubmit={handlePublish} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="broadcast-title"
                className="mb-1.5 block text-xs font-medium text-[#6B6258]"
              >
                Title (optional)
              </label>
              <input
                id="broadcast-title"
                type="text"
                disabled={publishing}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Round 1 Judging"
                className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 text-sm text-[#1C1917] placeholder-[#6B6258]/70 outline-none transition focus:border-[#1C1917]"
              />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-[#6B6258]">Tone</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => setLevel('info')}
                  className={
                    level === 'info'
                      ? 'rounded-lg border border-[#1C1917] bg-[#1C1917] py-2.5 text-xs font-medium text-[#FAF7F2] transition'
                      : 'rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] py-2.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
                  }
                >
                  Standard
                </button>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => setLevel('critical')}
                  className={
                    level === 'critical'
                      ? 'rounded-lg border border-[#8C3A32] bg-[#8C3A32] py-2.5 text-xs font-medium text-[#FAF7F2] transition'
                      : 'rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] py-2.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
                  }
                >
                  Urgent
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="broadcast-message"
              className="mb-1.5 block text-xs font-medium text-[#6B6258]"
            >
              Announcement message
            </label>
            <input
              id="broadcast-message"
              type="text"
              required
              disabled={publishing}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Lunch is now open in the Ground Floor cafeteria."
              className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 text-sm text-[#1C1917] placeholder-[#6B6258]/70 outline-none transition focus:border-[#1C1917]"
            />
          </div>

          <button
            type="submit"
            disabled={publishing || !message.trim()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-5 text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
          >
            {publishing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>{publishing ? 'Publishing...' : 'Publish'}</span>
          </button>
        </form>
      </div>

      {announcements.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-xs font-medium text-[#6B6258]">Recent broadcasts</div>
          <div className="divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
            {announcements.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  {item.title && (
                    <span className="mr-2 font-semibold text-[#1C1917]">{item.title}</span>
                  )}
                  <span className="text-[#6B6258]">
                    {item.message || item.content || item.body}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-[11px] text-[#6B6258]">{formatTime(item.created)}</span>
                  <StatusBadge
                    label={item.active ? 'Active' : 'Archived'}
                    variant={item.active ? 'emerald' : 'neutral'}
                    dot={Boolean(item.active)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
