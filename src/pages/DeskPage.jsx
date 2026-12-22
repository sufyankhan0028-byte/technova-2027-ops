import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Search,
  RefreshCw,
  MapPin,
  ArrowRightLeft,
  IdCard,
  Loader2,
  X,
  AlertCircle,
  QrCode,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from '../components/StatusBadge'
import Toast from '../components/Toast'
import TeamActionModal from '../components/TeamActionModal'
import CheckInConfirmModal from '../components/CheckInConfirmModal'

const SIZE_OPTIONS = [2, 3, 4]
const PAGE_SIZE = 60

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'checked_in', label: 'Checked In' },
]

const MEAL_STATUSES = [
  { field: 'brunch_claimed', label: 'Brunch' },
  { field: 'dinner_claimed', label: 'Early Dinner' },
]

function generateQrToken(teamId) {
  const prefix = String(teamId || 'TN').trim() || 'TN'
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 6)
      : Math.random().toString(36).slice(2, 8)
  return `${prefix}-${suffix}`
}

function sortTeams(list) {
  return [...list].sort((a, b) => {
    const idA = String(a.team_id || '')
    const idB = String(b.team_id || '')
    if (idA && idB && idA !== idB) {
      return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' })
    }
    return String(a.team_name || '').localeCompare(String(b.team_name || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  })
}

function sortRooms(list) {
  return [...list].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  )
}

function formatSeatLabel(size, seatNumber) {
  const safeNum = Math.max(1, Number(seatNumber) || 1)
  return `T${size}-${String(safeNum).padStart(2, '0')}`
}

function applyRealtimeEvent(prev, event, sortFn) {
  const { action, record } = event
  if (!record?.id) {
    return prev
  }
  if (action === 'delete') {
    return prev.filter((item) => item.id !== record.id)
  }
  const index = prev.findIndex((item) => item.id === record.id)
  if (index === -1) {
    return sortFn([...prev, record])
  }
  const next = [...prev]
  next[index] = record
  return sortFn(next)
}

export default function DeskPage() {
  const [teams, setTeams] = useState([])
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [pendingTeamId, setPendingTeamId] = useState(null)
  const [pendingPerks, setPendingPerks] = useState({})
  const [modalTeamId, setModalTeamId] = useState(null)
  const [modalBusy, setModalBusy] = useState(false)
  const [qrBusyId, setQrBusyId] = useState(null)
  const [checkInConfirmation, setCheckInConfirmation] = useState(null)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  const showToast = useCallback((nextToast) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast(nextToast)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 5500)
  }, [])

  const fetchAllData = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setLoadError('')
    try {
      const [teamRecords, roomRecords] = await Promise.all([
        pb.collection('teams').getFullList({ batch: 500, sort: 'team_id' }),
        pb.collection('rooms').getFullList({ batch: 200, sort: 'name' }),
      ])
      setTeams(sortTeams(teamRecords))
      setRooms(sortRooms(roomRecords))
    } catch (error) {
      setLoadError(error?.message || 'Unable to load teams and rooms from PocketBase.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData(false)

    let active = true

    pb.collection('teams')
      .subscribe('*', (event) => {
        if (active) {
          setTeams((prev) => applyRealtimeEvent(prev, event, sortTeams))
        }
      })
      .catch(() => {})

    pb.collection('rooms')
      .subscribe('*', (event) => {
        if (active) {
          setRooms((prev) => applyRealtimeEvent(prev, event, sortRooms))
        }
      })
      .catch(() => {})

    return () => {
      active = false
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
      pb.collection('teams').unsubscribe('*').catch(() => {})
      pb.collection('rooms').unsubscribe('*').catch(() => {})
    }
  }, [fetchAllData])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search, filter])

  const roomsById = useMemo(() => {
    const map = new Map()
    for (const room of rooms) {
      map.set(room.id, room)
    }
    return map
  }, [rooms])

  const stats = useMemo(() => {
    let checkedIn = 0
    let participantsIn = 0
    for (const team of teams) {
      if (team.checked_in) {
        checkedIn += 1
        participantsIn += Number(team.team_size || 0)
      }
    }
    return {
      total: teams.length,
      checkedIn,
      pending: teams.length - checkedIn,
      participantsIn,
    }
  }, [teams])

  const filteredTeams = useMemo(() => {
    const query = search.trim().toLowerCase()
    return teams.filter((team) => {
      if (filter === 'pending' && team.checked_in) {
        return false
      }
      if (filter === 'checked_in' && !team.checked_in) {
        return false
      }
      if (!query) {
        return true
      }
      const nameMatch = String(team.team_name || '').toLowerCase().includes(query)
      const idMatch = String(team.team_id || '').toLowerCase().includes(query)
      const leaderMatch = String(team.leader_name || '').toLowerCase().includes(query)
      return nameMatch || idMatch || leaderMatch
    })
  }, [teams, search, filter])

  const displayedTeams = useMemo(
    () => filteredTeams.slice(0, visibleCount),
    [filteredTeams, visibleCount]
  )

  const modalTeam = useMemo(
    () => (modalTeamId ? teams.find((team) => team.id === modalTeamId) || null : null),
    [modalTeamId, teams]
  )

  const handleCheckIn = async (team, size) => {
    if (pendingTeamId) {
      return
    }
    setPendingTeamId(team.id)
    const usedField = `used_size_${size}`
    const capField = `cap_size_${size}`

    try {
      const freshTeam = await pb.collection('teams').getOne(team.id)
      if (freshTeam.checked_in) {
        setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: freshTeam }, sortTeams))
        const existingRoom = roomsById.get(freshTeam.assigned_room)
        showToast({
          variant: 'error',
          title: 'Already Checked In',
          message: `${freshTeam.team_name} -> ${existingRoom?.name || 'Assigned Room'} (${freshTeam.seat_label || 'Seated'})`,
        })
        return
      }

      const freshRooms = sortRooms(await pb.collection('rooms').getFullList({ batch: 200, sort: 'name' }))
      setRooms(freshRooms)

      let chosenRoom = null
      let updatedRoom = null

      for (const room of freshRooms) {
        if (room.is_closed) {
          continue
        }
        const cap = Number(room[capField] || 0)
        const used = Number(room[usedField] || 0)
        if (used >= cap) {
          continue
        }

        const incremented = await pb.collection('rooms').update(room.id, {
          [`${usedField}+`]: 1,
        })

        const newUsed = Number(incremented[usedField] || 0)
        const freshCap = Number(incremented[capField] || cap)

        if (newUsed <= freshCap) {
          chosenRoom = room
          updatedRoom = incremented
          break
        }

        await pb.collection('rooms').update(room.id, {
          [`${usedField}-`]: 1,
        }).catch(() => {})
      }

      if (!chosenRoom || !updatedRoom) {
        showToast({
          variant: 'error',
          title: 'No Capacity Available',
          message: `No open room has space left for Size ${size} teams.`,
          detail: 'Open a room or increase capacity in /rooms or PocketBase.',
        })
        return
      }

      setRooms((prev) => applyRealtimeEvent(prev, { action: 'update', record: updatedRoom }, sortRooms))

      const seatLabel = formatSeatLabel(size, updatedRoom[usedField])
      const qrToken = String(freshTeam.qr_token || '').trim() || generateQrToken(freshTeam.team_id || team.team_id)

      try {
        const updatedTeam = await pb.collection('teams').update(team.id, {
          checked_in: true,
          checked_in_at: new Date().toISOString(),
          team_size: size,
          assigned_room: chosenRoom.id,
          seat_label: seatLabel,
          qr_token: qrToken,
        })
        setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: updatedTeam }, sortTeams))
        const savedQrToken = String(updatedTeam.qr_token || '').trim()
        if (!savedQrToken) {
          showToast({
            variant: 'error',
            title: 'QR Pass Not Saved',
            message: 'Check-in succeeded, but PocketBase did not save "qr_token". Add "qr_token" (text) to the "teams" collection.',
          })
        }
        setCheckInConfirmation({
          teamId: updatedTeam.team_id || '',
          teamName: updatedTeam.team_name || '',
          leaderName: updatedTeam.leader_name || '',
          leaderEmail: updatedTeam.leader_email || '',
          roomName: chosenRoom.name || '',
          floor: chosenRoom.floor ?? '',
          seatLabel,
          teamSize: size,
          qrToken: savedQrToken,
          isReopen: false,
        })
      } catch (teamUpdateError) {
        await pb.collection('rooms').update(chosenRoom.id, {
          [`${usedField}-`]: 1,
        }).catch(() => {})
        throw teamUpdateError
      }
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Check-In Failed',
        message: error?.message || 'Could not complete check-in. Please retry.',
      })
    } finally {
      setPendingTeamId(null)
    }
  }

  const handleViewQr = async (team) => {
    if (qrBusyId) {
      return
    }
    const room = team.assigned_room ? roomsById.get(team.assigned_room) : null
    let qrToken = String(team.qr_token || '').trim()

    if (!qrToken) {
      setQrBusyId(team.id)
      try {
        const candidateToken = generateQrToken(team.team_id)
        const updated = await pb.collection('teams').update(
          team.id,
          { qr_token: candidateToken },
          { requestKey: null }
        )
        setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: updated }, sortTeams))
        const persistedToken = String(updated.qr_token || '').trim()
        if (!persistedToken) {
          showToast({
            variant: 'error',
            title: 'QR Pass Not Saved',
            message: 'PocketBase did not persist "qr_token". Add "qr_token" (text), "brunch_claimed" (bool), and "dinner_claimed" (bool) to the "teams" collection.',
          })
          return
        }
        qrToken = persistedToken
      } catch (error) {
        console.error('QR generation error:', error, error?.data, error?.status)
        showToast({
          variant: 'error',
          title: 'QR Generation Failed',
          message: error?.data?.message || error?.message || 'Could not generate meal pass QR token.',
        })
        return
      } finally {
        setQrBusyId(null)
      }
    }

    setCheckInConfirmation({
      teamId: team.team_id || '',
      teamName: team.team_name || '',
      leaderName: team.leader_name || '',
      leaderEmail: team.leader_email || '',
      roomName: room?.name || 'Unassigned',
      floor: room?.floor ?? '',
      seatLabel: team.seat_label || 'TBD',
      teamSize: Number(team.team_size || 0),
      qrToken,
      isReopen: true,
    })
  }

  const handleTogglePerk = async (team, field) => {
    const key = `${team.id}:${field}`
    if (pendingPerks[key]) {
      return
    }
    const previousValue = Boolean(team[field])
    const nextValue = !previousValue

    setPendingPerks((prev) => ({ ...prev, [key]: true }))
    setTeams((prev) =>
      prev.map((item) => (item.id === team.id ? { ...item, [field]: nextValue } : item))
    )

    try {
      const updated = await pb.collection('teams').update(team.id, {
        [field]: nextValue,
      })
      setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: updated }, sortTeams))
    } catch (error) {
      setTeams((prev) =>
        prev.map((item) => (item.id === team.id ? { ...item, [field]: previousValue } : item))
      )
      showToast({
        variant: 'error',
        title: 'Update Failed',
        message: error?.message || `Could not update ${field} for ${team.team_name}.`,
      })
    } finally {
      setPendingPerks((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const handleUndoCheckIn = async (team) => {
    setModalBusy(true)
    try {
      const freshTeam = await pb.collection('teams').getOne(team.id)
      const oldRoomId = freshTeam.assigned_room
      const oldSize = Number(freshTeam.team_size || 0)

      if (oldRoomId && SIZE_OPTIONS.includes(oldSize)) {
        const oldUsedField = `used_size_${oldSize}`
        const oldRoom = await pb.collection('rooms').getOne(oldRoomId)
        const nextOldUsed = Math.max(0, Number(oldRoom[oldUsedField] || 0) - 1)
        const updatedOldRoom = await pb.collection('rooms').update(oldRoomId, {
          [oldUsedField]: nextOldUsed,
        })
        setRooms((prev) =>
          applyRealtimeEvent(prev, { action: 'update', record: updatedOldRoom }, sortRooms)
        )
      }

      const updatedTeam = await pb.collection('teams').update(team.id, {
        checked_in: false,
        checked_in_at: '',
        assigned_room: '',
        seat_label: '',
      })

      setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: updatedTeam }, sortTeams))
      setModalTeamId(null)
      showToast({
        variant: 'success',
        title: 'Check-In Undone',
        message: `${updatedTeam.team_name} moved back to Pending`,
        detail: 'Room occupancy has been decremented.',
      })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Undo Failed',
        message: error?.message || 'Could not undo check-in.',
      })
    } finally {
      setModalBusy(false)
    }
  }

  const handleMoveTeam = async (team, targetRoomId, targetSize) => {
    setModalBusy(true)
    try {
      const freshTeam = await pb.collection('teams').getOne(team.id)
      const oldRoomId = freshTeam.assigned_room
      const oldSize = SIZE_OPTIONS.includes(Number(freshTeam.team_size))
        ? Number(freshTeam.team_size)
        : 2

      if (oldRoomId === targetRoomId && oldSize === targetSize) {
        setModalTeamId(null)
        return
      }

      const newUsedField = `used_size_${targetSize}`
      const targetRoom = await pb.collection('rooms').update(targetRoomId, {
        [`${newUsedField}+`]: 1,
      })

      setRooms((prev) =>
        applyRealtimeEvent(prev, { action: 'update', record: targetRoom }, sortRooms)
      )

      const newSeatLabel = formatSeatLabel(targetSize, targetRoom[newUsedField])

      try {
        const updatedTeam = await pb.collection('teams').update(team.id, {
          team_size: targetSize,
          assigned_room: targetRoom.id,
          seat_label: newSeatLabel,
          checked_in: true,
        })
        setTeams((prev) =>
          applyRealtimeEvent(prev, { action: 'update', record: updatedTeam }, sortTeams)
        )

        if (oldRoomId && SIZE_OPTIONS.includes(oldSize)) {
          const oldUsedField = `used_size_${oldSize}`
          const oldRoom = await pb.collection('rooms').getOne(oldRoomId)
          const nextOldUsed = Math.max(0, Number(oldRoom[oldUsedField] || 0) - 1)
          const updatedOldRoom = await pb.collection('rooms').update(oldRoomId, {
            [oldUsedField]: nextOldUsed,
          })
          setRooms((prev) =>
            applyRealtimeEvent(prev, { action: 'update', record: updatedOldRoom }, sortRooms)
          )
        }

        setModalTeamId(null)
        showToast({
          variant: 'success',
          title: 'Team Reassigned',
          message: `${updatedTeam.team_name} -> ${targetRoom.name} (${newSeatLabel})`,
          detail: `Size ${targetSize}`,
        })
      } catch (teamUpdateError) {
        await pb.collection('rooms').update(targetRoomId, {
          [`${newUsedField}-`]: 1,
        }).catch(() => {})
        throw teamUpdateError
      }
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Move Failed',
        message: error?.message || 'Could not reassign team.',
      })
    } finally {
      setModalBusy(false)
    }
  }

  const progressPct = stats.total > 0 ? Math.round((stats.checkedIn / stats.total) * 100) : 0

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Registration Desk
          </h1>
          <p className="mt-1 text-sm text-[#6B6258]">
            Check in teams, auto-assign seats by size, and track meals and kits.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
            Live
          </span>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => fetchAllData(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="col-span-2 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#6B6258]">Teams checked in</span>
            <span className="text-xs font-medium tabular-nums text-[#2D5A43]">{progressPct}%</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#1C1917]">
              {stats.checkedIn}
            </span>
            <span className="text-sm tabular-nums text-[#6B6258]">/ {stats.total} teams</span>
          </div>
          <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
            <div
              className="h-full rounded-full bg-[#2D5A43] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="text-xs font-medium text-[#6B6258]">Pending</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#1C1917]">
            {stats.pending}
          </div>
          <div className="mt-1 text-xs text-[#6B6258]">Awaiting arrival</div>
        </div>

        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="text-xs font-medium text-[#6B6258]">Headcount in</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#2D5A43]">
            {stats.participantsIn}
          </div>
          <div className="mt-1 text-xs text-[#6B6258]">Verified participants</div>
        </div>
      </div>

      <div className="sticky top-16 z-30 -mx-4 mt-6 border-y border-[#DDD4C4] bg-[#F5F0E6] px-4 py-3 sm:mx-0 sm:rounded-lg sm:border sm:bg-[#FAF7F2] sm:px-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6258]" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search team name, team ID, or leader name..."
              className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] py-2.5 pl-9 pr-9 text-sm text-[#1C1917] placeholder-[#6B6258] outline-none transition focus:border-[#1C1917]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B6258] transition hover:bg-[#DDD4C4]/50 hover:text-[#1C1917]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            {FILTERS.map((item) => {
              const count =
                item.id === 'all'
                  ? stats.total
                  : item.id === 'pending'
                    ? stats.pending
                    : stats.checkedIn
              const isActive = filter === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={
                    isActive
                      ? 'inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#1C1917] bg-[#1C1917] px-3 py-2 text-xs font-medium text-[#FAF7F2] transition'
                      : 'inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
                  }
                >
                  <span>{item.label}</span>
                  <span className="tabular-nums opacity-75">{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="mt-5 flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-sm text-[#5C241E]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8C3A32]" />
          <div className="flex-1">
            <div className="font-semibold text-[#8C3A32]">Connection error</div>
            <p className="mt-0.5 text-xs">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchAllData(false)}
            className="rounded-lg border border-[#8C3A32]/30 bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#8C3A32] transition hover:bg-[#EFE9DD]"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-10 flex flex-col items-center justify-center gap-2 py-12 text-[#6B6258]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
          <span className="text-sm">Loading teams and rooms...</span>
        </div>
      ) : displayedTeams.length === 0 ? (
        <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">No teams match your current filter.</p>
          <p className="mt-1 text-xs text-[#6B6258]">
            Try clearing the search box or switching status filters.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 flex items-center justify-between text-xs text-[#6B6258]">
            <span>
              Showing <span className="font-medium tabular-nums text-[#1C1917]">{displayedTeams.length}</span> of{' '}
              <span className="font-medium tabular-nums text-[#1C1917]">{filteredTeams.length}</span> teams
            </span>
            {rooms.length > 0 && (
              <span className="tabular-nums">
                {rooms.filter((r) => !r.is_closed).length} / {rooms.length} rooms open
              </span>
            )}
          </div>

          <div className="mt-3 space-y-3">
            {displayedTeams.map((team) => {
              const room = team.assigned_room ? roomsById.get(team.assigned_room) : null
              const isBusy = pendingTeamId === team.id
              const regSize = Number(team.team_size || 0)

              return (
                <article
                  key={team.id}
                  className={
                    team.checked_in
                      ? 'rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] p-5 transition hover:border-[#1C1917]/30'
                      : 'rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5 transition hover:border-[#1C1917]/30'
                  }
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1C1917]">
                          {team.team_id || 'NO-ID'}
                        </span>
                        <h2 className="truncate text-base font-semibold tracking-tight text-[#1C1917]">
                          {team.team_name}
                        </h2>
                        <StatusBadge
                          label={team.checked_in ? 'Checked In' : 'Pending'}
                          variant={team.checked_in ? 'emerald' : 'neutral'}
                        />
                        {regSize > 0 && (
                          <span className="text-xs text-[#6B6258]">Size {regSize}</span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B6258]">
                        <span>
                          Leader: <span className="text-[#1C1917]">{team.leader_name || '—'}</span>
                        </span>
                        {team.leader_email && (
                          <span className="truncate">{team.leader_email}</span>
                        )}
                      </div>
                    </div>

                    {team.checked_in ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-2 rounded-lg border border-[#2D5A43]/25 bg-[#E9F0EC] px-3 py-1.5 text-xs font-medium text-[#2D5A43]">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {room ? room.name : 'Unassigned'} ·{' '}
                            <span className="font-mono font-semibold">{team.seat_label || 'TBD'}</span>
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={qrBusyId === team.id}
                          onClick={() => handleViewQr(team)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
                        >
                          {qrBusyId === team.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <QrCode className="h-3.5 w-3.5" />
                          )}
                          <span>View QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalTeamId(team.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                          <span>Undo / Move</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs font-medium text-[#6B6258]">
                          Check in as size:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {SIZE_OPTIONS.map((size) => {
                            const isSuggested = regSize === size
                            return (
                              <button
                                key={size}
                                type="button"
                                disabled={Boolean(pendingTeamId)}
                                onClick={() => handleCheckIn(team, size)}
                                className={
                                  isSuggested
                                    ? 'inline-flex h-9 min-w-[2.75rem] items-center justify-center rounded-lg border border-[#1C1917] bg-[#1C1917] px-3 text-sm font-semibold tabular-nums text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:opacity-50'
                                    : 'inline-flex h-9 min-w-[2.75rem] items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 text-sm font-medium tabular-nums text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:cursor-not-allowed disabled:opacity-50'
                                }
                              >
                                {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : size}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {team.checked_in && (
                    <div className="mt-4 flex flex-col gap-2 border-t border-[#DDD4C4] pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        {MEAL_STATUSES.map(({ field, label }) => {
                          const claimed = Boolean(team[field])
                          return (
                            <span
                              key={field}
                              aria-label={`${label}: ${claimed ? 'Claimed' : 'Pending'}`}
                              className={
                                claimed
                                  ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-[#2D5A43]/30 bg-[#E9F0EC] px-3 text-xs font-medium text-[#2D5A43]'
                                  : 'inline-flex h-9 items-center gap-1.5 rounded-md border border-[#DDD4C4] bg-[#EFE9DD] px-3 text-xs font-medium text-[#6B6258]'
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

                      <button
                        type="button"
                        disabled={Boolean(pendingPerks[`${team.id}:swag_id`])}
                        onClick={() => handleTogglePerk(team, 'swag_id')}
                        aria-pressed={Boolean(team.swag_id)}
                        className={
                          team.swag_id
                            ? 'flex h-9 items-center justify-center gap-2 rounded-lg border border-[#1C1917] bg-[#1C1917] px-3.5 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:opacity-60'
                            : 'flex h-9 items-center justify-center gap-2 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-60'
                        }
                      >
                        <IdCard className="h-3.5 w-3.5 shrink-0" />
                        <span>ID/Kit</span>
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {filteredTeams.length > displayedTeams.length && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="rounded-lg border border-[#1C1917] bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
              >
                Show {Math.min(PAGE_SIZE, filteredTeams.length - displayedTeams.length)} more
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filteredTeams.length)}
                className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-4 py-2 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]"
              >
                Show all ({filteredTeams.length})
              </button>
            </div>
          )}
        </>
      )}

      <TeamActionModal
        team={modalTeam}
        rooms={rooms}
        busy={modalBusy}
        onClose={() => setModalTeamId(null)}
        onMove={handleMoveTeam}
        onUndo={handleUndoCheckIn}
      />

      <CheckInConfirmModal
        confirmation={checkInConfirmation}
        onDone={() => setCheckInConfirmation(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </section>
  )
}
