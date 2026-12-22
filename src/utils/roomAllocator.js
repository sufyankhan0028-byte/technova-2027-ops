const ALLOCATION_TIERS = {
  2: [
    { slotType: 2, slotsUsed: 1, wastedSeats: 0, isFallback: false },
    { slotType: 3, slotsUsed: 1, wastedSeats: 1, isFallback: true },
    { slotType: 4, slotsUsed: 1, wastedSeats: 2, isFallback: true },
  ],
  3: [
    { slotType: 3, slotsUsed: 1, wastedSeats: 0, isFallback: false },
    { slotType: 4, slotsUsed: 1, wastedSeats: 1, isFallback: true },
    { slotType: 2, slotsUsed: 2, wastedSeats: 1, isFallback: true },
  ],
  4: [
    { slotType: 4, slotsUsed: 1, wastedSeats: 0, isFallback: false },
    { slotType: 2, slotsUsed: 2, wastedSeats: 0, isFallback: true },
    { slotType: 3, slotsUsed: 2, wastedSeats: 2, isFallback: true },
  ],
}

function isRoomOpen(room) {
  if (!room) {
    return false
  }
  if (room.is_closed === true || String(room.is_closed).trim().toLowerCase() === 'true') {
    return false
  }
  if (room.is_open === false || String(room.is_open).trim().toLowerCase() === 'false') {
    return false
  }
  const status = String(room.status || '').trim().toLowerCase()
  if (status === 'closed' || status === 'full' || status === 'inactive') {
    return false
  }
  return true
}

function getFreeSlots(room, slotType) {
  const cap = Number(room?.[`cap_size_${slotType}`] || 0)
  const used = Number(room?.[`used_size_${slotType}`] || 0)
  return cap - used
}

function parseFloorNumber(floor) {
  const match = String(floor ?? '').match(/\d+/)
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER
}

function buildReason({ room, slotType, slotsUsed, wastedSeats, isFallback }) {
  const slotWord = slotsUsed === 1 ? 'slot' : 'slots'
  const seatWord = wastedSeats === 1 ? 'seat' : 'seats'
  const roomName = room?.name || 'Room'
  if (!isFallback) {
    return `Exact match: ${slotsUsed} × Size ${slotType} ${slotWord} in ${roomName} (${wastedSeats} ${seatWord} wasted)`
  }
  const verb = slotsUsed > 1 ? 'Combine' : 'Use'
  return `Auto-Suggestion: ${verb} ${slotsUsed} × Size ${slotType} ${slotWord} in ${roomName} (${wastedSeats} ${seatWord} wasted)`
}

export function findAllAllocations(rooms, teamSize) {
  const size = Number(teamSize)
  const tiers = ALLOCATION_TIERS[size]
  if (!tiers || !Array.isArray(rooms) || rooms.length === 0) {
    return []
  }

  const openRooms = rooms.filter(isRoomOpen)
  if (openRooms.length === 0) {
    return []
  }

  const allOptions = []

  for (const tier of tiers) {
    const tierCandidates = []
    for (const room of openRooms) {
      const free = getFreeSlots(room, tier.slotType)
      if (free >= tier.slotsUsed) {
        tierCandidates.push({ room, free })
      }
    }

    tierCandidates.sort((a, b) => {
      if (b.free !== a.free) {
        return b.free - a.free
      }
      const floorDiff = parseFloorNumber(a.room.floor) - parseFloorNumber(b.room.floor)
      if (floorDiff !== 0) {
        return floorDiff
      }
      return String(a.room.name || '').localeCompare(String(b.room.name || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
    })

    for (const candidate of tierCandidates) {
      const allocation = {
        room: candidate.room,
        slotType: tier.slotType,
        slotsUsed: tier.slotsUsed,
        wastedSeats: tier.wastedSeats,
        isFallback: tier.isFallback,
        freeSlots: candidate.free,
      }
      allOptions.push({
        ...allocation,
        reason: buildReason(allocation),
      })
    }
  }

  return allOptions
}

export function findBestAllocation(rooms, teamSize) {
  const options = findAllAllocations(rooms, teamSize)
  return options[0] || null
}

export default findBestAllocation
