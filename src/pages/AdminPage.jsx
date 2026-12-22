import { useCallback, useEffect, useRef, useState } from 'react'
import { Lock, LogOut, Trophy, LifeBuoy, Megaphone, Upload, Utensils, AlertCircle } from 'lucide-react'
import StatusBadge from '../components/StatusBadge'
import Toast from '../components/Toast'
import AdminLeaderboardTab from '../components/AdminLeaderboardTab'
import AdminHelpdeskTab from '../components/AdminHelpdeskTab'
import AdminBroadcastTab from '../components/AdminBroadcastTab'
import AdminDataImportTab from '../components/AdminDataImportTab'
import AdminMealsTab from '../components/AdminMealsTab'

const ADMIN_SESSION_KEY = 'technova_admin_unlocked'
const ATTEMPTS_KEY = 'technova_admin_attempts'
const LOCKOUT_KEY = 'technova_admin_lockout_until'
const MAX_ATTEMPTS = 3
const LOCKOUT_MS = 5 * 60 * 1000
const EXPECTED_PIN = String(import.meta.env.VITE_ADMIN_PIN || '2027')

const TABS = [
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'meals', label: 'Meal Override', icon: Utensils },
  { id: 'helpdesk', label: 'Helpdesk', icon: LifeBuoy },
  { id: 'broadcast', label: 'Broadcast', icon: Megaphone },
  { id: 'data_import', label: 'Data Import', icon: Upload },
]

function readUnlocked() {
  try {
    return localStorage.getItem(ADMIN_SESSION_KEY) === 'true'
  } catch {
    return false
  }
}

function readAttempts() {
  try {
    const val = Number(localStorage.getItem(ATTEMPTS_KEY))
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0
  } catch {
    return 0
  }
}

function readLockoutUntil() {
  try {
    const val = Number(localStorage.getItem(LOCKOUT_KEY))
    return Number.isFinite(val) && val > 0 ? val : 0
  } catch {
    return 0
  }
}

function clearLockoutState() {
  try {
    localStorage.removeItem(ATTEMPTS_KEY)
    localStorage.removeItem(LOCKOUT_KEY)
  } catch {
    undefined
  }
}

function formatCountdown(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export default function AdminPage() {
  const [unlocked, setUnlocked] = useState(readUnlocked)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [attempts, setAttempts] = useState(readAttempts)
  const [lockoutUntil, setLockoutUntil] = useState(() => {
    const saved = readLockoutUntil()
    if (saved > Date.now()) {
      return saved
    }
    if (saved > 0) {
      clearLockoutState()
    }
    return 0
  })
  const [now, setNow] = useState(() => Date.now())
  const [activeTab, setActiveTab] = useState('leaderboard')
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  const remainingMs = lockoutUntil > now ? lockoutUntil - now : 0
  const isLockedOut = remainingMs > 0

  const showToast = useCallback((nextToast) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast(nextToast)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 5000)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!lockoutUntil) {
      return undefined
    }
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (current >= lockoutUntil) {
        clearLockoutState()
        setLockoutUntil(0)
        setAttempts(0)
        setPinError('')
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [lockoutUntil])

  const handleUnlock = (event) => {
    event.preventDefault()
    const current = Date.now()
    if (lockoutUntil > current) {
      setNow(current)
      return
    }
    if (pinInput.trim() !== EXPECTED_PIN) {
      const nextAttempts = attempts + 1
      setAttempts(nextAttempts)
      setPinInput('')
      try {
        localStorage.setItem(ATTEMPTS_KEY, String(nextAttempts))
      } catch {
        undefined
      }
      if (nextAttempts >= MAX_ATTEMPTS) {
        const until = current + LOCKOUT_MS
        setLockoutUntil(until)
        setNow(current)
        setPinError('')
        try {
          localStorage.setItem(LOCKOUT_KEY, String(until))
        } catch {
          undefined
        }
      } else {
        const left = MAX_ATTEMPTS - nextAttempts
        setPinError(
          `Incorrect admin PIN. ${left} ${left === 1 ? 'attempt' : 'attempts'} remaining.`
        )
      }
      return
    }

    clearLockoutState()
    setAttempts(0)
    setLockoutUntil(0)
    setPinError('')
    setPinInput('')
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, 'true')
    } catch {
      undefined
    }
    setUnlocked(true)
  }

  const handleLock = () => {
    try {
      localStorage.removeItem(ADMIN_SESSION_KEY)
    } catch {
      undefined
    }
    setUnlocked(false)
    setPinInput('')
    setPinError('')
  }

  const adminHeader = (
    <header className="sticky top-0 z-40 border-b border-[#DDD4C4] bg-[#FAF7F2]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 text-[#1C1917]">
          <img
            src="/tn-logo.png"
            alt="TECHNOVA 2027"
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span className="text-sm font-semibold tracking-tight text-[#1C1917]">
            TECHNOVA <span className="font-normal text-[#6B6258]">2027</span>
          </span>
          <span className="text-xs text-[#6B6258]">· Admin</span>
        </div>

        <div className="flex items-center gap-3">
          {unlocked ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
                Live
              </span>
              <button
                type="button"
                onClick={handleLock}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lock</span>
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
              <Lock className="h-3.5 w-3.5" />
              <span>Admin Gate</span>
            </span>
          )}
        </div>
      </div>
    </header>
  )

  if (!unlocked) {
    return (
      <>
        {adminHeader}
        <section className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
        <div className="rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-7 sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] text-[#1C1917]">
              <Lock className="h-4 w-4" />
            </div>
            <StatusBadge
              label={isLockedOut ? 'Locked Out' : 'Admin Gate'}
              variant={isLockedOut ? 'red' : 'neutral'}
              dot={isLockedOut}
            />
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
            Admin Access
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6258]">
            Enter the organizer PIN to manage rankings, helpdesk tickets, broadcasts, and CSV data.
          </p>

          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-pin-input"
                className="mb-1.5 block text-xs font-medium text-[#6B6258]"
              >
                Admin PIN
              </label>
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                autoFocus={!isLockedOut}
                disabled={isLockedOut}
                value={pinInput}
                onChange={(event) => setPinInput(event.target.value)}
                placeholder="••••"
                className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 font-mono text-lg tracking-[0.4em] text-[#1C1917] placeholder-[#6B6258]/60 outline-none transition focus:border-[#1C1917] disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            {isLockedOut && (
              <div className="flex items-center gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5 text-xs font-medium text-[#8C3A32]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">
                  Too many attempts. Try again in {formatCountdown(remainingMs)}
                </span>
              </div>
            )}

            {!isLockedOut && pinError && (
              <div className="flex items-center gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5 text-xs text-[#8C3A32]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLockedOut}
              className="flex h-11 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
            >
              {isLockedOut ? 'Locked' : 'Unlock Admin Console'}
            </button>
          </form>
        </div>
      </section>
      </>
    )
  }

  return (
    <>
      {adminHeader}
      <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="border-b border-[#DDD4C4] pb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Operations Console
          </h1>
          <p className="mt-1 text-sm text-[#6B6258]">
            Normalized rankings, IT helpdesk queue, global announcements, and data imports.
          </p>
        </div>

      <div className="mt-2 flex items-center gap-6 overflow-x-auto border-b border-[#DDD4C4]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={
                isActive
                  ? 'inline-flex shrink-0 items-center gap-2 border-b-2 border-[#1C1917] px-1 py-3.5 text-sm font-medium text-[#1C1917] transition'
                  : 'inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-1 py-3.5 text-sm font-medium text-[#6B6258] transition hover:text-[#1C1917]'
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-7">
        {activeTab === 'leaderboard' && <AdminLeaderboardTab showToast={showToast} />}
        {activeTab === 'meals' && <AdminMealsTab showToast={showToast} />}
        {activeTab === 'helpdesk' && <AdminHelpdeskTab showToast={showToast} />}
        {activeTab === 'broadcast' && <AdminBroadcastTab showToast={showToast} />}
        {activeTab === 'data_import' && <AdminDataImportTab showToast={showToast} />}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </section>
    </>
  )
}
