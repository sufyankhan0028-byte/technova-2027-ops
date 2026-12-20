import { Megaphone, AlertTriangle, X } from 'lucide-react'

export function getAnnouncementKey(item) {
  if (!item) {
    return ''
  }
  return `${item.id}:${item.updated || item.created || ''}`
}

export default function BroadcastBanner({ announcement, dismissedKeys, onDismiss }) {
  if (!announcement) {
    return null
  }

  const currentKey = getAnnouncementKey(announcement)
  if (dismissedKeys.includes(currentKey)) {
    return null
  }

  const level = String(
    announcement.level || announcement.type || announcement.priority || ''
  ).toLowerCase()
  const isCritical =
    level === 'critical' || level === 'urgent' || level === 'alert' || level === 'error'
  const message = announcement.message || announcement.content || announcement.body || ''
  const title = announcement.title || ''

  return (
    <div
      role="alert"
      className={
        isCritical
          ? 'border-b border-[#8C3A32]/25 bg-[#F4E8E6] text-[#5C241E]'
          : 'border-b border-[#2D5A43]/25 bg-[#E9F0EC] text-[#1D3B2C]'
      }
    >
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-2.5 sm:items-center sm:px-6">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span
            className={
              isCritical
                ? 'mt-0.5 inline-flex shrink-0 items-center justify-center text-[#8C3A32] sm:mt-0'
                : 'mt-0.5 inline-flex shrink-0 items-center justify-center text-[#2D5A43] sm:mt-0'
            }
          >
            {isCritical ? <AlertTriangle className="h-4 w-4" /> : <Megaphone className="h-4 w-4" />}
          </span>
          <p className="min-w-0 text-xs leading-relaxed sm:text-sm">
            {title && <span className="mr-2 font-semibold text-[#1C1917]">{title}</span>}
            {message && <span>{message}</span>}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(currentKey)}
          aria-label="Dismiss announcement"
          className={
            isCritical
              ? 'shrink-0 rounded-md p-1 text-[#8C3A32] transition hover:bg-[#8C3A32]/10'
              : 'shrink-0 rounded-md p-1 text-[#2D5A43] transition hover:bg-[#2D5A43]/10'
          }
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
