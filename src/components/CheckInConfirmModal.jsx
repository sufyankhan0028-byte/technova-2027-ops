import { useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CheckCircle2, Download, QrCode, MessageCircle } from 'lucide-react'
import { buildWhatsAppShareUrl } from '../utils/whatsapp'

export default function CheckInConfirmModal({ confirmation, onDone }) {
  const qrWrapperRef = useRef(null)

  if (!confirmation) {
    return null
  }

  const {
    teamId,
    teamName,
    leaderName,
    leaderEmail,
    leaderPhone,
    roomName,
    floor,
    seatLabel,
    teamSize,
    qrToken,
    isReopen,
  } = confirmation

  const headingText = teamId ? `${teamId} · ${teamName}` : teamName
  const filePrefix = String(teamId || 'team').trim() || 'team'
  const whatsappUrl = qrToken
    ? buildWhatsAppShareUrl(leaderPhone, {
        teamId,
        teamName,
        roomName,
        floor,
        seatLabel,
        teamSize,
        qrToken,
      })
    : ''

  const handleDownloadQr = () => {
    const svg = qrWrapperRef.current?.querySelector('svg')
    if (!svg) {
      return
    }
    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(svg)
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    const image = new Image()

    image.onload = () => {
      const padding = 32
      const scale = 2
      const size = 180
      const canvas = document.createElement('canvas')
      canvas.width = (size + padding * 2) * scale
      canvas.height = (size + padding * 2) * scale
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        return
      }
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, padding * scale, padding * scale, size * scale, size * scale)
      URL.revokeObjectURL(url)

      const pngUrl = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      link.href = pngUrl
      link.download = `${filePrefix}-meal-pass.png`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }

    image.onerror = () => {
      URL.revokeObjectURL(url)
    }

    image.src = url
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-[#2D5A43]">
          {isReopen ? (
            <QrCode className="h-6 w-6 shrink-0" />
          ) : (
            <CheckCircle2 className="h-6 w-6 shrink-0" />
          )}
          <span className="text-sm font-semibold tracking-tight">
            {isReopen ? 'Team Meal Pass' : 'Check-In Confirmed'}
          </span>
        </div>

        <h2
          id="checkin-confirm-title"
          className="mt-3 text-2xl font-bold leading-tight tracking-tight text-[#1C1917] sm:text-3xl"
        >
          {headingText}
        </h2>

        <div className="mt-5 rounded-xl border border-[#DDD4C4] bg-[#EFE9DD] p-5">
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <div className="space-y-3">
              <div>
                <div className="text-xs font-medium text-[#6B6258]">Assigned Room</div>
                <div className="mt-0.5 text-xl font-semibold tracking-tight text-[#1C1917] sm:text-2xl">
                  {roomName || 'Unassigned'}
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
                  <div className="text-sm font-medium text-[#1C1917]">Size {teamSize || '—'}</div>
                </div>
              </div>
            </div>

            <div className="sm:border-l sm:border-[#DDD4C4] sm:pl-5 sm:text-right">
              <div className="text-xs font-medium text-[#6B6258]">Seat Label</div>
              <div className="mt-1 font-mono text-4xl font-bold tracking-tight text-[#1C1917]">
                {seatLabel || 'TBD'}
              </div>
            </div>
          </div>
        </div>

        {qrToken && (
          <div className="mt-5 flex flex-col items-center rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-5 text-center">
            <div
              ref={qrWrapperRef}
              className="inline-flex rounded-xl border border-[#DDD4C4] bg-white p-4"
            >
              <QRCodeSVG value={qrToken} size={180} level="M" />
            </div>

            <div className="mt-3 rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2.5 py-1 font-mono text-xs font-medium text-[#1C1917]">
              {qrToken}
            </div>

            <p className="mt-2.5 max-w-sm text-xs leading-relaxed text-[#6B6258]">
              2-Scan Meal Pass: 1st scan = Brunch, 2nd scan = Early Dinner. Please save or screenshot this pass.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1C1917] transition hover:bg-[#EFE9DD]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download QR</span>
              </button>

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#2D5A43] px-4 text-xs font-semibold text-[#FAF7F2] transition hover:bg-[#234735]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Share on WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 text-xs text-[#6B6258]">
          Leader:{' '}
          <span className="font-medium text-[#1C1917]">{leaderName || '—'}</span>
          {leaderEmail && <span> · {leaderEmail}</span>}
          {leaderPhone && <span className="font-mono"> · {leaderPhone}</span>}
        </div>

        <button
          type="button"
          onClick={onDone}
          autoFocus
          className="mt-5 flex h-12 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
        >
          Done
        </button>
      </div>
    </div>
  )
}
