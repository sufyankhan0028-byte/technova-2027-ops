import { useEffect, useState } from 'react'
import { X, AlertTriangle, Send } from 'lucide-react'

const CATEGORIES = ['Wi-Fi', 'Power Strip', 'Adapter', 'Other']

export default function TicketModal({
  room,
  seats,
  busy,
  onClose,
  onSubmit,
}) {
  const [seatLabel, setSeatLabel] = useState('')
  const [category, setCategory] = useState('Wi-Fi')
  const [description, setDescription] = useState('')
  const [reportedBy, setReportedBy] = useState(() => {
    try {
      return localStorage.getItem('technova_volunteer_name') || ''
    } catch {
      return ''
    }
  })

  useEffect(() => {
    if (!room) {
      return
    }
    setSeatLabel('')
    setCategory('Wi-Fi')
    setDescription('')
  }, [room])

  useEffect(() => {
    if (!room) {
      return undefined
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [room, busy, onClose])

  if (!room) {
    return null
  }

  const canSubmit = description.trim().length > 0 && !busy

  const handleFormSubmit = (event) => {
    event.preventDefault()
    if (!canSubmit) {
      return
    }
    const reporter = reportedBy.trim()
    try {
      if (reporter) {
        localStorage.setItem('technova_volunteer_name', reporter)
      }
    } catch {
      undefined
    }
    onSubmit({
      room_name: room.name,
      seat_label: seatLabel.trim(),
      category,
      description: description.trim(),
      status: 'Open',
      reported_by: reporter || 'Floor Volunteer',
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/40 p-0 sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) {
          onClose()
        }
      }}
    >
      <div
        className="w-full max-w-md rounded-t-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:rounded-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#DDD4C4] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#8C3A32]">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Report Issue</span>
            </div>
            <h2
              id="ticket-modal-title"
              className="mt-1 truncate text-lg font-semibold tracking-tight text-[#1C1917]"
            >
              {room.name}
            </h2>
            {room.floor !== undefined && room.floor !== '' && (
              <p className="text-xs text-[#6B6258]">Floor {room.floor}</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close ticket modal"
            className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div>
            <div className="mb-2 text-xs font-medium text-[#6B6258]">Category</div>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={busy}
                  onClick={() => setCategory(item)}
                  className={
                    category === item
                      ? 'rounded-lg border border-[#1C1917] bg-[#1C1917] py-2 text-xs font-medium text-[#FAF7F2] transition'
                      : 'rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]'
                  }
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ticket-seat-label"
                className="mb-1.5 block text-xs font-medium text-[#6B6258]"
              >
                Seat label
              </label>
              <input
                id="ticket-seat-label"
                list="room-seat-options"
                type="text"
                disabled={busy}
                value={seatLabel}
                onChange={(event) => setSeatLabel(event.target.value)}
                placeholder="e.g. T4-02"
                className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2 font-mono text-sm text-[#1C1917] placeholder-[#6B6258]/70 outline-none transition focus:border-[#1C1917]"
              />
              {seats.length > 0 && (
                <datalist id="room-seat-options">
                  {seats.map((seat) => (
                    <option key={seat} value={seat} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label
                htmlFor="ticket-reported-by"
                className="mb-1.5 block text-xs font-medium text-[#6B6258]"
              >
                Reported by
              </label>
              <input
                id="ticket-reported-by"
                type="text"
                disabled={busy}
                value={reportedBy}
                onChange={(event) => setReportedBy(event.target.value)}
                placeholder="Your name"
                className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2 text-sm text-[#1C1917] placeholder-[#6B6258]/70 outline-none transition focus:border-[#1C1917]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ticket-description"
              className="mb-1.5 block text-xs font-medium text-[#6B6258]"
            >
              Description
            </label>
            <textarea
              id="ticket-description"
              rows={3}
              required
              disabled={busy}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the issue clearly for IT/ops..."
              className="w-full resize-none rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 text-sm text-[#1C1917] placeholder-[#6B6258]/70 outline-none transition focus:border-[#1C1917]"
            />
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#8C3A32] px-4 py-2.5 text-sm font-medium text-[#FAF7F2] transition hover:bg-[#732E27] disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
          >
            <Send className="h-4 w-4" />
            <span>{busy ? 'Submitting...' : 'Submit Ticket'}</span>
          </button>
        </form>
      </div>
    </div>
  )
}
