import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Lock,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  X,
  ScanLine,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from '../components/StatusBadge'

const FOOD_UNLOCKED_KEY = 'food_unlocked'
const FOOD_PIN = String(import.meta.env.VITE_FOOD_PIN || '').trim()
const PIN_ENABLED = true

const MEAL_FIELDS = [
  { field: 'brunch_claimed', label: 'Brunch' },
  { field: 'dinner_claimed', label: 'Early Dinner' },
]

function readInitialUnlocked() {
  if (!PIN_ENABLED) {
    return true
  }
  try {
    return sessionStorage.getItem(FOOD_UNLOCKED_KEY) === 'true'
  } catch {
    return false
  }
}

export default function FoodPage() {
  const [unlocked, setUnlocked] = useState(readInitialUnlocked)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')

  const [teams, setTeams] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const fetchTeams = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError('')
    try {
      const list = await pb.collection('teams').getFullList({
        batch: 500,
        filter: 'checked_in = true',
        expand: 'assigned_room',
        sort: 'team_id',
        requestKey: null,
      })
      setTeams(list)
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Unable to load checked-in teams from PocketBase.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (!unlocked) {
      return undefined
    }
    fetchTeams(false)
    let active = true

    pb.collection('teams')
      .subscribe('*', () => {
        if (active) {
          fetchTeams(true)
        }
      })
      .catch(() => {})

    return () => {
      active = false
      pb.collection('teams').unsubscribe('*').catch(() => {})
    }
  }, [unlocked, fetchTeams])

  const filteredTeams = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return teams
    }
    return teams.filter((team) => {
      const idMatch = String(team.team_id || '').toLowerCase().includes(query)
      const nameMatch = String(team.team_name || '').toLowerCase().includes(query)
      const tokenMatch = String(team.qr_token || '').toLowerCase().includes(query)
      return idMatch || nameMatch || tokenMatch
    })
  }, [teams, search])

  const stats = useMemo(() => {
    let brunch = 0
    let dinner = 0
    for (const team of teams) {
      if (team.brunch_claimed) {
        brunch += 1
      }
      if (team.dinner_claimed) {
        dinner += 1
      }
    }
    return { total: teams.length, brunch, dinner }
  }, [teams])

  const handleUnlock = (event) => {
    event.preventDefault()
    const entered = pinInput.trim()
    if (!entered) {
      setPinError('Please enter a PIN.')
      return
    }
    if (!FOOD_PIN || entered === FOOD_PIN) {
      setPinError('')
      setPinInput('')
      try {
        sessionStorage.setItem(FOOD_UNLOCKED_KEY, 'true')
      } catch {
        undefined
      }
      setUnlocked(true)
      return
    }
    setPinError('Incorrect PIN.')
    setPinInput('')
  }

  const handleLock = () => {
    try {
      sessionStorage.removeItem(FOOD_UNLOCKED_KEY)
    } catch {
      undefined
    }
    setPinInput('')
    setPinError('')
    setUnlocked(false)
  }

  const foodHeader = (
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
          <span className="text-xs text-[#6B6258]">· Food Desk</span>
        </div>

        <div className="flex items-center gap-3">
          {unlocked ? (
            <>
              <span className="hidden items-center gap-1.5 text-xs text-[#6B6258] sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
                Live
              </span>
              <Link
                to="/scan"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
              >
                <ScanLine className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Scanner</span>
              </Link>
              {PIN_ENABLED && (
                <button
                  type="button"
                  onClick={handleLock}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Lock</span>
                </button>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
              <Lock className="h-3.5 w-3.5" />
              <span>Food Desk</span>
            </span>
          )}
        </div>
      </div>
    </header>
  )

  if (PIN_ENABLED && !unlocked) {
    return (
      <>
        {foodHeader}
        <section className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
          <div className="rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-7 sm:p-8">
            <div className="mb-6 flex items-center justify-between gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] text-[#1C1917]">
                <Lock className="h-4 w-4" />
              </div>
              <StatusBadge label="Food Gate" variant="neutral" dot={false} />
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              Food Desk Access
            </h1>
            <p className="mt-1.5 text-sm text-[#6B6258]">
              Enter the food coordinator PIN to monitor live meal counts and team statuses.
            </p>

            <form onSubmit={handleUnlock} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="food-pin-input"
                  className="mb-1.5 block text-xs font-medium text-[#6B6258]"
                >
                  Food Desk PIN
                </label>
                <input
                  id="food-pin-input"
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
                Unlock Food Desk
              </button>
            </form>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      {foodHeader}
      <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
              Meal Counts &amp; Status
            </h1>
            <p className="mt-1 text-sm text-[#6B6258]">
              Live Brunch and Early Dinner tracking (read-only). Contact an admin for manual overrides.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => fetchTeams(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4 sm:p-5">
            <div className="text-xs font-medium text-[#6B6258]">Checked in</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#1C1917] sm:text-3xl">
              {stats.total}
            </div>
          </div>
          <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4 sm:p-5">
            <div className="text-xs font-medium text-[#6B6258]">Brunch claimed</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#2D5A43] sm:text-3xl">
              {stats.brunch}
            </div>
          </div>
          <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4 sm:p-5">
            <div className="text-xs font-medium text-[#6B6258]">Early Dinner claimed</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#2D5A43] sm:text-3xl">
              {stats.dinner}
            </div>
          </div>
        </div>

        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6258]" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search team ID, team name, or QR token..."
            className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] py-2.5 pl-9 pr-9 text-sm text-[#1C1917] placeholder-[#6B6258] outline-none transition focus:border-[#1C1917]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B6258] hover:text-[#1C1917]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-xs text-[#8C3A32]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">{error}</div>
            <button
              type="button"
              onClick={() => fetchTeams(false)}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-10 flex flex-col items-center justify-center gap-2 py-12 text-[#6B6258]">
            <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
            <span className="text-sm">Loading checked-in teams...</span>
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
            <p className="text-sm font-medium text-[#1C1917]">No checked-in teams found.</p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
            {filteredTeams.map((team) => {
              const roomName = team.expand?.assigned_room?.name || 'Unassigned'
              return (
                <div
                  key={team.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1C1917]">
                        {team.team_id || 'NO-ID'}
                      </span>
                      <span className="truncate text-sm font-semibold text-[#1C1917]">
                        {team.team_name}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#6B6258]">
                      <span>
                        {roomName} · <span className="font-mono">{team.seat_label || 'TBD'}</span>
                      </span>
                      {team.qr_token && <span className="font-mono">{team.qr_token}</span>}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                    {MEAL_FIELDS.map(({ field, label }) => {
                      const claimed = Boolean(team[field])
                      return (
                        <span
                          key={field}
                          aria-label={`${label}: ${claimed ? 'Claimed' : 'Pending'}`}
                          className={
                            claimed
                              ? 'inline-flex min-h-[36px] cursor-default items-center justify-center gap-1.5 rounded-md border border-[#2D5A43] bg-[#E9F0EC] px-3 py-1.5 text-xs font-medium text-[#2D5A43]'
                              : 'inline-flex min-h-[36px] cursor-default items-center justify-center gap-1.5 rounded-md border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-1.5 text-xs font-medium text-[#6B6258]'
                          }
                        >
                          {claimed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{label}</span>
                        </span>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </>
  )
}
