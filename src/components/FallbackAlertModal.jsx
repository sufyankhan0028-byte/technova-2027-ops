import { AlertTriangle } from 'lucide-react'

export default function FallbackAlertModal({ notice, onAcknowledge }) {
  if (!notice) {
    return null
  }

  const {
    teamId,
    teamName,
    roomName,
    floor,
    teamSize,
    slotType,
    slotsUsed,
    wastedSeats,
  } = notice

  const teamLabel = teamId ? `${teamId} · ${teamName}` : teamName
  const floorLabel = floor !== undefined && floor !== '' ? `Floor ${floor}` : 'Main Floor'
  const safeSlotsUsed = Number(slotsUsed || 1)
  const safeSlotType = Number(slotType || teamSize || 0)
  const safeWasted = Number(wastedSeats || 0)
  const slotWord = safeSlotsUsed === 1 ? 'slot' : 'slots'
  const seatWord = safeWasted === 1 ? 'seat' : 'seats'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fallback-alert-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#DDD4C4] bg-[#FAF7F2] p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="fallback-alert-title"
              className="text-lg font-bold leading-snug tracking-tight text-[#1C1917]"
            >
              Room Shifted — Auto-Allocated
            </h2>
            <p className="mt-0.5 text-xs font-medium text-amber-800">
              Exact Size {teamSize} slots are full
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#6B6258]">
          All exact Size <span className="font-semibold text-[#1C1917]">{teamSize}</span> slots on
          Floor 2 and Floor 3 are full.{' '}
          <span className="font-semibold text-[#1C1917]">{teamLabel}</span> has been shifted to{' '}
          <span className="font-semibold text-[#1C1917]">{roomName}</span> ({floorLabel}) using{' '}
          <span className="font-semibold text-[#1C1917]">
            {safeSlotsUsed} × Size {safeSlotType} {slotWord}
          </span>
          .
        </p>

        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5">
            <div className="text-[10px] font-medium uppercase tracking-wide text-[#6B6258]">
              Shifted To
            </div>
            <div className="mt-0.5 text-xs font-semibold text-[#1C1917]">
              {roomName} · {floorLabel}
            </div>
          </div>

          <div className="rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5">
            <div className="text-[10px] font-medium uppercase tracking-wide text-[#6B6258]">
              Slot Used
            </div>
            <div className="mt-0.5 text-xs font-semibold text-[#1C1917]">
              {safeSlotsUsed} × Size {safeSlotType}
            </div>
          </div>

          <div
            className={
              safeWasted === 0
                ? 'rounded-lg border border-[#2D5A43]/30 bg-[#E9F0EC] px-3 py-2.5'
                : 'rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5'
            }
          >
            <div
              className={
                safeWasted === 0
                  ? 'text-[10px] font-medium uppercase tracking-wide text-[#2D5A43]'
                  : 'text-[10px] font-medium uppercase tracking-wide text-[#8C3A32]'
              }
            >
              Seats Wasted
            </div>
            <div
              className={
                safeWasted === 0
                  ? 'mt-0.5 text-xs font-semibold text-[#2D5A43]'
                  : 'mt-0.5 text-xs font-semibold text-[#8C3A32]'
              }
            >
              {safeWasted} {seatWord}
            </div>
          </div>
        </div>

        <button
          type="button"
          autoFocus
          onClick={onAcknowledge}
          className="mt-6 flex h-11 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
        >
          Got it — Show QR Pass
        </button>
      </div>
    </div>
  )
}
