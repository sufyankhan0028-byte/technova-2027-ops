import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  RefreshCw,
  AlertTriangle,
  Lock,
  Unlock,
  IdCard,
  Loader2,
  X,
  AlertCircle,
  Users,
  Check,
  CheckCircle2,
  Clock,
  QrCode,
  Building2,
  ChevronRight,
  ArrowLeft,
  SlidersHorizontal,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from '../components/StatusBadge'
import Toast from '../components/Toast'
import TicketModal from '../components/TicketModal'
import CheckInConfirmModal from '../components/CheckInConfirmModal'
import EditCapacityModal from '../components/EditCapacityModal'

const FLOOR_KEY = 'technova_selected_floor'
const ADMIN_SESSION_KEY = 'technova_admin_unlocked'
const EXPECTED_PIN = String(import.meta.env.VITE_ADMIN_PIN || '2027')
const ALL_FLOORS_VALUE = '__ALL__'
const REQUIRE_EXACT_FLOOR_PIN = false

const FLOOR_PINS = {
  '1st Floor': '1111',
  '2nd Floor': '2222',
  '3rd Floor': '3333',
  '4th Floor': '4444',
  '1': '1111',
  '2': '2222',
  '3': '3333',
  '4': '4444',
}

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

function isAdminUnlocked() {
  try {
    return localStorage.getItem(ADMIN_SESSION_KEY) === 'true'
  } catch {
    return false
  }
}

function readSavedFloor() {
  try {
    const val = localStorage.getItem(FLOOR_KEY)
    if (!val) {
      return ''
    }
    if (val === ALL_FLOORS_VALUE && !isAdminUnlocked()) {
      return ''
    }
    return val
  } catch {
    return ''
  }
}

function normalizeFloorLabel(floor) {
  const cleaned = String(floor ?? '').trim()
  if (!cleaned) {
    return 'Main Floor'
  }
  if (/^\d+$/.test(cleaned)) {
    const num = Number(cleaned)
    const mod100 = num % 100
    if (mod100 >= 11 && mod100 <= 13) {
      return `${num}th Floor`
    }
    const mod10 = num % 10
    const suffix = mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th'
    return `${num}${suffix} Floor`
  }
  return cleaned
}

function sortRooms(list) {
  return [...list].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      numeric: true,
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
    if (seatA && !seatB) {
      return -1
    }
    if (!seatA && seatB) {
      return 1
    }
    return String(a.team_name || '').localeCompare(String(b.team_name || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  })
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
    return sortFn ? sortFn([...prev, record]) : [...prev, record]
  }
  const next = [...prev]
  next[index] = record
  return sortFn ? sortFn(next) : next
}

function getRoomTotals(room) {
  const cap2 = Number(room.cap_size_2 || 0)
  const cap3 = Number(room.cap_size_3 || 0)
  const cap4 = Number(room.cap_size_4 || 0)
  const used2 = Number(room.used_size_2 || 0)
  const used3 = Number(room.used_size_3 || 0)
  const used4 = Number(room.used_size_4 || 0)
  const totalCap = cap2 + cap3 + cap4
  const totalUsed = used2 + used3 + used4
  const pct = totalCap > 0 ? Math.round((totalUsed / totalCap) * 100) : 0
  const isFull = totalCap > 0 && totalUsed >= totalCap
  return {
    cap2,
    cap3,
    cap4,
    used2,
    used3,
    used4,
    totalCap,
    totalUsed,
    pct,
    isFull,
    isCritical: pct >= 90,
  }
}

export default function RoomsPage() {
  const [rooms, setRooms] = useState([])
  const [teams, setTeams] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [selectedFloor, setSelectedFloor] = useState(readSavedFloor)
  const [pendingFloor, setPendingFloor] = useState(null)
  const [floorPinInput, setFloorPinInput] = useState('')
  const [floorPinError, setFloorPinError] = useState('')
  const [adminUnlocked, setAdminUnlocked] = useState(isAdminUnlocked)
  const [showAdminPin, setShowAdminPin] = useState(false)
  const [adminPinInput, setAdminPinInput] = useState('')
  const [adminPinError, setAdminPinError] = useState('')
  const [selectedRoomId, setSelectedRoomId] = useState(null)
  const [togglingRoomId, setTogglingRoomId] = useState(null)
  const [ticketRoomId, setTicketRoomId] = useState(null)
  const [ticketBusy, setTicketBusy] = useState(false)
  const [editCapRoomId, setEditCapRoomId] = useState(null)
  const [editCapBusy, setEditCapBusy] = useState(false)
  const [pendingPerks, setPendingPerks] = useState({})
  const [qrBusyId, setQrBusyId] = useState(null)
  const [qrConfirmation, setQrConfirmation] = useState(null)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)
  const rosterRef = useRef(null)

  const showToast = useCallback((nextToast) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast(nextToast)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 5000)
  }, [])

  const fetchTeamsOnly = useCallback(async () => {
    try {
      const teamRecords = await pb.collection('teams').getFullList({
        batch: 500,
        requestKey: null,
      })
      setTeams(teamRecords)
    } catch {
      undefined
    }
  }, [])

  const fetchAllData = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setLoadError('')
    try {
      const [roomRecords, teamRecords] = await Promise.all([
        pb.collection('rooms').getFullList({ batch: 200, sort: 'name', requestKey: null }),
        pb.collection('teams').getFullList({ batch: 500, requestKey: null }),
      ])
      setRooms(sortRooms(roomRecords))
      setTeams(teamRecords)
    } catch (error) {
      setLoadError(error?.message || 'Unable to load rooms and teams from PocketBase.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData(false)

    let active = true
    let unsubRooms = null
    let unsubTeams = null

    pb.collection('rooms')
      .subscribe(
        '*',
        (event) => {
          if (active) {
            setRooms((prev) => applyRealtimeEvent(prev, event, sortRooms))
          }
        },
        { requestKey: null }
      )
      .then((fn) => {
        if (!active && typeof fn === 'function') {
          fn().catch(() => {})
        } else {
          unsubRooms = fn
        }
      })
      .catch(() => {})

    pb.collection('teams')
      .subscribe(
        '*',
        (event) => {
          if (active) {
            setTeams((prev) => applyRealtimeEvent(prev, event, null))
          }
        },
        { requestKey: null }
      )
      .then((fn) => {
        if (!active && typeof fn === 'function') {
          fn().catch(() => {})
        } else {
          unsubTeams = fn
        }
      })
      .catch(() => {})

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        fetchTeamsOnly()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', handleVisibility)
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
      if (typeof unsubRooms === 'function') {
        unsubRooms().catch(() => {})
      }
      if (typeof unsubTeams === 'function') {
        unsubTeams().catch(() => {})
      }
    }
  }, [fetchAllData, fetchTeamsOnly])

  const floorOptions = useMemo(() => {
    const map = new Map()
    for (const room of rooms) {
      const label = normalizeFloorLabel(room.floor)
      const totals = getRoomTotals(room)
      const existing = map.get(label) || { label, roomCount: 0, used: 0, cap: 0 }
      existing.roomCount += 1
      existing.used += totals.totalUsed
      existing.cap += totals.totalCap
      map.set(label, existing)
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' })
    )
  }, [rooms])

  useEffect(() => {
    if (loading || !selectedFloor || selectedFloor === ALL_FLOORS_VALUE) {
      return
    }
    if (floorOptions.length > 0 && !floorOptions.some((opt) => opt.label === selectedFloor)) {
      setSelectedFloor('')
      setSelectedRoomId(null)
      try {
        localStorage.removeItem(FLOOR_KEY)
      } catch {
        undefined
      }
    }
  }, [loading, selectedFloor, floorOptions])

  const effectiveFloor =
    selectedFloor === ALL_FLOORS_VALUE && !adminUnlocked ? '' : selectedFloor

  const visibleRooms = useMemo(() => {
    if (!effectiveFloor) {
      return []
    }
    if (effectiveFloor === ALL_FLOORS_VALUE) {
      return rooms
    }
    return rooms.filter((room) => normalizeFloorLabel(room.floor) === effectiveFloor)
  }, [rooms, effectiveFloor])

  const visibleRoomIds = useMemo(
    () => new Set(visibleRooms.map((room) => room.id)),
    [visibleRooms]
  )

  const teamsByRoom = useMemo(() => {
    const map = new Map()
    for (const team of teams) {
      if (!team.assigned_room || !visibleRoomIds.has(team.assigned_room)) {
        continue
      }
      const list = map.get(team.assigned_room) || []
      list.push(team)
      map.set(team.assigned_room, list)
    }
    for (const [roomId, list] of map.entries()) {
      map.set(roomId, sortTeamsBySeat(list))
    }
    return map
  }, [teams, visibleRoomIds])

  const summary = useMemo(() => {
    let openCount = 0
    let closedCount = 0
    let fullCount = 0
    let totalUsed = 0
    let totalCap = 0

    for (const room of visibleRooms) {
      const totals = getRoomTotals(room)
      totalUsed += totals.totalUsed
      totalCap += totals.totalCap
      if (room.is_closed) {
        closedCount += 1
      } else if (totals.isFull) {
        fullCount += 1
      } else {
        openCount += 1
      }
    }

    const overallPct = totalCap > 0 ? Math.round((totalUsed / totalCap) * 100) : 0
    return {
      total: visibleRooms.length,
      openCount,
      closedCount,
      fullCount,
      totalUsed,
      totalCap,
      overallPct,
    }
  }, [visibleRooms])

  const selectedRoom = useMemo(
    () => (selectedRoomId ? visibleRooms.find((room) => room.id === selectedRoomId) || null : null),
    [selectedRoomId, visibleRooms]
  )

  const selectedRoster = useMemo(
    () => (selectedRoom ? teamsByRoom.get(selectedRoom.id) || [] : []),
    [selectedRoom, teamsByRoom]
  )

  const ticketRoom = useMemo(
    () => (ticketRoomId ? visibleRooms.find((room) => room.id === ticketRoomId) || null : null),
    [ticketRoomId, visibleRooms]
  )

  const editCapRoom = useMemo(
    () => (editCapRoomId ? visibleRooms.find((room) => room.id === editCapRoomId) || null : null),
    [editCapRoomId, visibleRooms]
  )

  const ticketRoomSeats = useMemo(() => {
    if (!ticketRoom) {
      return []
    }
    const list = teamsByRoom.get(ticketRoom.id) || []
    return list.map((team) => team.seat_label).filter(Boolean)
  }, [ticketRoom, teamsByRoom])

  const handleSelectFloor = (floorValue) => {
    setSelectedFloor(floorValue)
    setPendingFloor(null)
    setFloorPinInput('')
    setFloorPinError('')
    setSelectedRoomId(null)
    setTicketRoomId(null)
    setShowAdminPin(false)
    setAdminPinInput('')
    setAdminPinError('')
    try {
      localStorage.setItem(FLOOR_KEY, floorValue)
    } catch {
      undefined
    }
  }

  const handleChoosePendingFloor = (floorOption) => {
    setPendingFloor(floorOption)
    setFloorPinInput('')
    setFloorPinError('')
    setShowAdminPin(false)
    setAdminPinInput('')
    setAdminPinError('')
  }

  const handleBackToFloors = () => {
    setPendingFloor(null)
    setFloorPinInput('')
    setFloorPinError('')
  }

  const handleUnlockFloor = (event) => {
    event.preventDefault()
    if (!pendingFloor) {
      return
    }
    const cleanPin = floorPinInput.trim()
    if (!/^\d{4}$/.test(cleanPin)) {
      setFloorPinError('Please enter a valid 4-digit PIN.')
      return
    }
    if (REQUIRE_EXACT_FLOOR_PIN) {
      const expectedFloorPin = String(FLOOR_PINS[pendingFloor.label] || '').trim()
      if (!expectedFloorPin || cleanPin !== expectedFloorPin) {
        setFloorPinError('Incorrect PIN for this floor.')
        return
      }
    }
    handleSelectFloor(pendingFloor.label)
  }

  const handleChangeFloor = () => {
    setSelectedFloor('')
    setPendingFloor(null)
    setFloorPinInput('')
    setFloorPinError('')
    setSelectedRoomId(null)
    setTicketRoomId(null)
    setShowAdminPin(false)
    setAdminPinInput('')
    setAdminPinError('')
    try {
      localStorage.removeItem(FLOOR_KEY)
    } catch {
      undefined
    }
  }

  const handleUnlockAllFloors = (event) => {
    event.preventDefault()
    if (adminPinInput.trim() !== EXPECTED_PIN) {
      setAdminPinError('Incorrect admin PIN.')
      return
    }
    setAdminPinError('')
    setAdminPinInput('')
    setAdminUnlocked(true)
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, 'true')
    } catch {
      undefined
    }
    handleSelectFloor(ALL_FLOORS_VALUE)
  }

  const handleSelectRoom = (roomId) => {
    setSelectedRoomId((prev) => {
      const next = prev === roomId ? null : roomId
      if (next) {
        fetchTeamsOnly()
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
      return next
    })
  }

  const handleToggleClosed = async (event, room) => {
    event.stopPropagation()
    if (togglingRoomId) {
      return
    }
    const nextClosed = !room.is_closed
    setTogglingRoomId(room.id)
    setRooms((prev) =>
      prev.map((item) => (item.id === room.id ? { ...item, is_closed: nextClosed } : item))
    )

    try {
      const updated = await pb.collection('rooms').update(room.id, {
        is_closed: nextClosed,
      })
      setRooms((prev) => applyRealtimeEvent(prev, { action: 'update', record: updated }, sortRooms))
      showToast({
        variant: 'success',
        title: nextClosed ? 'Room Closed' : 'Room Reopened',
        message: `${updated.name} is now ${nextClosed ? 'Closed' : 'Open'}`,
      })
    } catch (error) {
      setRooms((prev) =>
        prev.map((item) => (item.id === room.id ? { ...item, is_closed: !nextClosed } : item))
      )
      showToast({
        variant: 'error',
        title: 'Update Failed',
        message: error?.message || `Could not update ${room.name}.`,
      })
    } finally {
      setTogglingRoomId(null)
    }
  }

  const handleOpenTicket = (event, roomId) => {
    event.stopPropagation()
    setTicketRoomId(roomId)
  }

  const handleOpenEditCap = (event, roomId) => {
    event.stopPropagation()
    setEditCapRoomId(roomId)
  }

  const handleSaveCapacity = async (room, nextCaps) => {
    setEditCapBusy(true)
    try {
      const updated = await pb.collection('rooms').update(
        room.id,
        {
          cap_size_2: nextCaps.cap_size_2,
          cap_size_3: nextCaps.cap_size_3,
          cap_size_4: nextCaps.cap_size_4,
        },
        { requestKey: null }
      )
      setRooms((prev) => applyRealtimeEvent(prev, { action: 'update', record: updated }, sortRooms))
      setEditCapRoomId(null)
      showToast({
        variant: 'success',
        title: 'Capacity Updated',
        message: `${updated.name}: Size 2 (${updated.cap_size_2}), Size 3 (${updated.cap_size_3}), Size 4 (${updated.cap_size_4})`,
      })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Update Failed',
        message: error?.data?.message || error?.message || `Could not update capacity for ${room.name}.`,
      })
    } finally {
      setEditCapBusy(false)
    }
  }

  const handleViewQr = async (team) => {
    if (qrBusyId || !selectedRoom) {
      return
    }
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
        setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: updated }, null))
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

    setQrConfirmation({
      teamId: team.team_id || '',
      teamName: team.team_name || '',
      leaderName: team.leader_name || '',
      leaderEmail: team.leader_email || '',
      leaderPhone: team.leader_phone || '',
      roomName: selectedRoom.name || 'Unassigned',
      floor: selectedRoom.floor ?? '',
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
      setTeams((prev) => applyRealtimeEvent(prev, { action: 'update', record: updated }, null))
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

  const handleSubmitTicket = async (payload) => {
    setTicketBusy(true)
    try {
      await pb.collection('tickets').create(payload)
      setTicketRoomId(null)
      showToast({
        variant: 'success',
        title: 'Ticket Submitted',
        message: `${payload.category} issue logged for ${payload.room_name}`,
        detail: payload.seat_label ? `Seat ${payload.seat_label}` : 'Status: Open',
      })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Ticket Failed',
        message: error?.message || 'Could not submit issue ticket.',
      })
    } finally {
      setTicketBusy(false)
    }
  }

  if (!effectiveFloor) {
    return (
      <section className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
        <div className="rounded-xl border border-[#DDD4C4] bg-[#FAF7F2] p-7 sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] text-[#1C1917]">
              <Building2 className="h-4 w-4" />
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6258]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2D5A43]" />
              Live
            </span>
          </div>

          {pendingFloor ? (
            <div className="mt-2">
              <button
                type="button"
                onClick={handleBackToFloors}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#6B6258] transition hover:text-[#1C1917]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Choose a different floor</span>
              </button>

              <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
                {pendingFloor.label}
              </h1>
              <p className="mt-1 text-sm text-[#6B6258]">
                {pendingFloor.roomCount}{' '}
                {pendingFloor.roomCount === 1 ? 'room' : 'rooms'} · {pendingFloor.used}/
                {pendingFloor.cap} seats
              </p>

              <form onSubmit={handleUnlockFloor} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="floor-pin-input"
                    className="mb-1.5 block text-xs font-medium text-[#6B6258]"
                  >
                    4-digit floor PIN
                  </label>
                  <input
                    id="floor-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={floorPinInput}
                    onChange={(event) => {
                      setFloorPinInput(event.target.value.replace(/\D/g, '').slice(0, 4))
                      setFloorPinError('')
                    }}
                    placeholder="••••"
                    className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 font-mono text-lg tracking-[0.45em] text-[#1C1917] placeholder-[#6B6258]/60 outline-none transition focus:border-[#1C1917]"
                  />
                  {!REQUIRE_EXACT_FLOOR_PIN && (
                    <p className="mt-1.5 text-[11px] text-[#6B6258]">
                      Demo mode: enter any 4-digit numeric PIN.
                    </p>
                  )}
                </div>

                {floorPinError && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5 text-xs text-[#8C3A32]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{floorPinError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="flex h-11 w-full items-center justify-center rounded-lg bg-[#1C1917] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
                >
                  Unlock Floor View
                </button>
              </form>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
                Select Your Floor
              </h1>
              <p className="mt-1.5 text-sm text-[#6B6258]">
                Choose your assigned floor to monitor only its classrooms, capacity, and team rosters.
              </p>

              {loadError && (
                <div className="mt-5 flex items-start gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-3 text-xs text-[#8C3A32]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="flex-1">{loadError}</div>
                  <button
                    type="button"
                    onClick={() => fetchAllData(false)}
                    className="font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              {loading ? (
                <div className="mt-6 flex items-center justify-center gap-2 py-8 text-sm text-[#6B6258]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#1C1917]" />
                  <span>Loading floors...</span>
                </div>
              ) : floorOptions.length === 0 ? (
                <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] p-6 text-center text-xs text-[#6B6258]">
                  No rooms found in PocketBase yet.
                </div>
              ) : (
                <div className="mt-6 space-y-2">
                  {floorOptions.map((floor) => (
                    <button
                      key={floor.label}
                      type="button"
                      onClick={() => handleChoosePendingFloor(floor)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-4 py-3.5 text-left transition hover:border-[#1C1917] hover:bg-[#EFE9DD]/60"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#1C1917]">{floor.label}</div>
                        <div className="mt-0.5 text-xs tabular-nums text-[#6B6258]">
                          {floor.roomCount} {floor.roomCount === 1 ? 'room' : 'rooms'} · {floor.used}/{floor.cap} seats
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#6B6258]" />
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-5 border-t border-[#DDD4C4] pt-4">
                {adminUnlocked ? (
                  <button
                    type="button"
                    onClick={() => handleSelectFloor(ALL_FLOORS_VALUE)}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1C1917] text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>View All Floors (Admin)</span>
                  </button>
                ) : !showAdminPin ? (
                  <button
                    type="button"
                    onClick={() => setShowAdminPin(true)}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>All Floors (Admin PIN)</span>
                  </button>
                ) : (
                  <form onSubmit={handleUnlockAllFloors} className="space-y-2.5">
                    <label
                      htmlFor="rooms-admin-pin"
                      className="block text-xs font-medium text-[#6B6258]"
                    >
                      Enter Admin PIN to view all floors
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="rooms-admin-pin"
                        type="password"
                        inputMode="numeric"
                        autoFocus
                        value={adminPinInput}
                        onChange={(event) => setAdminPinInput(event.target.value)}
                        placeholder="••••"
                        className="min-w-0 flex-1 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2 font-mono text-sm tracking-[0.3em] text-[#1C1917] placeholder-[#6B6258]/60 outline-none focus:border-[#1C1917]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90"
                      >
                        Unlock
                      </button>
                    </div>
                    {adminPinError && (
                      <p className="text-xs text-[#8C3A32]">{adminPinError}</p>
                    )}
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    )
  }

  const floorViewLabel =
    effectiveFloor === ALL_FLOORS_VALUE ? 'All Floors View' : `${effectiveFloor} View`

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-[#6B6258]">
            <span>{floorViewLabel}</span>
            <span>·</span>
            <button
              type="button"
              onClick={handleChangeFloor}
              className="text-[#1C1917] underline decoration-[#DDD4C4] underline-offset-4 transition hover:decoration-[#1C1917]"
            >
              Change Floor
            </button>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Classroom Capacity
          </h1>
          <p className="mt-1 text-sm text-[#6B6258]">
            Monitor occupancy, manage room status, and update meal/kit tracking for this floor.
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

      {!selectedRoom && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="col-span-2 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#6B6258]">Floor seats used</span>
            <span
              className={
                summary.overallPct >= 90
                  ? 'text-xs font-semibold tabular-nums text-[#8C3A32]'
                  : 'text-xs font-medium tabular-nums text-[#2D5A43]'
              }
            >
              {summary.overallPct}%
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#1C1917]">
              {summary.totalUsed}
            </span>
            <span className="text-sm tabular-nums text-[#6B6258]">/ {summary.totalCap} slots</span>
          </div>
          <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
            <div
              className={
                summary.overallPct >= 90
                  ? 'h-full rounded-full bg-[#8C3A32] transition-all duration-300'
                  : 'h-full rounded-full bg-[#2D5A43] transition-all duration-300'
              }
              style={{ width: `${Math.min(100, summary.overallPct)}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="text-xs font-medium text-[#6B6258]">Open rooms</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#2D5A43]">
            {summary.openCount}
          </div>
          <div className="mt-1 text-xs text-[#6B6258]">of {summary.total} on floor</div>
        </div>

        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5">
          <div className="text-xs font-medium text-[#6B6258]">Full / Closed</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#8C3A32]">
            {summary.fullCount + summary.closedCount}
          </div>
          <div className="mt-1 text-xs text-[#6B6258]">
            {summary.fullCount} full · {summary.closedCount} closed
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
          <span className="text-sm">Loading rooms...</span>
        </div>
      ) : visibleRooms.length === 0 ? (
        <div className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">No rooms on this floor.</p>
          <button
            type="button"
            onClick={handleChangeFloor}
            className="mt-3 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
          >
            Change Floor
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleRooms.map((room) => {
            const totals = getRoomTotals(room)
            const isSelected = selectedRoomId === room.id
            const isToggling = togglingRoomId === room.id
            const statusLabel = room.is_closed ? 'Closed' : totals.isFull ? 'Full' : 'Open'
            const statusVariant = room.is_closed || totals.isFull ? 'red' : 'emerald'
            const barRed = totals.isCritical || room.is_closed
            const sizeStats = [
              { label: 'Size 2', used: totals.used2, cap: totals.cap2 },
              { label: 'Size 3', used: totals.used3, cap: totals.cap3 },
              { label: 'Size 4', used: totals.used4, cap: totals.cap4 },
            ]

            return (
              <div
                key={room.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectRoom(room.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    handleSelectRoom(room.id)
                  }
                }}
                className={
                  isSelected
                    ? 'flex cursor-pointer flex-col rounded-lg border border-[#1C1917] bg-[#FFFFFF] p-5 text-left transition'
                    : 'flex cursor-pointer flex-col rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5 text-left transition hover:border-[#1C1917]/40 hover:bg-[#FFFFFF]'
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold tracking-tight text-[#1C1917]">
                      {room.name}
                    </h2>
                    <div className="mt-0.5 text-xs text-[#6B6258]">
                      {normalizeFloorLabel(room.floor)}
                    </div>
                  </div>
                  <StatusBadge label={statusLabel} variant={statusVariant} />
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between text-xs tabular-nums">
                    <span className="text-[#1C1917]">
                      {totals.totalUsed} / {totals.totalCap} seats
                    </span>
                    <span className={barRed ? 'font-semibold text-[#8C3A32]' : 'text-[#2D5A43]'}>
                      {totals.pct}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
                    <div
                      className={
                        barRed
                          ? 'h-full rounded-full bg-[#8C3A32] transition-all duration-300'
                          : 'h-full rounded-full bg-[#2D5A43] transition-all duration-300'
                      }
                      style={{ width: `${Math.min(100, totals.pct)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {sizeStats.map(({ label, used, cap }) => {
                    const pillFull = cap > 0 && used >= cap
                    return (
                      <span
                        key={label}
                        className={
                          pillFull
                            ? 'rounded border border-[#8C3A32]/25 bg-[#F4E8E6] px-2 py-1 text-[11px] font-medium tabular-nums text-[#8C3A32]'
                            : 'rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-1 text-[11px] font-medium tabular-nums text-[#1C1917]'
                        }
                      >
                        {label}: {used}/{cap}
                      </span>
                    )
                  })}
                </div>

                <div className="mt-4 space-y-2 border-t border-[#DDD4C4] pt-3.5">
                  <button
                    type="button"
                    onClick={(event) => handleOpenEditCap(event, room.id)}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-2.5 text-xs font-medium text-[#1C1917] transition hover:border-[#1C1917]/40 hover:bg-[#FFFFFF]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Edit Capacity</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isToggling}
                      onClick={(event) => handleToggleClosed(event, room)}
                      className={
                        room.is_closed
                          ? 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1C1917] bg-[#1C1917] px-2.5 py-2 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:opacity-50'
                          : 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-2.5 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50'
                      }
                    >
                      {room.is_closed ? (
                        <Unlock className="h-3.5 w-3.5" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      <span>{room.is_closed ? 'Reopen Room' : 'Close Room'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(event) => handleOpenTicket(event, room.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-2.5 py-2 text-xs font-medium text-[#8C3A32] transition hover:bg-[#F4E8E6]"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Report Issue</span>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
        </>
      )}

      {selectedRoom && (
        <div
          ref={rosterRef}
          className="mt-6 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DDD4C4] pb-4">
            <div>
              <button
                type="button"
                onClick={() => setSelectedRoomId(null)}
                className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to All Rooms</span>
              </button>
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#2D5A43]">
                <Users className="h-3.5 w-3.5" />
                <span>Room Roster</span>
              </div>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#1C1917]">
                {selectedRoom.name}{' '}
                <span className="text-sm font-normal text-[#6B6258]">
                  · {normalizeFloorLabel(selectedRoom.floor)}
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-[#6B6258]">
                {selectedRoster.length} assigned {selectedRoster.length === 1 ? 'team' : 'teams'} sorted by seat label
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRoomId(null)}
              aria-label="Close roster panel"
              className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selectedRoster.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6B6258]">
              No teams assigned to this room yet.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
              {selectedRoster.map((team) => (
                <div
                  key={team.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex min-w-[4.5rem] shrink-0 items-center justify-center rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-1 font-mono text-xs font-medium text-[#1C1917]">
                      {team.seat_label || 'TBD'}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[#1C1917]">
                          {team.team_name}
                        </span>
                        <span className="font-mono text-[11px] text-[#6B6258]">
                          {team.team_id || 'NO-ID'}
                        </span>
                        <span className="text-[11px] text-[#6B6258]">
                          · Size {team.team_size || '?'}
                        </span>
                      </div>
                      <div className="truncate text-xs text-[#6B6258]">
                        {team.leader_name || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {MEAL_STATUSES.map(({ field, label }) => {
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

                    <button
                      type="button"
                      disabled={Boolean(pendingPerks[`${team.id}:swag_id`])}
                      aria-pressed={Boolean(team.swag_id)}
                      aria-label={`ID/Kit: ${team.swag_id ? 'Done' : 'Pending'}`}
                      onClick={() => handleTogglePerk(team, 'swag_id')}
                      className={
                        team.swag_id
                          ? 'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-[#2D5A43] bg-[#2D5A43] px-3 py-1.5 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#234735] disabled:cursor-not-allowed disabled:opacity-60'
                          : 'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-1.5 text-xs font-medium text-[#6B6258] transition hover:border-[#1C1917]/30 hover:text-[#1C1917] disabled:cursor-not-allowed disabled:opacity-60'
                      }
                    >
                      {pendingPerks[`${team.id}:swag_id`] ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : team.swag_id ? (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <IdCard className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>ID/Kit</span>
                    </button>

                    <button
                      type="button"
                      disabled={qrBusyId === team.id}
                      onClick={() => handleViewQr(team)}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
                    >
                      {qrBusyId === team.id ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <QrCode className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>View QR</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <TicketModal
        room={ticketRoom}
        seats={ticketRoomSeats}
        busy={ticketBusy}
        onClose={() => setTicketRoomId(null)}
        onSubmit={handleSubmitTicket}
      />

      <EditCapacityModal
        room={editCapRoom}
        busy={editCapBusy}
        onClose={() => setEditCapRoomId(null)}
        onSave={handleSaveCapacity}
      />

      <CheckInConfirmModal
        confirmation={qrConfirmation}
        onDone={() => setQrConfirmation(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </section>
  )
}
