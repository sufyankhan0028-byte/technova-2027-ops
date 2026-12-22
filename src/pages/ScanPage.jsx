import { useCallback, useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import {
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ScanLine,
  Loader2,
  Search,
  RotateCcw,
  Lock,
  AlertCircle,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from '../components/StatusBadge'

const READER_ID = 'technova-qr-reader'
const COOLDOWN_MS = 3000
const SCAN_UNLOCKED_KEY = 'scan_unlocked'
const SCAN_PIN = String(import.meta.env.VITE_SCAN_PIN || '').trim()
const PIN_ENABLED = true

function readInitialUnlocked() {
  if (!PIN_ENABLED) {
    return true
  }
  try {
    return sessionStorage.getItem(SCAN_UNLOCKED_KEY) === 'true'
  } catch {
    return false
  }
}

function sanitizeToken(value) {
  return String(value || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
}

function formatPbError(err) {
  const base =
    err?.data?.message ||
    err?.message ||
    'Something went wrong while processing your request.'
  const status = Number(err?.status || 0)
  return status > 0 ? `${base} (HTTP ${status})` : base
}

function formatTime(date) {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export default function ScanPage() {
  const scannerRef = useRef(null)
  const processingRef = useRef(false)
  const cooldownUntilRef = useRef(0)
  const cooldownTimerRef = useRef(null)
  const mountedRef = useRef(true)

  const [unlocked, setUnlocked] = useState(readInitialUnlocked)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [cooldownSec, setCooldownSec] = useState(0)
  const [result, setResult] = useState(null)
  const [recentScans, setRecentScans] = useState([])
  const [manualToken, setManualToken] = useState('')

  const clearCooldownTimer = useCallback(() => {
    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current)
      cooldownTimerRef.current = null
    }
  }, [])

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current
    scannerRef.current = null
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop()
        }
      } catch {
        undefined
      }
      try {
        instance.clear()
      } catch {
        undefined
      }
    }
    if (mountedRef.current) {
      setCameraActive(false)
      setCameraStarting(false)
    }
  }, [])

  const resumeScanning = useCallback(() => {
    clearCooldownTimer()
    cooldownUntilRef.current = 0
    processingRef.current = false
    if (mountedRef.current) {
      setCooldownSec(0)
      setProcessing(false)
    }
    const instance = scannerRef.current
    if (instance) {
      try {
        instance.resume()
      } catch {
        undefined
      }
    }
  }, [clearCooldownTimer])

  const startCooldown = useCallback(() => {
    clearCooldownTimer()
    const until = Date.now() + COOLDOWN_MS
    cooldownUntilRef.current = until
    if (mountedRef.current) {
      setCooldownSec(Math.ceil(COOLDOWN_MS / 1000))
    }
    cooldownTimerRef.current = setInterval(() => {
      const remaining = until - Date.now()
      if (remaining <= 0) {
        resumeScanning()
      } else if (mountedRef.current) {
        setCooldownSec(Math.ceil(remaining / 1000))
      }
    }, 250)
  }, [clearCooldownTimer, resumeScanning])

  const processToken = useCallback(
    async (rawToken) => {
      const cleanToken = sanitizeToken(rawToken)
      if (!cleanToken) {
        return
      }
      if (processingRef.current || Date.now() < cooldownUntilRef.current) {
        return
      }

      processingRef.current = true
      setProcessing(true)

      const instance = scannerRef.current
      if (instance && instance.isScanning) {
        try {
          instance.pause(true)
        } catch {
          undefined
        }
      }

      const timestamp = new Date()

      try {
        let team = null

        try {
          team = await pb
            .collection('teams')
            .getFirstListItem(pb.filter('qr_token = {:token}', { token: cleanToken }), {
              expand: 'assigned_room',
              requestKey: null,
            })
        } catch (lookupErr) {
          if (lookupErr?.status === 404) {
            try {
              team = await pb
                .collection('teams')
                .getFirstListItem(pb.filter('team_id = {:token}', { token: cleanToken }), {
                  expand: 'assigned_room',
                  requestKey: null,
                })
            } catch (fallbackErr) {
              if (fallbackErr?.status === 404) {
                team = null
              } else {
                console.error('Scan error:', fallbackErr, fallbackErr?.data, fallbackErr?.status)
                const entry = {
                  id: `${Date.now()}-${Math.random()}`,
                  status: 'error',
                  heading: fallbackErr?.status
                    ? `Lookup Failed (HTTP ${fallbackErr.status})`
                    : 'Lookup Failed',
                  subtitle: formatPbError(fallbackErr),
                  token: cleanToken,
                  team: null,
                  time: formatTime(timestamp),
                }
                if (mountedRef.current) {
                  setResult(entry)
                }
                return
              }
            }
          } else {
            console.error('Scan error:', lookupErr, lookupErr?.data, lookupErr?.status)
            const hint =
              lookupErr?.status === 400
                ? ' Check that "qr_token", "brunch_claimed", and "dinner_claimed" exist on the PocketBase "teams" collection.'
                : ''
            const entry = {
              id: `${Date.now()}-${Math.random()}`,
              status: 'error',
              heading: lookupErr?.status
                ? `Lookup Failed (HTTP ${lookupErr.status})`
                : 'Lookup Failed',
              subtitle: `${formatPbError(lookupErr)}${hint}`,
              token: cleanToken,
              team: null,
              time: formatTime(timestamp),
            }
            if (mountedRef.current) {
              setResult(entry)
            }
            return
          }
        }

        if (!team) {
          const entry = {
            id: `${Date.now()}-${Math.random()}`,
            status: 'invalid',
            heading: 'Invalid QR Pass',
            subtitle: 'No team matches this meal pass token.',
            token: cleanToken,
            team: null,
            time: formatTime(timestamp),
          }
          if (mountedRef.current) {
            setResult(entry)
            setRecentScans((prev) => [entry, ...prev].slice(0, 12))
          }
          return
        }

        const roomName = team.expand?.assigned_room?.name || 'Unassigned'
        const brunchClaimed = Boolean(team.brunch_claimed)
        const dinnerClaimed = Boolean(team.dinner_claimed)

        if (!brunchClaimed) {
          let updated
          try {
            updated = await pb.collection('teams').update(
              team.id,
              { brunch_claimed: true },
              { expand: 'assigned_room', requestKey: null }
            )
          } catch (updateErr) {
            console.error('Scan error:', updateErr, updateErr?.data, updateErr?.status)
            const entry = {
              id: `${Date.now()}-${Math.random()}`,
              status: 'error',
              heading: updateErr?.status
                ? `Update Failed (HTTP ${updateErr.status})`
                : 'Update Failed',
              subtitle: formatPbError(updateErr),
              token: cleanToken,
              team: {
                teamId: team.team_id || '',
                teamName: team.team_name || '',
                roomName,
                seatLabel: team.seat_label || '',
                brunchClaimed,
                dinnerClaimed,
              },
              time: formatTime(timestamp),
            }
            if (mountedRef.current) {
              setResult(entry)
            }
            return
          }

          if (!Boolean(updated.brunch_claimed)) {
            const entry = {
              id: `${Date.now()}-${Math.random()}`,
              status: 'error',
              heading: 'Schema Field Missing',
              subtitle:
                'PocketBase did not persist "brunch_claimed". Add "brunch_claimed" (bool) to the "teams" collection.',
              token: cleanToken,
              team: {
                teamId: team.team_id || '',
                teamName: team.team_name || '',
                roomName,
                seatLabel: team.seat_label || '',
                brunchClaimed: false,
                dinnerClaimed,
              },
              time: formatTime(timestamp),
            }
            if (mountedRef.current) {
              setResult(entry)
            }
            return
          }

          const entry = {
            id: `${Date.now()}-${Math.random()}`,
            status: 'brunch',
            heading: 'Brunch Approved',
            subtitle: 'Scan 1 of 2 complete. Early Dinner remains available.',
            token: cleanToken,
            team: {
              teamId: updated.team_id || team.team_id || '',
              teamName: updated.team_name || team.team_name || '',
              roomName: updated.expand?.assigned_room?.name || roomName,
              seatLabel: updated.seat_label || team.seat_label || '',
              brunchClaimed: true,
              dinnerClaimed: Boolean(updated.dinner_claimed),
            },
            time: formatTime(timestamp),
          }
          if (mountedRef.current) {
            setResult(entry)
            setRecentScans((prev) => [entry, ...prev].slice(0, 12))
          }
        } else if (!dinnerClaimed) {
          let updated
          try {
            updated = await pb.collection('teams').update(
              team.id,
              { dinner_claimed: true },
              { expand: 'assigned_room', requestKey: null }
            )
          } catch (updateErr) {
            console.error('Scan error:', updateErr, updateErr?.data, updateErr?.status)
            const entry = {
              id: `${Date.now()}-${Math.random()}`,
              status: 'error',
              heading: updateErr?.status
                ? `Update Failed (HTTP ${updateErr.status})`
                : 'Update Failed',
              subtitle: formatPbError(updateErr),
              token: cleanToken,
              team: {
                teamId: team.team_id || '',
                teamName: team.team_name || '',
                roomName,
                seatLabel: team.seat_label || '',
                brunchClaimed,
                dinnerClaimed,
              },
              time: formatTime(timestamp),
            }
            if (mountedRef.current) {
              setResult(entry)
            }
            return
          }

          if (!Boolean(updated.dinner_claimed)) {
            const entry = {
              id: `${Date.now()}-${Math.random()}`,
              status: 'error',
              heading: 'Schema Field Missing',
              subtitle:
                'PocketBase did not persist "dinner_claimed". Add "dinner_claimed" (bool) to the "teams" collection.',
              token: cleanToken,
              team: {
                teamId: team.team_id || '',
                teamName: team.team_name || '',
                roomName,
                seatLabel: team.seat_label || '',
                brunchClaimed,
                dinnerClaimed: false,
              },
              time: formatTime(timestamp),
            }
            if (mountedRef.current) {
              setResult(entry)
            }
            return
          }

          const entry = {
            id: `${Date.now()}-${Math.random()}`,
            status: 'dinner',
            heading: 'Early Dinner Approved',
            subtitle: 'Scan 2 of 2 complete. Both meals are now claimed.',
            token: cleanToken,
            team: {
              teamId: updated.team_id || team.team_id || '',
              teamName: updated.team_name || team.team_name || '',
              roomName: updated.expand?.assigned_room?.name || roomName,
              seatLabel: updated.seat_label || team.seat_label || '',
              brunchClaimed: true,
              dinnerClaimed: true,
            },
            time: formatTime(timestamp),
          }
          if (mountedRef.current) {
            setResult(entry)
            setRecentScans((prev) => [entry, ...prev].slice(0, 12))
          }
        } else {
          const entry = {
            id: `${Date.now()}-${Math.random()}`,
            status: 'exhausted',
            heading: 'Pass Already Used (2/2)',
            subtitle: 'Both Brunch and Early Dinner have already been claimed.',
            token: cleanToken,
            team: {
              teamId: team.team_id || '',
              teamName: team.team_name || '',
              roomName,
              seatLabel: team.seat_label || '',
              brunchClaimed: true,
              dinnerClaimed: true,
            },
            time: formatTime(timestamp),
          }
          if (mountedRef.current) {
            setResult(entry)
            setRecentScans((prev) => [entry, ...prev].slice(0, 12))
          }
        }
      } catch (err) {
        console.error('Scan error:', err, err?.data, err?.status)
        const entry = {
          id: `${Date.now()}-${Math.random()}`,
          status: 'error',
          heading: err?.status ? `Scan Error (HTTP ${err.status})` : 'Scan Error',
          subtitle: formatPbError(err),
          token: cleanToken,
          team: null,
          time: formatTime(timestamp),
        }
        if (mountedRef.current) {
          setResult(entry)
        }
      } finally {
        if (mountedRef.current) {
          setProcessing(false)
        }
        startCooldown()
      }
    },
    [startCooldown]
  )

  const startCamera = useCallback(async () => {
    if (scannerRef.current || cameraStarting) {
      return
    }
    setCameraError('')
    setCameraStarting(true)

    try {
      const html5Qr = new Html5Qrcode(READER_ID)
      scannerRef.current = html5Qr
      await html5Qr.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
        },
        (decodedText) => {
          processToken(decodedText)
        },
        () => {}
      )
      if (!mountedRef.current) {
        await stopCamera()
        return
      }
      setCameraActive(true)
    } catch (err) {
      scannerRef.current = null
      if (mountedRef.current) {
        setCameraActive(false)
        setCameraError(
          err?.message || 'Camera access unavailable. Allow camera permissions or enter the token manually below.'
        )
      }
    } finally {
      if (mountedRef.current) {
        setCameraStarting(false)
      }
    }
  }, [cameraStarting, processToken, stopCamera])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearCooldownTimer()
      const instance = scannerRef.current
      scannerRef.current = null
      if (instance) {
        const cleanup = async () => {
          try {
            if (instance.isScanning) {
              await instance.stop()
            }
          } catch {
            undefined
          }
          try {
            instance.clear()
          } catch {
            undefined
          }
        }
        cleanup()
      }
    }
  }, [clearCooldownTimer])

  const handleManualSubmit = async (event) => {
    event.preventDefault()
    const trimmed = manualToken.trim()
    if (!trimmed) {
      return
    }
    setManualToken('')
    if (Date.now() < cooldownUntilRef.current) {
      resumeScanning()
    }
    await processToken(trimmed)
  }

  const handleUnlock = (event) => {
    event.preventDefault()
    const entered = pinInput.trim()
    if (!entered) {
      setPinError('Please enter a PIN.')
      return
    }
    if (!SCAN_PIN || entered === SCAN_PIN) {
      setPinError('')
      setPinInput('')
      try {
        sessionStorage.setItem(SCAN_UNLOCKED_KEY, 'true')
      } catch {
        undefined
      }
      setUnlocked(true)
      return
    }
    setPinError('Incorrect PIN.')
    setPinInput('')
  }

  const handleLock = async () => {
    clearCooldownTimer()
    cooldownUntilRef.current = 0
    processingRef.current = false
    setCooldownSec(0)
    setProcessing(false)
    setCameraError('')
    await stopCamera()
    try {
      sessionStorage.removeItem(SCAN_UNLOCKED_KEY)
    } catch {
      undefined
    }
    setPinInput('')
    setPinError('')
    setUnlocked(false)
  }

  if (PIN_ENABLED && !unlocked) {
    return (
      <section className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
        <div className="rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-7 sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] text-[#1C1917]">
              <Lock className="h-4 w-4" />
            </div>
            <StatusBadge label="Scanner Gate" variant="neutral" dot={false} />
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
            Meal Pass Scanner
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6258]">
            Enter the scanner PIN to unlock the 2-scan QR verification console.
          </p>

          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="scan-pin-input"
                className="mb-1.5 block text-xs font-medium text-[#6B6258]"
              >
                Scanner PIN
              </label>
              <input
                id="scan-pin-input"
                type="password"
                inputMode="numeric"
                autoFocus
                value={pinInput}
                onChange={(event) => {
                  setPinInput(event.target.value)
                  setPinError('')
                }}
                placeholder="••••"
                className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 font-mono text-lg tracking-[0.4em] text-[#1C1917] placeholder-[#6B6258]/60 outline-none transition focus:border-[#1C1917]"
              />
            </div>

            {pinError && (
              <div className="flex items-center gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5 text-xs text-[#8C3A32]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              className="flex h-11 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
            >
              Unlock Scanner
            </button>
          </form>
        </div>
      </section>
    )
  }

  const isSuccess = result?.status === 'brunch' || result?.status === 'dinner'
  const isWarning = result?.status === 'exhausted'
  const isInvalid = result?.status === 'invalid' || result?.status === 'error'

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Meal Pass Scanner
          </h1>
          <p className="mt-1 text-sm text-[#6B6258]">
            Strict 2-scan QR verification: 1st scan claims Brunch, 2nd scan claims Early Dinner.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
            Live
          </span>
          {PIN_ENABLED && (
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
            <ScanLine className="h-4 w-4 text-[#2D5A43]" />
            <span>QR Camera Scanner</span>
          </div>

          <div className="flex items-center gap-2">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 text-xs font-medium text-[#8C3A32] transition hover:bg-[#F4E8E6]"
              >
                <CameraOff className="h-3.5 w-3.5" />
                <span>Stop Camera</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={startCamera}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1C1917] px-3.5 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:opacity-50"
              >
                {cameraStarting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>{cameraStarting ? 'Starting...' : 'Start Camera'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-[#DDD4C4] bg-[#EFE9DD]">
          <div id={READER_ID} className="w-full" />
          {!cameraActive && !cameraStarting && (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] text-[#6B6258]">
                <Camera className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-[#1C1917]">Camera is paused</p>
              <p className="mt-1 max-w-xs text-xs text-[#6B6258]">
                Tap Start Camera to scan a team&apos;s meal pass QR code using the rear camera.
              </p>
            </div>
          )}
        </div>

        {cameraError && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-3 text-xs text-[#8C3A32]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}

        {(processing || cooldownSec > 0) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3.5 py-2.5 text-xs text-[#1C1917]">
            <div className="flex items-center gap-2">
              {processing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1C1917]" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-[#6B6258]" />
              )}
              <span>
                {processing
                  ? 'Verifying meal pass...'
                  : `Scanner paused · resuming in ${cooldownSec}s`}
              </span>
            </div>
            {!processing && cooldownSec > 0 && (
              <button
                type="button"
                onClick={resumeScanning}
                className="inline-flex items-center gap-1 rounded-md border border-[#DDD4C4] bg-[#FAF7F2] px-2.5 py-1 font-medium text-[#1C1917] transition hover:bg-[#FFFFFF]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Scan Now</span>
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="mt-4 flex gap-2 border-t border-[#DDD4C4] pt-4">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6258]" />
            <input
              type="text"
              value={manualToken}
              onChange={(event) => setManualToken(event.target.value)}
              placeholder="Or enter QR token manually (e.g. TN-001-a1b2c3)"
              className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] py-2.5 pl-9 pr-3 font-mono text-xs text-[#1C1917] placeholder-[#6B6258] outline-none transition focus:border-[#1C1917]"
            />
          </div>
          <button
            type="submit"
            disabled={!manualToken.trim() || processing}
            className="shrink-0 rounded-lg bg-[#1C1917] px-4 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
          >
            Verify
          </button>
        </form>
      </div>

      {result && (
        <div
          role="status"
          aria-live="polite"
          className={
            isSuccess
              ? 'mt-5 rounded-xl border border-[#2D5A43]/35 bg-[#E9F0EC] p-5 sm:p-6'
              : isWarning || isInvalid
                ? 'mt-5 rounded-xl border border-[#8C3A32]/35 bg-[#F4E8E6] p-5 sm:p-6'
                : 'mt-5 rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-5 sm:p-6'
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {isSuccess ? (
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#2D5A43]" />
              ) : isWarning ? (
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-[#8C3A32]" />
              ) : (
                <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#8C3A32]" />
              )}
              <div>
                <h2
                  className={
                    isSuccess
                      ? 'text-lg font-bold tracking-tight text-[#2D5A43] sm:text-xl'
                      : 'text-lg font-bold tracking-tight text-[#8C3A32] sm:text-xl'
                  }
                >
                  {result.heading}
                </h2>
                <p className="mt-0.5 text-sm text-[#1C1917]">{result.subtitle}</p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[#6B6258]">{result.time}</span>
          </div>

          {result.team && (
            <div className="mt-4 flex flex-col gap-3 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1C1917]">
                    {result.team.teamId || 'NO-ID'}
                  </span>
                  <span className="text-base font-semibold text-[#1C1917]">
                    {result.team.teamName}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#6B6258]">
                  {result.team.roomName} ·{' '}
                  <span className="font-mono font-medium text-[#1C1917]">
                    {result.team.seatLabel || 'TBD'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <StatusBadge
                  label={result.team.brunchClaimed ? 'Brunch Claimed' : 'Brunch Pending'}
                  variant={result.team.brunchClaimed ? 'emerald' : 'neutral'}
                />
                <StatusBadge
                  label={result.team.dinnerClaimed ? 'Early Dinner Claimed' : 'Early Dinner Pending'}
                  variant={result.team.dinnerClaimed ? 'emerald' : 'neutral'}
                />
              </div>
            </div>
          )}

          <div className="mt-3 font-mono text-[11px] text-[#6B6258]">
            Token: {result.token}
          </div>
        </div>
      )}

      {recentScans.length > 0 && (
        <div className="mt-6 space-y-2">
          <div className="text-xs font-medium text-[#6B6258]">Recent scans (this session)</div>
          <div className="divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FAF7F2]">
            {recentScans.map((entry) => {
              const ok = entry.status === 'brunch' || entry.status === 'dinner'
              return (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-[#1C1917]">
                      {entry.team ? `${entry.team.teamId} · ${entry.team.teamName}` : entry.token}
                    </span>
                    <span className="ml-2 text-[#6B6258]">{entry.heading}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="font-mono text-[11px] text-[#6B6258]">{entry.time}</span>
                    <StatusBadge
                      label={
                        entry.status === 'brunch'
                          ? 'Brunch'
                          : entry.status === 'dinner'
                            ? 'Early Dinner'
                            : entry.status === 'exhausted'
                              ? '2/2 Used'
                              : 'Invalid'
                      }
                      variant={ok ? 'emerald' : 'red'}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
