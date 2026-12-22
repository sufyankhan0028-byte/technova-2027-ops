import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { CheckCircle2, Clock, Download, Loader2, AlertCircle } from 'lucide-react'
import pb from '../lib/pb'

export default function PassPage() {
  const { token } = useParams()
  const qrWrapperRef = useRef(null)
  const [team, setTeam] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const cleanToken = String(token || '').trim()

    if (!cleanToken) {
      setError('Invalid pass link.')
      setLoading(false)
      return undefined
    }

    const loadPass = async () => {
      setLoading(true)
      setError('')
      try {
        const record = await pb
          .collection('teams')
          .getFirstListItem(pb.filter('qr_token = {:token}', { token: cleanToken }), {
            expand: 'assigned_room',
            requestKey: null,
          })
        if (active) {
          setTeam(record)
        }
      } catch (err) {
        if (active) {
          setTeam(null)
          setError(
            err?.status === 404
              ? 'No meal pass matches this link.'
              : err?.data?.message || err?.message || 'Unable to load meal pass.'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadPass()

    let unsub = null
    pb.collection('teams')
      .subscribe(
        '*',
        (event) => {
          if (!active || !event?.record) {
            return
          }
          if (String(event.record.qr_token || '').trim() === cleanToken) {
            setTeam((prev) => ({
              ...(prev || {}),
              ...event.record,
              expand: event.record.expand || prev?.expand,
            }))
          }
        },
        { requestKey: null }
      )
      .then((fn) => {
        if (!active && typeof fn === 'function') {
          fn().catch(() => {})
        } else {
          unsub = fn
        }
      })
      .catch(() => {})

    return () => {
      active = false
      if (typeof unsub === 'function') {
        unsub().catch(() => {})
      }
    }
  }, [token])

  const handleDownloadQr = () => {
    const svg = qrWrapperRef.current?.querySelector('svg')
    if (!svg || !team) {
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
      const size = 200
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
      link.download = `${String(team.team_id || 'team').trim()}-meal-pass.png`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }

    image.onerror = () => {
      URL.revokeObjectURL(url)
    }

    image.src = url
  }

  const room = team?.expand?.assigned_room || null
  const brunchClaimed = Boolean(team?.brunch_claimed)
  const dinnerClaimed = Boolean(team?.dinner_claimed)

  return (
    <>
      <header className="border-b border-[#DDD4C4] bg-[#FAF7F2]">
        <div className="mx-auto flex h-16 max-w-lg items-center gap-2.5 px-4">
          <img
            src="/tn-logo.png"
            alt="TECHNOVA 2027"
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span className="text-sm font-semibold tracking-tight text-[#1C1917]">
            TECHNOVA <span className="font-normal text-[#6B6258]">2027</span>
          </span>
          <span className="text-xs text-[#6B6258]">· Meal Pass</span>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-lg flex-col px-4 py-8 sm:py-12">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#DDD4C4] bg-[#FAF7F2] py-16 text-[#6B6258]">
            <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
            <span className="text-sm">Loading meal pass...</span>
          </div>
        ) : error || !team ? (
          <div className="rounded-2xl border border-[#8C3A32]/30 bg-[#F4E8E6] p-6 text-center">
            <AlertCircle className="mx-auto h-6 w-6 text-[#8C3A32]" />
            <h1 className="mt-2 text-lg font-semibold text-[#1C1917]">Pass Not Found</h1>
            <p className="mt-1 text-sm text-[#8C3A32]">{error || 'Invalid pass token.'}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:p-8">
            <div className="text-xs font-medium text-[#2D5A43]">Official Team Pass</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917]">
              {team.team_id ? `${team.team_id} · ${team.team_name}` : team.team_name}
            </h1>

            <div className="mt-5 rounded-xl border border-[#DDD4C4] bg-[#EFE9DD] p-4">
              <div className="grid grid-cols-2 items-end gap-4">
                <div>
                  <div className="text-[11px] font-medium text-[#6B6258]">Room</div>
                  <div className="text-lg font-semibold text-[#1C1917]">
                    {room?.name || 'Unassigned'}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6B6258]">
                    {room?.floor ? `Floor ${room.floor}` : 'Main Floor'} · Size {team.team_size || '—'}
                  </div>
                </div>
                <div className="border-l border-[#DDD4C4] pl-4 text-right">
                  <div className="text-[11px] font-medium text-[#6B6258]">Seat</div>
                  <div className="font-mono text-3xl font-bold text-[#1C1917]">
                    {team.seat_label || 'TBD'}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-[#DDD4C4] bg-white p-5 text-center">
              <div ref={qrWrapperRef} className="inline-flex">
                <QRCodeSVG value={team.qr_token} size={200} level="M" />
              </div>
              <div className="mt-3 rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2.5 py-1 font-mono text-xs font-medium text-[#1C1917]">
                {team.qr_token}
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#6B6258]">
                Show this QR at the food counter. 1st scan = Brunch, 2nd scan = Early Dinner.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <span
                className={
                  brunchClaimed
                    ? 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#2D5A43] bg-[#E9F0EC] px-3 text-xs font-medium text-[#2D5A43]'
                    : 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 text-xs font-medium text-[#6B6258]'
                }
              >
                {brunchClaimed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>Brunch</span>
              </span>

              <span
                className={
                  dinnerClaimed
                    ? 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#2D5A43] bg-[#E9F0EC] px-3 text-xs font-medium text-[#2D5A43]'
                    : 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 text-xs font-medium text-[#6B6258]'
                }
              >
                {dinnerClaimed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>Early Dinner</span>
              </span>
            </div>

            <button
              type="button"
              onClick={handleDownloadQr}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1C1917] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
            >
              <Download className="h-4 w-4" />
              <span>Download QR</span>
            </button>
          </div>
        )}
      </section>
    </>
  )
}
