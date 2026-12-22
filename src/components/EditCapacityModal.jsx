import { useEffect, useState } from 'react'
import { X, Minus, Plus, SlidersHorizontal, AlertCircle, Loader2, ArrowRightLeft } from 'lucide-react'

const SIZE_ROWS = [
  { size: 2, label: 'Size 2', capKey: 'cap_size_2', usedKey: 'used_size_2' },
  { size: 3, label: 'Size 3', capKey: 'cap_size_3', usedKey: 'used_size_3' },
  { size: 4, label: 'Size 4', capKey: 'cap_size_4', usedKey: 'used_size_4' },
]

export default function EditCapacityModal({ room, busy, onClose, onSave }) {
  const [caps, setCaps] = useState({ cap_size_2: 0, cap_size_3: 0, cap_size_4: 0 })
  const [warning, setWarning] = useState('')

  useEffect(() => {
    if (!room) {
      return
    }
    setCaps({
      cap_size_2: Number(room.cap_size_2 || 0),
      cap_size_3: Number(room.cap_size_3 || 0),
      cap_size_4: Number(room.cap_size_4 || 0),
    })
    setWarning('')
  }, [room])

  useEffect(() => {
    if (!room) {
      return undefined
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [room, busy, onClose])

  if (!room) {
    return null
  }

  const used = {
    cap_size_2: Number(room.used_size_2 || 0),
    cap_size_3: Number(room.used_size_3 || 0),
    cap_size_4: Number(room.used_size_4 || 0),
  }

  const setCapValue = (capKey, size, rawNext) => {
    const minVal = used[capKey]
    const parsed = Math.floor(Number(rawNext))
    const safeNext = Number.isFinite(parsed) ? parsed : 0
    if (safeNext < minVal) {
      setWarning(`Cannot set Size ${size} below ${minVal} (already seated).`)
      setCaps((prev) => ({ ...prev, [capKey]: minVal }))
      return
    }
    setWarning('')
    setCaps((prev) => ({ ...prev, [capKey]: safeNext }))
  }

  const handleConvert4To2 = () => {
    if (caps.cap_size_4 - 1 < used.cap_size_4) {
      setWarning(
        `Cannot convert Size 4 slot: ${used.cap_size_4} of ${caps.cap_size_4} Size 4 slots are already seated.`
      )
      return
    }
    setWarning('')
    setCaps((prev) => ({
      ...prev,
      cap_size_4: prev.cap_size_4 - 1,
      cap_size_2: prev.cap_size_2 + 2,
    }))
  }

  const handleConvert3To2 = () => {
    if (caps.cap_size_3 - 1 < used.cap_size_3) {
      setWarning(
        `Cannot convert Size 3 slot: ${used.cap_size_3} of ${caps.cap_size_3} Size 3 slots are already seated.`
      )
      return
    }
    setWarning('')
    setCaps((prev) => ({
      ...prev,
      cap_size_3: prev.cap_size_3 - 1,
      cap_size_2: prev.cap_size_2 + 1,
    }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    for (const row of SIZE_ROWS) {
      if (caps[row.capKey] < used[row.capKey]) {
        setWarning(`Cannot set ${row.label} below ${used[row.capKey]} (already seated).`)
        return
      }
    }
    onSave(room, {
      cap_size_2: caps.cap_size_2,
      cap_size_3: caps.cap_size_3,
      cap_size_4: caps.cap_size_4,
    })
  }

  const totalCap = caps.cap_size_2 + caps.cap_size_3 + caps.cap_size_4
  const totalUsed = used.cap_size_2 + used.cap_size_3 + used.cap_size_4

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-capacity-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/40 p-0 sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) {
          onClose()
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-t-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:rounded-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#DDD4C4] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#6B6258]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Edit Capacity</span>
            </div>
            <h2
              id="edit-capacity-title"
              className="mt-1 truncate text-lg font-semibold tracking-tight text-[#1C1917]"
            >
              {room.name}
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-[#6B6258]">
              Total: {totalUsed} seated / {totalCap} slots
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close edit capacity modal"
            className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {SIZE_ROWS.map(({ size, label, capKey }) => {
            const minVal = used[capKey]
            const currentVal = caps[capKey]
            return (
              <div
                key={capKey}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3.5 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[#1C1917]">{label}</div>
                  <div className="text-xs tabular-nums text-[#6B6258]">
                    {minVal} seated
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Decrease ${label} capacity`}
                    onClick={() => setCapValue(capKey, size, currentVal - 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min={minVal}
                    step={1}
                    disabled={busy}
                    aria-label={`${label} capacity`}
                    value={currentVal}
                    onChange={(event) => setCapValue(capKey, size, event.target.value)}
                    className="h-9 w-16 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-2 text-center font-mono text-sm font-semibold tabular-nums text-[#1C1917] outline-none focus:border-[#1C1917]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Increase ${label} capacity`}
                    onClick={() => setCapValue(capKey, size, currentVal + 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-4 space-y-2 border-t border-[#DDD4C4] pt-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#6B6258]">
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Convert Slot</span>
          </div>
          <div className="grid gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleConvert4To2}
              className="flex h-9 w-full items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
            >
              Convert 1 × Size 4 -&gt; 2 × Size 2
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConvert3To2}
              className="flex h-9 w-full items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
            >
              Convert 1 × Size 3 -&gt; 1 × Size 2
            </button>
          </div>
        </div>

        {warning && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] px-3 py-2.5 text-xs text-[#8C3A32]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{warning}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-10 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] text-sm font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1C1917] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{busy ? 'Saving...' : 'Save Capacity'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
