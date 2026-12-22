import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, RefreshCw, Loader2, AlertCircle, CheckCircle2, Clock, X, ShieldAlert } from 'lucide-react'
import pb from '../lib/pb'

const MEAL_FIELDS = [
  { field: 'brunch_claimed', label: 'Brunch', shortLabel: 'Brunch' },
  { field: 'dinner_claimed', label: 'Early Dinner', shortLabel: 'Early Dinner' },
]

export default function AdminMealsTab({ showToast }) {
  const [teams, setTeams] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [confirmAction, setConfirmAction] = useState(null)
  const [saving, setSaving] = useState(false)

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
      })
      setTeams(list)
    } catch (err) {
      setError(err?.message || 'Unable to load checked-in teams from PocketBase.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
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
  }, [fetchTeams])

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

  const handleConfirmOverride = async () => {
    if (!confirmAction || saving) {
      return
    }
    const { team, field, label, nextValue } = confirmAction
    setSaving(true)
    try {
      const updated = await pb.collection('teams').update(team.id, {
        [field]: nextValue,
      })
      setTeams((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      )
      setConfirmAction(null)
      showToast({
        variant: 'success',
        title: 'Meal Override Saved',
        message: `${team.team_name}: ${label} marked ${nextValue ? 'Claimed' : 'Pending'}`,
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Override Failed',
        message: err?.message || 'Could not update meal status.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#1C1917]">
            Emergency Meal Override
          </h2>
          <p className="mt-0.5 text-xs text-[#6B6258]">
            Manual overrides require confirmation. Standard redemption happens via /scan.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing || loading}
          onClick={() => fetchTeams(true)}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4">
          <div className="text-xs font-medium text-[#6B6258]">Checked in</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#1C1917]">
            {stats.total}
          </div>
        </div>
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4">
          <div className="text-xs font-medium text-[#6B6258]">Brunch claimed</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#2D5A43]">
            {stats.brunch}
          </div>
        </div>
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-4">
          <div className="text-xs font-medium text-[#6B6258]">Early Dinner claimed</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#2D5A43]">
            {stats.dinner}
          </div>
        </div>
      </div>

      <div className="relative">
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
        <div className="flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-xs text-[#8C3A32]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-12 text-[#6B6258]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
          <span className="text-sm">Loading checked-in teams...</span>
        </div>
      ) : filteredTeams.length === 0 ? (
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">No checked-in teams found.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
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
                      <button
                        key={field}
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            team,
                            field,
                            label,
                            nextValue: !claimed,
                          })
                        }
                        className={
                          claimed
                            ? 'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-[#2D5A43] bg-[#E9F0EC] px-3 py-1.5 text-xs font-medium text-[#2D5A43] transition hover:bg-[#dce6e0]'
                            : 'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-1.5 text-xs font-medium text-[#6B6258] transition hover:border-[#1C1917]/40 hover:text-[#1C1917]'
                        }
                      >
                        {claimed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="meal-override-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4"
          onClick={() => {
            if (!saving) {
              setConfirmAction(null)
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#DDD4C4] pb-4">
              <div className="flex items-center gap-2 text-[#8C3A32]">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <h3
                  id="meal-override-title"
                  className="text-base font-semibold tracking-tight text-[#1C1917]"
                >
                  Confirm Meal Override
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmAction(null)}
                aria-label="Close confirmation"
                className="rounded-md p-1 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#6B6258]">
              Manually mark{' '}
              <span className="font-semibold text-[#1C1917]">{confirmAction.label}</span> as{' '}
              <span
                className={
                  confirmAction.nextValue
                    ? 'font-semibold text-[#2D5A43]'
                    : 'font-semibold text-[#8C3A32]'
                }
              >
                {confirmAction.nextValue ? 'Claimed' : 'Pending (Unclaimed)'}
              </span>{' '}
              for{' '}
              <span className="font-semibold text-[#1C1917]">
                {confirmAction.team.team_id} · {confirmAction.team.team_name}
              </span>
              ?
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmAction(null)}
                className="h-10 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] text-sm font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmOverride}
                className={
                  confirmAction.nextValue
                    ? 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#2D5A43] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#234735] disabled:opacity-50'
                    : 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#8C3A32] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#732E27] disabled:opacity-50'
                }
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{saving ? 'Updating...' : 'Confirm'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
