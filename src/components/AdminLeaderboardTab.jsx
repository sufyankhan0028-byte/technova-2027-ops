import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Trophy, RefreshCw, Loader2, AlertCircle } from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from './StatusBadge'

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Scored' },
  { id: 'complete', label: 'Complete (2/2)' },
  { id: 'pending_second', label: 'Pending 2nd Mentor (1/2)' },
]

function escapeCsvCell(value) {
  const str = String(value ?? '')
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(escapeCsvCell).join(',')]
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','))
  }
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function normKey(value) {
  return String(value ?? '').trim().toLowerCase()
}

function recordTimestamp(record) {
  const raw = record?.updated || record?.created || ''
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? parsed : 0
}

function sanitizeScore(record) {
  const mvpQuality = Number(record.mvp_quality) || 0
  const innovation = Number(record.innovation) || 0
  const technicalExecution = Number(record.technical_execution) || 0
  const problemClarity = Number(record.problem_clarity) || 0
  const marketFeasibility = Number(record.market_feasibility) || 0
  const revenuePotential = Number(record.revenue_potential) || 0
  const presentation = Number(record.presentation) || 0
  const rawTotal =
    mvpQuality +
    innovation +
    technicalExecution +
    problemClarity +
    marketFeasibility +
    revenuePotential +
    presentation

  return {
    ...record,
    mvpQuality,
    innovation,
    technicalExecution,
    problemClarity,
    marketFeasibility,
    revenuePotential,
    presentation,
    rawTotal,
  }
}

function average(values) {
  if (values.length === 0) {
    return 0
  }
  return values.reduce((sum, val) => sum + val, 0) / values.length
}

function compareDesc(a, b) {
  if (Math.abs(b - a) > 1e-12) {
    return b - a
  }
  return 0
}

function computeTwoMentorLeaderboard(rawScores) {
  const dedupedMap = new Map()

  for (const raw of rawScores) {
    const sanitized = sanitizeScore(raw)
    const teamKey = normKey(sanitized.team)
    const pinKey = normKey(sanitized.mentor_pin)
    const roomKey = normKey(sanitized.room)
    const dedupeKey = `${teamKey}::${pinKey}::${roomKey}`
    const existing = dedupedMap.get(dedupeKey)
    if (!existing || recordTimestamp(sanitized) >= recordTimestamp(existing)) {
      dedupedMap.set(dedupeKey, sanitized)
    }
  }

  const deduped = Array.from(dedupedMap.values())

  const pools = new Map()
  for (const record of deduped) {
    const pinKey = normKey(record.mentor_pin)
    const roomKey = normKey(record.room)
    const poolKey = `${pinKey}::${roomKey}`
    const list = pools.get(poolKey) || []
    list.push(record)
    pools.set(poolKey, list)
  }

  const mentorStats = []
  const poolLookup = new Map()

  for (const [poolKey, list] of pools.entries()) {
    const n = list.length
    const mean = average(list.map((item) => item.rawTotal))
    const variance =
      n > 0
        ? list.reduce((sum, item) => {
            const diff = item.rawTotal - mean
            return sum + diff * diff
          }, 0) / n
        : 0
    const stdDev = Math.sqrt(variance)
    const lowSample = n < 2
    const flatScores = !lowSample && (stdDev === 0 || !Number.isFinite(stdDev))
    const hasWarning = lowSample || flatScores
    const warningLabel = lowSample ? 'Low sample' : flatScores ? 'Flat scores' : ''
    const roomName = list[0]?.expand?.room?.name || 'Unassigned Room'
    const mentorName = String(list[0]?.mentor_name || '').trim() || `Mentor ${list[0]?.mentor_pin || ''}`

    const stat = {
      poolKey,
      pin: String(list[0]?.mentor_pin || '').trim(),
      mentorName,
      roomName,
      n,
      mean,
      stdDev,
      lowSample,
      flatScores,
      hasWarning,
      warningLabel,
    }
    mentorStats.push(stat)
    poolLookup.set(poolKey, stat)
  }

  mentorStats.sort((a, b) => {
    const roomCmp = a.roomName.localeCompare(b.roomName, undefined, { numeric: true })
    if (roomCmp !== 0) {
      return roomCmp
    }
    return a.mentorName.localeCompare(b.mentorName)
  })

  const normalized = deduped.map((record) => {
    const poolKey = `${normKey(record.mentor_pin)}::${normKey(record.room)}`
    const stat = poolLookup.get(poolKey)
    const zScore =
      !stat || stat.n < 2 || stat.stdDev === 0 || !Number.isFinite(stat.stdDev)
        ? 0
        : (record.rawTotal - stat.mean) / stat.stdDev
    return {
      ...record,
      zScore,
      poolKey,
      mentorDisplayName: stat?.mentorName || record.mentor_name || 'Mentor',
    }
  })

  const byTeam = new Map()
  for (const record of normalized) {
    const teamId = record.team || record.id
    const list = byTeam.get(teamId) || []
    list.push(record)
    byTeam.set(teamId, list)
  }

  const rows = []
  for (const [teamRecordId, list] of byTeam.entries()) {
    const distinctMentors = new Set(list.map((item) => item.poolKey))
    const mentorCount = distinctMentors.size
    const sample = list[0]
    const team = sample.expand?.team || null
    const room = sample.expand?.room || null

    const orderedMentors = [...list].sort((a, b) =>
      a.mentorDisplayName.localeCompare(b.mentorDisplayName)
    )

    rows.push({
      id: teamRecordId,
      teamId: team?.team_id || '',
      teamName: team?.team_name || 'Unknown Team',
      seatLabel: team?.seat_label || '',
      roomName: room?.name || '—',
      mentorCount,
      isComplete: mentorCount >= 2,
      avgZScore: average(list.map((item) => item.zScore)),
      avgRaw: average(list.map((item) => item.rawTotal)),
      avgMvp: average(list.map((item) => item.mvpQuality)),
      avgTech: average(list.map((item) => item.technicalExecution)),
      avgInnovation: average(list.map((item) => item.innovation)),
      avgProblem: average(list.map((item) => item.problemClarity)),
      avgMarket: average(list.map((item) => item.marketFeasibility)),
      avgRevenue: average(list.map((item) => item.revenuePotential)),
      avgPresentation: average(list.map((item) => item.presentation)),
      mentors: orderedMentors.map((item) => ({
        name: item.mentorDisplayName,
        pin: item.mentor_pin || '',
        rawTotal: item.rawTotal,
        zScore: item.zScore,
        notes: item.notes || '',
      })),
      notes: orderedMentors
        .map((item) => (item.notes ? `${item.mentorDisplayName}: ${item.notes}` : ''))
        .filter(Boolean)
        .join(' | '),
    })
  }

  rows.sort((a, b) => {
    const zCmp = compareDesc(a.avgZScore, b.avgZScore)
    if (zCmp !== 0) {
      return zCmp
    }
    const mvpCmp = compareDesc(a.avgMvp, b.avgMvp)
    if (mvpCmp !== 0) {
      return mvpCmp
    }
    const techCmp = compareDesc(a.avgTech, b.avgTech)
    if (techCmp !== 0) {
      return techCmp
    }
    const innCmp = compareDesc(a.avgInnovation, b.avgInnovation)
    if (innCmp !== 0) {
      return innCmp
    }
    const rawCmp = compareDesc(a.avgRaw, b.avgRaw)
    if (rawCmp !== 0) {
      return rawCmp
    }
    return a.teamName.localeCompare(b.teamName)
  })

  const rankedRows = rows.map((row, index) => ({
    ...row,
    rank: index + 1,
  }))

  return { rows: rankedRows, mentorStats }
}

function formatCriterion(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export default function AdminLeaderboardTab({ showToast }) {
  const [scores, setScores] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [exportingAttendance, setExportingAttendance] = useState(false)
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')

  const fetchScores = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError('')
    try {
      const list = await pb.collection('scores').getFullList({
        batch: 500,
        expand: 'team,room',
      })
      setScores(list)
    } catch (err) {
      setError(err?.message || 'Unable to fetch scores from PocketBase.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchScores(false)
    let active = true

    pb.collection('scores')
      .subscribe('*', () => {
        if (active) {
          fetchScores(true)
        }
      })
      .catch(() => {})

    return () => {
      active = false
      pb.collection('scores').unsubscribe('*').catch(() => {})
    }
  }, [fetchScores])

  const { rows, mentorStats } = useMemo(
    () => computeTwoMentorLeaderboard(scores),
    [scores]
  )

  const counts = useMemo(() => {
    let complete = 0
    for (const row of rows) {
      if (row.isComplete) {
        complete += 1
      }
    }
    return {
      all: rows.length,
      complete,
      pending_second: rows.length - complete,
    }
  }, [rows])

  const filteredRows = useMemo(() => {
    if (filter === 'complete') {
      return rows.filter((row) => row.isComplete)
    }
    if (filter === 'pending_second') {
      return rows.filter((row) => !row.isComplete)
    }
    return rows
  }, [rows, filter])

  const handleExportLeaderboard = () => {
    if (rows.length === 0) {
      showToast({
        variant: 'error',
        title: 'Nothing to Export',
        message: 'No scores are recorded yet.',
      })
      return
    }
    const headers = [
      'Rank',
      'Team ID',
      'Team Name',
      'Room',
      'Seat Label',
      'Mentors Count',
      'Status',
      'Mentor Names',
      'Avg Raw (/70)',
      'Avg Z-Score',
      'Avg MVP',
      'Avg Tech',
      'Avg Innovation',
      'Avg Problem Clarity',
      'Avg Market Feasibility',
      'Avg Revenue Potential',
      'Avg Presentation',
      'Mentor 1 Name',
      'Mentor 1 Raw',
      'Mentor 1 Z-Score',
      'Mentor 2 Name',
      'Mentor 2 Raw',
      'Mentor 2 Z-Score',
      'Notes',
    ]
    const csvRows = rows.map((row) => {
      const m1 = row.mentors[0] || null
      const m2 = row.mentors[1] || null
      return [
        row.rank,
        row.teamId,
        row.teamName,
        row.roomName,
        row.seatLabel,
        `${row.mentorCount}/2`,
        row.isComplete ? 'Complete' : 'Pending 2nd Mentor',
        row.mentors.map((m) => m.name).join(' | '),
        row.avgRaw.toFixed(2),
        row.avgZScore.toFixed(4),
        row.avgMvp.toFixed(2),
        row.avgTech.toFixed(2),
        row.avgInnovation.toFixed(2),
        row.avgProblem.toFixed(2),
        row.avgMarket.toFixed(2),
        row.avgRevenue.toFixed(2),
        row.avgPresentation.toFixed(2),
        m1 ? m1.name : '',
        m1 ? m1.rawTotal : '',
        m1 ? m1.zScore.toFixed(4) : '',
        m2 ? m2.name : '',
        m2 ? m2.rawTotal : '',
        m2 ? m2.zScore.toFixed(4) : '',
        row.notes,
      ]
    })
    downloadCsv('technova-2027-leaderboard.csv', headers, csvRows)
    showToast({
      variant: 'success',
      title: 'CSV Exported',
      message: `Downloaded leaderboard (${rows.length} teams)`,
    })
  }

  const handleExportAttendance = async () => {
    setExportingAttendance(true)
    try {
      const checkedInTeams = await pb.collection('teams').getFullList({
        batch: 500,
        filter: 'checked_in = true',
        expand: 'assigned_room',
        sort: 'team_id',
      })
      if (checkedInTeams.length === 0) {
        showToast({
          variant: 'error',
          title: 'Nothing to Export',
          message: 'No teams are currently checked in.',
        })
        return
      }
      const headers = [
        'Team ID',
        'Team Name',
        'Leader Name',
        'Leader Email',
        'Team Size',
        'Checked In',
        'Checked In At',
        'Room',
        'Seat Label',
        'Breakfast',
        'Lunch',
        'Snacks',
        'ID/Kit',
      ]
      const csvRows = checkedInTeams.map((team) => [
        team.team_id || '',
        team.team_name || '',
        team.leader_name || '',
        team.leader_email || '',
        team.team_size || '',
        team.checked_in ? 'Yes' : 'No',
        team.checked_in_at || '',
        team.expand?.assigned_room?.name || '',
        team.seat_label || '',
        team.breakfast ? 'Yes' : 'No',
        team.lunch ? 'Yes' : 'No',
        team.snacks ? 'Yes' : 'No',
        team.swag_id ? 'Yes' : 'No',
      ])
      downloadCsv('technova-2027-verified-attendance.csv', headers, csvRows)
      showToast({
        variant: 'success',
        title: 'CSV Exported',
        message: `Downloaded verified attendance (${checkedInTeams.length} teams)`,
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Export Failed',
        message: err?.message || 'Could not export verified attendance.',
      })
    } finally {
      setExportingAttendance(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#1C1917]">
            Normalized 2-Mentor Leaderboard
          </h2>
          <p className="mt-0.5 text-xs text-[#6B6258]">
            Per-mentor Z-score pooled by room, averaged per team · Tie-breakers: Avg MVP, Avg Tech, Avg Innovation, Avg Raw
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => fetchScores(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            disabled={loading || rows.length === 0}
            onClick={handleExportLeaderboard}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Leaderboard CSV</span>
          </button>
          <button
            type="button"
            disabled={exportingAttendance}
            onClick={handleExportAttendance}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
          >
            {exportingAttendance ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Export Verified Attendance CSV</span>
          </button>
        </div>
      </div>

      {mentorStats.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#6B6258]">Mentor Pool Status</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {mentorStats.map((stat) => (
              <div
                key={stat.poolKey}
                className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-4 py-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#1C1917]">
                      {stat.mentorName}
                    </div>
                    <div className="truncate text-[11px] text-[#6B6258]">{stat.roomName}</div>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-[#6B6258]">
                    n = {stat.n}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#DDD4C4] pt-2 text-xs tabular-nums text-[#6B6258]">
                  <div className="flex items-center gap-3">
                    <span>μ = {stat.mean.toFixed(2)}</span>
                    <span>σ = {stat.stdDev.toFixed(2)}</span>
                  </div>
                  {stat.hasWarning && (
                    <span
                      title={stat.warningLabel}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C3A32]"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#8C3A32]" />
                      <span>{stat.warningLabel}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((option) => {
            const isActive = filter === option.id
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                className={
                  isActive
                    ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917] bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#FAF7F2] transition'
                    : 'inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
                }
              >
                <span>{option.label}</span>
                <span className="tabular-nums opacity-75">{counts[option.id]}</span>
              </button>
            )
          })}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-xs text-[#8C3A32]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-[#6B6258]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
          <span className="text-sm">Calculating normalized rankings...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">No scores submitted yet.</p>
          <p className="mt-1 text-xs text-[#6B6258]">
            Mentor evaluations from /mentor will appear here automatically.
          </p>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">No teams match this mentor filter.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DDD4C4] bg-[#EFE9DD] text-xs font-medium text-[#6B6258]">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3 text-center">Mentors</th>
                  <th className="px-4 py-3 text-right">Avg Raw (/70)</th>
                  <th className="px-4 py-3 text-right">Avg Z-Score</th>
                  <th className="px-4 py-3 text-right">Avg MVP</th>
                  <th className="px-4 py-3 text-right">Avg Tech</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD4C4]">
                {filteredRows.map((row) => {
                  const isTop5 = row.rank <= 5
                  const mentorNamesTitle = row.mentors.map((m) => m.name).join(', ')
                  return (
                    <tr
                      key={row.id}
                      className={
                        isTop5
                          ? 'bg-[#FAF7F2] transition hover:bg-[#EFE9DD]/60'
                          : 'transition hover:bg-[#FAF7F2]'
                      }
                    >
                      <td className="px-4 py-3.5">
                        <span
                          className={
                            isTop5
                              ? 'inline-flex h-7 min-w-[2.25rem] items-center justify-center gap-1 rounded-md bg-[#1C1917] px-2 text-xs font-semibold tabular-nums text-[#FAF7F2]'
                              : 'inline-flex h-7 min-w-[2.25rem] items-center justify-center rounded-md border border-[#DDD4C4] bg-[#FAF7F2] px-2 text-xs font-medium tabular-nums text-[#6B6258]'
                          }
                        >
                          {isTop5 && <Trophy className="h-3 w-3" />}
                          {row.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#1C1917]">{row.teamName}</span>
                          {isTop5 && <StatusBadge label="Top 5" variant="emerald" dot={false} />}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6B6258]">
                          <span className="font-mono">
                            {row.teamId || 'NO-ID'}
                            {row.seatLabel ? ` · ${row.seatLabel}` : ''}
                          </span>
                          {mentorNamesTitle && <span>· {mentorNamesTitle}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1C1917]">{row.roomName}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          title={mentorNamesTitle}
                          className={
                            row.isComplete
                              ? 'inline-flex items-center rounded-md border border-[#2D5A43]/25 bg-[#E9F0EC] px-2 py-0.5 text-xs font-medium tabular-nums text-[#2D5A43]'
                              : 'inline-flex items-center rounded-md border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-0.5 text-xs font-medium tabular-nums text-[#6B6258]'
                          }
                        >
                          {row.mentorCount}/2
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right text-sm font-medium tabular-nums text-[#1C1917]">
                        {row.avgRaw.toFixed(1)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-sm font-semibold tabular-nums">
                        <span
                          className={
                            row.avgZScore >= 0 ? 'text-[#2D5A43]' : 'text-[#8C3A32]'
                          }
                        >
                          {row.avgZScore >= 0
                            ? `+${row.avgZScore.toFixed(3)}`
                            : row.avgZScore.toFixed(3)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[#6B6258]">
                        {formatCriterion(row.avgMvp)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[#6B6258]">
                        {formatCriterion(row.avgTech)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
