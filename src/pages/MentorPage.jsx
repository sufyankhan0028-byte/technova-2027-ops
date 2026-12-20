import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Lock,
  LogOut,
  MapPin,
  ChevronRight,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from '../components/StatusBadge'
import Toast from '../components/Toast'
import MentorScoringModal from '../components/MentorScoringModal'

const SESSION_KEY = 'technova_mentor_session'
const REQUIRE_EXACT_PIN = false

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw)
    if (parsed?.mentor_name && /^\d{4}$/.test(String(parsed?.mentor_pin || '')) && parsed?.room_id) {
      return {
        mentor_id: String(parsed.mentor_id || ''),
        mentor_name: String(parsed.mentor_name),
        mentor_pin: String(parsed.mentor_pin),
        room_id: String(parsed.room_id),
        room_name: String(parsed.room_name || ''),
        room_floor: String(parsed.room_floor || ''),
      }
    }
    return null
  } catch {
    return null
  }
}

function sortMentors(list) {
  return [...list].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      sensitivity: 'base',
    })
  )
}

function sortTeamsBySeat(list) {
  return [...list].sort((a, b) => {
    const seatA = String(a.seat_label || '')
    const seatB = String(b.seat_label || '')
    if (seatA && seatB && seatA !== seatB) {
      return seatA.localeCompare(seatB, undefined, { numeric: true, sensitivity: 'base' })
    }
    return String(a.team_name || '').localeCompare(String(b.team_name || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  })
}

export default function MentorPage() {
  const [session, setSession] = useState(readSession)
  const [mentors, setMentors] = useState([])
  const [mentorsLoading, setMentorsLoading] = useState(true)
  const [mentorsError, setMentorsError] = useState('')
  const [selectedMentorId, setSelectedMentorId] = useState('')
  const [pin, setPin] = useState('')
  const [loginError, setLoginError] = useState('')

  const [teams, setTeams] = useState([])
  const [scoresByTeam, setScoresByTeam] = useState({})
  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState('')
  const [filter, setFilter] = useState('all')
  const [activeTeamId, setActiveTeamId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  const showToast = useCallback((nextToast) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast(nextToast)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 4500)
  }, [])

  useEffect(() => {
    let active = true
    const loadMentors = async () => {
      setMentorsLoading(true)
      setMentorsError('')
      try {
        const list = sortMentors(
          await pb.collection('mentors').getFullList({
            batch: 200,
            expand: 'assigned_room',
            sort: 'name',
          })
        )
        if (active) {
          setMentors(list)
        }
      } catch (err) {
        if (active) {
          setMentors([])
          setMentorsError(err?.message || 'Unable to load mentors from PocketBase.')
        }
      } finally {
        if (active) {
          setMentorsLoading(false)
        }
      }
    }
    loadMentors()
    return () => {
      active = false
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const selectedMentor = useMemo(
    () => (selectedMentorId ? mentors.find((m) => m.id === selectedMentorId) || null : null),
    [selectedMentorId, mentors]
  )

  const fetchRoomScoringData = useCallback(async (activeSession) => {
    if (!activeSession) {
      return
    }
    setDataLoading(true)
    setDataError('')
    try {
      const [teamList, scoreList] = await Promise.all([
        pb.collection('teams').getFullList({
          batch: 200,
          filter: `assigned_room = "${activeSession.room_id}" && checked_in = true`,
        }),
        pb.collection('scores').getFullList({
          batch: 200,
          filter: `mentor_pin = "${activeSession.mentor_pin}" && room = "${activeSession.room_id}"`,
        }),
      ])
      setTeams(sortTeamsBySeat(teamList))
      const map = {}
      for (const score of scoreList) {
        if (score.team) {
          map[score.team] = score
        }
      }
      setScoresByTeam(map)
    } catch (error) {
      setDataError(error?.message || 'Unable to load assigned teams or scores.')
    } finally {
      setDataLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!session) {
      return undefined
    }
    fetchRoomScoringData(session)

    let active = true

    pb.collection('teams')
      .subscribe('*', (event) => {
        if (!active) {
          return
        }
        const { action, record } = event
        if (!record?.id) {
          return
        }
        setTeams((prev) => {
          const belongsHere = record.assigned_room === session.room_id && Boolean(record.checked_in)
          if (action === 'delete' || !belongsHere) {
            return prev.filter((item) => item.id !== record.id)
          }
          const index = prev.findIndex((item) => item.id === record.id)
          if (index === -1) {
            return sortTeamsBySeat([...prev, record])
          }
          const next = [...prev]
          next[index] = record
          return sortTeamsBySeat(next)
        })
      })
      .catch(() => {})

    pb.collection('scores')
      .subscribe('*', (event) => {
        if (!active) {
          return
        }
        const { action, record } = event
        if (!record?.team || String(record.mentor_pin) !== session.mentor_pin) {
          return
        }
        setScoresByTeam((prev) => {
          if (action === 'delete') {
            const next = { ...prev }
            delete next[record.team]
            return next
          }
          return { ...prev, [record.team]: record }
        })
      })
      .catch(() => {})

    return () => {
      active = false
      pb.collection('teams').unsubscribe('*').catch(() => {})
      pb.collection('scores').unsubscribe('*').catch(() => {})
    }
  }, [session, fetchRoomScoringData])

  const handleLogin = (event) => {
    event.preventDefault()
    if (!selectedMentor) {
      setLoginError('Select your name from the mentor list.')
      return
    }
    const cleanPin = pin.trim()
    if (!/^\d{4}$/.test(cleanPin)) {
      setLoginError('Please enter any 4-digit numeric PIN.')
      return
    }
    if (REQUIRE_EXACT_PIN) {
      const expectedPin = String(selectedMentor.pin || '').trim()
      if (!expectedPin || cleanPin !== expectedPin) {
        setLoginError('Incorrect PIN for the selected mentor.')
        return
      }
    }
    const assignedRoom = selectedMentor.expand?.assigned_room || null
    const roomId = selectedMentor.assigned_room || assignedRoom?.id || ''
    if (!roomId) {
      setLoginError('No room is assigned to this mentor yet.')
      return
    }
    const nextSession = {
      mentor_id: selectedMentor.id,
      mentor_name: selectedMentor.name,
      mentor_pin: cleanPin,
      room_id: roomId,
      room_name: assignedRoom?.name || 'Assigned Room',
      room_floor: assignedRoom?.floor || '',
    }
    setLoginError('')
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
    } catch {
      undefined
    }
    setSession(nextSession)
  }

  const handleLogout = () => {
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch {
      undefined
    }
    setSession(null)
    setTeams([])
    setScoresByTeam({})
    setActiveTeamId(null)
    setFilter('all')
    setPin('')
    setLoginError('')
  }

  const handleSaveScore = async (team, scoreData) => {
    if (!session) {
      return
    }
    setSaving(true)
    const payload = {
      team: team.id,
      room: session.room_id,
      mentor_name: session.mentor_name,
      mentor_pin: session.mentor_pin,
      mvp_quality: scoreData.mvp_quality,
      innovation: scoreData.innovation,
      technical_execution: scoreData.technical_execution,
      problem_clarity: scoreData.problem_clarity,
      market_feasibility: scoreData.market_feasibility,
      revenue_potential: scoreData.revenue_potential,
      presentation: scoreData.presentation,
      raw_total: scoreData.raw_total,
      notes: scoreData.notes,
    }

    try {
      const existingList = await pb.collection('scores').getList(1, 1, {
        filter: `team = "${team.id}" && mentor_pin = "${session.mentor_pin}"`,
      })
      const existing = existingList.items[0] || scoresByTeam[team.id]
      const saved = existing
        ? await pb.collection('scores').update(existing.id, payload)
        : await pb.collection('scores').create(payload)

      setScoresByTeam((prev) => ({ ...prev, [team.id]: saved }))
      setActiveTeamId(null)
      showToast({
        variant: 'success',
        title: existing ? 'Score Updated' : 'Score Saved',
        message: `${team.team_name} (${saved.raw_total}/70)`,
      })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Save Failed',
        message: error?.message || 'Could not save score. Please retry.',
      })
    } finally {
      setSaving(false)
    }
  }

  const scoredCount = useMemo(
    () => teams.filter((team) => Boolean(scoresByTeam[team.id])).length,
    [teams, scoresByTeam]
  )

  const filteredTeams = useMemo(() => {
    if (filter === 'pending') {
      return teams.filter((team) => !scoresByTeam[team.id])
    }
    if (filter === 'scored') {
      return teams.filter((team) => Boolean(scoresByTeam[team.id]))
    }
    return teams
  }, [teams, scoresByTeam, filter])

  const activeTeam = useMemo(
    () => (activeTeamId ? teams.find((team) => team.id === activeTeamId) || null : null),
    [activeTeamId, teams]
  )

  const currentRoomName = session?.room_name || 'Assigned Room'
  const selectedMentorRoom = selectedMentor?.expand?.assigned_room || null

  const mentorHeader = (
    <header className="sticky top-0 z-40 border-b border-[#DDD4C4] bg-[#FAF7F2]">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 text-[#1C1917]">
          <img
            src="/tn-logo.png"
            alt="TECHNOVA 2027"
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span className="text-sm font-semibold tracking-tight text-[#1C1917]">
            TECHNOVA <span className="font-normal text-[#6B6258]">2027</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          {session ? (
            <>
              <span className="hidden items-center gap-1.5 text-xs font-medium text-[#2D5A43] sm:inline-flex">
                <MapPin className="h-3.5 w-3.5" />
                <span>{currentRoomName}</span>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lock / Sign Out</span>
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
              <Lock className="h-3.5 w-3.5" />
              <span>Mentor Portal</span>
            </span>
          )}
        </div>
      </div>
    </header>
  )

  if (!session) {
    return (
      <>
        {mentorHeader}
        <section className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
          <div className="rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-7 sm:p-8">
            <div className="mb-6 flex items-center justify-between gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] text-[#1C1917]">
                <Lock className="h-4 w-4" />
              </div>
              <StatusBadge label="PIN Required" variant="neutral" dot={false} />
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              Mentor Sign In
            </h1>
            <p className="mt-1.5 text-sm text-[#6B6258]">
              Select your name and enter your 4-digit PIN to evaluate teams in your assigned room.
            </p>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="mentor-select"
                  className="mb-1.5 block text-xs font-medium text-[#6B6258]"
                >
                  Mentor
                </label>
                <select
                  id="mentor-select"
                  value={selectedMentorId}
                  disabled={mentorsLoading || mentors.length === 0}
                  onChange={(event) => {
                    setSelectedMentorId(event.target.value)
                    setLoginError('')
                  }}
                  className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 text-sm text-[#1C1917] outline-none transition focus:border-[#1C1917] disabled:opacity-50"
                >
                  <option value="">
                    {mentorsLoading
                      ? 'Loading mentors...'
                      : mentors.length === 0
                        ? 'No mentors available'
                        : 'Select your name...'}
                  </option>
                  {mentors.map((mentor) => (
                    <option key={mentor.id} value={mentor.id}>
                      {mentor.name}
                    </option>
                  ))}
                </select>
                {mentorsError && (
                  <p className="mt-1.5 text-xs text-[#8C3A32]">{mentorsError}</p>
                )}
              </div>

              {selectedMentor && (
                <div className="flex items-center gap-2 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-2.5 text-xs text-[#6B6258]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2D5A43]" />
                  <span>
                    Assigned:{' '}
                    <span className="font-medium text-[#1C1917]">
                      {selectedMentorRoom?.name || 'Unassigned'}
                      {selectedMentorRoom?.floor ? ` · ${selectedMentorRoom.floor}` : ''}
                    </span>
                  </span>
                </div>
              )}

              <div>
                <label
                  htmlFor="mentor-pin"
                  className="mb-1.5 block text-xs font-medium text-[#6B6258]"
                >
                  4-digit PIN
                </label>
                <input
                  id="mentor-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(event) => {
                    setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                    setLoginError('')
                  }}
                  placeholder="••••"
                  className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 font-mono text-lg tracking-[0.45em] text-[#1C1917] placeholder-[#6B6258]/60 outline-none transition focus:border-[#1C1917]"
                />
                {!REQUIRE_EXACT_PIN && (
                  <p className="mt-1.5 text-[11px] text-[#6B6258]">
                    Demo mode: enter any 4-digit numeric PIN.
                  </p>
                )}
              </div>

              {loginError && (
                <div className="flex items-center gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5 text-xs text-[#8C3A32]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={mentorsLoading}
                className="mt-2 flex h-11 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:opacity-50"
              >
                Unlock Scoring Console
              </button>
            </form>
          </div>
        </section>
      </>
    )
  }

  const progressPct = teams.length > 0 ? Math.round((scoredCount / teams.length) * 100) : 0

  return (
    <>
      {mentorHeader}
      <section className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2D5A43] sm:hidden">
              <MapPin className="h-3.5 w-3.5" />
              <span>{currentRoomName}</span>
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1C1917] sm:mt-0">
              {session.mentor_name}
            </h1>
            <p className="mt-0.5 text-xs text-[#6B6258]">
              Round 1 Judging · {currentRoomName}
              {session.room_floor ? ` (${session.room_floor})` : ''} · PIN ••{session.mentor_pin.slice(-2)}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
              Live
            </span>
            <button
              type="button"
              disabled={dataLoading}
              onClick={() => fetchRoomScoringData(session)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#6B6258]">Scoring progress</span>
            <span className="text-xs font-medium tabular-nums text-[#2D5A43]">{progressPct}%</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#1C1917]">
              {scoredCount}
            </span>
            <span className="text-sm tabular-nums text-[#6B6258]">/ {teams.length} teams scored</span>
          </div>
          <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
            <div
              className="h-full rounded-full bg-[#2D5A43] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-1.5">
          {[
            { id: 'all', label: 'All', count: teams.length },
            { id: 'pending', label: 'Pending', count: teams.length - scoredCount },
            { id: 'scored', label: 'Scored', count: scoredCount },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={
                filter === item.id
                  ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917] bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#FAF7F2] transition'
                  : 'inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
              }
            >
              <span>{item.label}</span>
              <span className="tabular-nums opacity-75">{item.count}</span>
            </button>
          ))}
        </div>

        {dataError && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-xs text-[#8C3A32]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">{dataError}</div>
          </div>
        )}

        {dataLoading && teams.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center gap-2 py-12 text-[#6B6258]">
            <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
            <span className="text-sm">Loading room teams...</span>
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
            <p className="text-sm font-medium text-[#1C1917]">
              {teams.length === 0
                ? `No checked-in teams assigned to ${currentRoomName} yet.`
                : 'No teams match this filter.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FAF7F2]">
            {filteredTeams.map((team) => {
              const score = scoresByTeam[team.id]
              const isScored = Boolean(score)
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => setActiveTeamId(team.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-[#FFFFFF]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="inline-flex min-w-[4.5rem] shrink-0 items-center justify-center rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-2 font-mono text-xs font-medium text-[#1C1917]">
                      {team.seat_label || 'SEAT'}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold tracking-tight text-[#1C1917]">
                        {team.team_name}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6B6258]">
                        <span className="font-mono">{team.team_id || 'NO-ID'}</span>
                        {team.leader_name && <span className="truncate">{team.leader_name}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <StatusBadge
                      label={isScored ? `Scored (${score.raw_total}/70)` : 'Pending'}
                      variant={isScored ? 'emerald' : 'neutral'}
                    />
                    <ChevronRight className="h-4 w-4 text-[#6B6258]" />
                  </div>
                </button>
              )
            })}
          </div>
        )}

        <MentorScoringModal
          team={activeTeam}
          existingScore={activeTeam ? scoresByTeam[activeTeam.id] || null : null}
          busy={saving}
          onClose={() => setActiveTeamId(null)}
          onSave={handleSaveScore}
        />

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </section>
    </>
  )
}
