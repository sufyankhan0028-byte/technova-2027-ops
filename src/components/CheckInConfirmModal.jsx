import { CheckCircle2 } from 'lucide-react'

export default function CheckInConfirmModal({ confirmation, onDone }) {
  if (!confirmation) {
    return null
  }

  const {
    teamId,
    teamName,
    leaderName,
    leaderEmail,
    roomName,
    floor,
    seatLabel,
    teamSize,
  } = confirmation

  const headingText = teamId ? `${teamId} · ${teamName}` : teamName

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-[#2D5A43]">
          <CheckCircle2 className="h-6 w-6 shrink-0" />
          <span className="text-sm font-semibold tracking-tight">Check-In Confirmed</span>
        </div>

        <h2
          id="checkin-confirm-title"
          className="mt-4 text-2xl font-bold leading-tight tracking-tight text-[#1C1917] sm:text-3xl"
        >
          {headingText}
        </h2>

        <div className="mt-6 rounded-xl border border-[#DDD4C4] bg-[#EFE9DD] p-5 sm:p-6">
          <div className="grid gap-5 sm:grid-cols-2 sm:items-end">
            <div className="space-y-3">
              <div>
                <div className="text-xs font-medium text-[#6B6258]">Assigned Room</div>
                <div className="mt-0.5 text-xl font-semibold tracking-tight text-[#1C1917] sm:text-2xl">
                  {roomName}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#DDD4C4] pt-3">
                <div>
                  <div className="text-[11px] font-medium text-[#6B6258]">Floor</div>
                  <div className="text-sm font-medium text-[#1C1917]">
                    {floor !== undefined && floor !== '' ? floor : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-[#6B6258]">Verified Size</div>
                  <div className="text-sm font-medium text-[#1C1917]">Size {teamSize}</div>
                </div>
              </div>
            </div>

            <div className="sm:border-l sm:border-[#DDD4C4] sm:pl-5 sm:text-right">
              <div className="text-xs font-medium text-[#6B6258]">Seat Label</div>
              <div className="mt-1 font-mono text-4xl font-bold tracking-tight text-[#1C1917] sm:text-5xl">
                {seatLabel}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 text-xs text-[#6B6258]">
          Leader:{' '}
          <span className="font-medium text-[#1C1917]">{leaderName || '—'}</span>
          {leaderEmail && <span> · {leaderEmail}</span>}
        </div>

        <button
          type="button"
          onClick={onDone}
          autoFocus
          className="mt-6 flex h-12 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
        >
          Done
        </button>
      </div>
    </div>
  )
}
