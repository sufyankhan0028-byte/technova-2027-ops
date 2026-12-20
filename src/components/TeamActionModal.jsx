import { useEffect, useState } from 'react'
import { X, ArrowRightLeft, Undo2, AlertTriangle } from 'lucide-react'

const SIZE_OPTIONS = [2, 3, 4]

function getCap(room, size) {
  return Number(room?.[`cap_size_${size}`] || 0)
}

function getUsed(room, size) {
  return Number(room?.[`used_size_${size}`] || 0)
}

export default function TeamActionModal({
  team,
  rooms,
  busy,
  onClose,
  onMove,
  onUndo,
}) {
  const currentSize = SIZE_OPTIONS.includes(Number(team?.team_size)) ? Number(team.team_size) : 2
  const [targetRoomId, setTargetRoomId] = useState(team?.assigned_room || '')
  const [targetSize, setTargetSize] = useState(currentSize)
  const [confirmUndo, setConfirmUndo] = useState(false)

  useEffect(() => {
    if (!team) {
      return
    }
    const nextSize = SIZE_OPTIONS.includes(Number(team.team_size)) ? Number(team.team_size) : 2
    setTargetSize(nextSize)
    setTargetRoomId(team.assigned_room || rooms[0]?.id || '')
    setConfirmUndo(false)
  }, [team, rooms])

  useEffect(() => {
    if (!team) {
      return undefined
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [team, busy, onClose])

  if (!team) {
    return null
  }

  const currentRoom = rooms.find((room) => room.id === team.assigned_room)
  const selectedRoom = rooms.find((room) => room.id === targetRoomId)
  const isUnchanged = targetRoomId === team.assigned_room && targetSize === currentSize
  const selectedAvailable = selectedRoom
    ? Math.max(0, getCap(selectedRoom, targetSize) - getUsed(selectedRoom, targetSize))
    : 0
  const canMove = Boolean(selectedRoom) && !isUnchanged && !busy

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/40 p-0 sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) {
          onClose()
        }
      }}
    >
      <div
        className="w-full max-w-md rounded-t-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:rounded-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#DDD4C4] pb-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#6B6258]">
              <span className="font-mono">{team.team_id || 'Team'}</span> · Undo / Move
            </div>
            <h2
              id="team-modal-title"
              className="mt-1 truncate text-lg font-semibold tracking-tight text-[#1C1917]"
            >
              {team.team_name}
            </h2>
            <p className="mt-1 text-xs text-[#2D5A43]">
              {currentRoom ? currentRoom.name : 'Unassigned'} ·{' '}
              <span className="font-mono font-medium">{team.seat_label || 'No seat'}</span> · Size{' '}
              {currentSize}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <div className="mb-2 text-xs font-medium text-[#6B6258]">Team size</div>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((size) => (
                <button
                  key={size}
                  type="button"
                  disabled={busy}
                  onClick={() => setTargetSize(size)}
                  className={
                    targetSize === size
                      ? 'rounded-lg border border-[#1C1917] bg-[#1C1917] py-2 text-sm font-medium text-[#FAF7F2] transition'
                      : 'rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] py-2 text-sm font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]'
                  }
                >
                  Size {size}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="target-room-select"
              className="mb-2 block text-xs font-medium text-[#6B6258]"
            >
              Reassign room
            </label>
            <select
              id="target-room-select"
              disabled={busy}
              value={targetRoomId}
              onChange={(event) => setTargetRoomId(event.target.value)}
              className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 text-sm text-[#1C1917] outline-none transition focus:border-[#1C1917] disabled:opacity-50"
            >
              {rooms.length === 0 && <option value="">No rooms available</option>}
              {rooms.map((room) => {
                const cap = getCap(room, targetSize)
                const used = getUsed(room, targetSize)
                const left = Math.max(0, cap - used)
                const status = room.is_closed ? 'CLOSED' : left === 0 ? 'FULL' : `${left} left`
                const floorText = room.floor !== undefined && room.floor !== '' ? ` · F${room.floor}` : ''
                return (
                  <option key={room.id} value={room.id}>
                    {room.name}{floorText} — {used}/{cap} ({status})
                  </option>
                )
              })}
            </select>
            {selectedRoom && !isUnchanged && (selectedRoom.is_closed || selectedAvailable === 0) && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[#8C3A32]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {selectedRoom.is_closed
                    ? 'Selected room is currently closed. Manual override will still increment its count.'
                    : `No remaining Size ${targetSize} capacity. Manual override will exceed cap.`}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canMove}
            onClick={() => onMove(team, targetRoomId, targetSize)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-4 py-2.5 text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>{busy ? 'Updating...' : 'Move Team'}</span>
          </button>

          <div className="border-t border-[#DDD4C4] pt-4">
            {!confirmUndo ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmUndo(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#8C3A32]/35 bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#8C3A32] transition hover:bg-[#F4E8E6] disabled:opacity-50"
              >
                <Undo2 className="h-4 w-4" />
                <span>Undo Check-In</span>
              </button>
            ) : (
              <div className="space-y-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-3.5">
                <p className="text-xs leading-relaxed text-[#5C241E]">
                  Remove check-in for <span className="font-semibold text-[#1C1917]">{team.team_name}</span> and free their seat in{' '}
                  <span className="font-semibold text-[#1C1917]">{currentRoom ? currentRoom.name : 'the room'}</span>?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmUndo(false)}
                    className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUndo(team)}
                    className="rounded-lg bg-[#8C3A32] py-2 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#732E27] disabled:opacity-50"
                  >
                    {busy ? 'Reverting...' : 'Confirm Undo'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
