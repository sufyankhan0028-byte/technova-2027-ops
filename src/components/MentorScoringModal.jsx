import { useEffect, useState } from 'react'
import { X, Check, Loader2 } from 'lucide-react'

const CRITERIA = [
  { key: 'mvp_quality', label: 'MVP Quality' },
  { key: 'innovation', label: 'Innovation & Creativity' },
  { key: 'technical_execution', label: 'Technical Execution' },
  { key: 'problem_clarity', label: 'Problem Clarity' },
  { key: 'market_feasibility', label: 'Market Feasibility' },
  { key: 'revenue_potential', label: 'Revenue Potential' },
  { key: 'presentation', label: 'Presentation & Pitch' },
]

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function buildInitialValues(existingScore) {
  const initial = {}
  for (const { key } of CRITERIA) {
    const val = Number(existingScore?.[key] || 0)
    initial[key] = val >= 1 && val <= 10 ? val : 0
  }
  return initial
}

export default function MentorScoringModal({
  team,
  existingScore,
  busy,
  onClose,
  onSave,
}) {
  const [values, setValues] = useState(() => buildInitialValues(existingScore))
  const [notes, setNotes] = useState(existingScore?.notes || '')

  useEffect(() => {
    if (!team) {
      return
    }
    setValues(buildInitialValues(existingScore))
    setNotes(existingScore?.notes || '')
  }, [team, existingScore])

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

  const ratedCount = CRITERIA.filter(({ key }) => values[key] >= 1 && values[key] <= 10).length
  const rawTotal = CRITERIA.reduce((sum, { key }) => sum + (values[key] || 0), 0)
  const isComplete = ratedCount === CRITERIA.length
  const canSave = isComplete && !busy

  const handleSetScore = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!canSave) {
      return
    }
    onSave(team, {
      ...values,
      raw_total: rawTotal,
      notes: notes.trim(),
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scoring-modal-title"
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
        className="flex max-h-[94dvh] w-full max-w-xl flex-col rounded-t-xl border border-[#DDD4C4] bg-[#FAF7F2] sm:max-h-[90vh] sm:rounded-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#DDD4C4] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#6B6258]">
              <span className="rounded border border-[#DDD4C4] bg-[#EFE9DD] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#1C1917]">
                {team.seat_label || 'SEAT'}
              </span>
              <span className="font-mono">{team.team_id || 'NO-ID'}</span>
              {existingScore && <span className="font-medium text-[#2D5A43]">Editing score</span>}
            </div>
            <h2
              id="scoring-modal-title"
              className="mt-1 truncate text-lg font-semibold tracking-tight text-[#1C1917]"
            >
              {team.team_name}
            </h2>
            {team.leader_name && (
              <p className="truncate text-xs text-[#6B6258]">Leader: {team.leader_name}</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close scoring card"
            className="shrink-0 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
          {CRITERIA.map(({ key, label }) => {
            const selected = values[key]
            return (
              <div
                key={key}
                className="rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] p-3.5"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#1C1917]">{label}</span>
                  <span
                    className={
                      selected > 0
                        ? 'text-xs font-semibold tabular-nums text-[#2D5A43]'
                        : 'text-xs tabular-nums text-[#6B6258]'
                    }
                  >
                    {selected > 0 ? `${selected} / 10` : '— / 10'}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {SCORES.map((num) => {
                    const active = selected === num
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetScore(key, num)}
                        aria-pressed={active}
                        className={
                          active
                            ? 'flex h-10 items-center justify-center rounded-lg border border-[#1C1917] bg-[#1C1917] text-sm font-semibold tabular-nums text-[#FAF7F2] transition'
                            : 'flex h-10 items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] text-sm font-medium tabular-nums text-[#1C1917] transition hover:bg-[#EFE9DD]'
                        }
                      >
                        {num}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}

          <div className="pt-1">
            <label
              htmlFor="mentor-notes-input"
              className="mb-1.5 block text-xs font-medium text-[#6B6258]"
            >
              Notes (optional)
            </label>
            <input
              id="mentor-notes-input"
              type="text"
              disabled={busy}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Quick 1-line feedback or observation..."
              className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 text-sm text-[#1C1917] placeholder-[#6B6258]/70 outline-none transition focus:border-[#1C1917]"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#DDD4C4] bg-[#FAF7F2] px-5 py-4 sm:rounded-b-xl sm:px-6">
          <div>
            <div className="text-xs text-[#6B6258]">
              Live total · {ratedCount}/{CRITERIA.length} rated
            </div>
            <div className="text-2xl font-semibold leading-tight tracking-tight tabular-nums text-[#1C1917]">
              {rawTotal}
              <span className="text-sm font-normal text-[#6B6258]"> / 70</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!canSave}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-5 text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            <span>
              {busy
                ? 'Saving...'
                : !isComplete
                  ? `${CRITERIA.length - ratedCount} left`
                  : existingScore
                    ? 'Update Score'
                    : 'Save Score'}
            </span>
          </button>
        </div>
      </form>
    </div>
  )
}
