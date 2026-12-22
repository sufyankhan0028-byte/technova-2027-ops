import { useRef, useState } from 'react'
import Papa from 'papaparse'
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  RotateCcw,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from './StatusBadge'

const BATCH_SIZE = 5
const RESET_BATCH_SIZE = 10

const ROOM_COLUMNS = ['name', 'floor', 'cap_size_2', 'cap_size_3', 'cap_size_4']
const TEAM_COLUMNS = ['team_id', 'team_name', 'leader_name', 'leader_email', 'team_size']

function mapRoomRow(row) {
  const name = String(row.name ?? '').trim()
  if (!name) {
    return null
  }
  return {
    name,
    floor: String(row.floor ?? '').trim(),
    cap_size_2: Math.max(0, Number(row.cap_size_2) || 0),
    cap_size_3: Math.max(0, Number(row.cap_size_3) || 0),
    cap_size_4: Math.max(0, Number(row.cap_size_4) || 0),
    used_size_2: 0,
    used_size_3: 0,
    used_size_4: 0,
    is_closed: false,
  }
}

function mapTeamRow(row) {
  const teamId = String(row.team_id ?? '').trim()
  const teamName = String(row.team_name ?? '').trim()
  if (!teamId || !teamName) {
    return null
  }
  const parsedSize = Number(row.team_size)
  const teamSize = [2, 3, 4].includes(parsedSize) ? parsedSize : 2
  return {
    team_id: teamId,
    team_name: teamName,
    leader_name: String(row.leader_name ?? '').trim(),
    leader_email: String(row.leader_email ?? '').trim(),
    leader_phone: String(row.leader_phone ?? row.phone ?? row.mobile ?? '').trim(),
    team_size: teamSize,
    checked_in: false,
    checked_in_at: '',
    assigned_room: '',
    seat_label: '',
    qr_token: '',
    brunch_claimed: false,
    dinner_claimed: false,
    breakfast: false,
    lunch: false,
    snacks: false,
    swag_id: false,
  }
}

function CsvImportCard({
  title,
  description,
  collectionName,
  requiredColumns,
  rowMapper,
  disabledGlobal,
  onUploadStateChange,
  showToast,
}) {
  const inputRef = useRef(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState([])
  const [missingColumns, setMissingColumns] = useState([])
  const [parseError, setParseError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [summary, setSummary] = useState(null)

  const resetCard = () => {
    setFileName('')
    setRows([])
    setMissingColumns([])
    setParseError('')
    setProgress({ done: 0, total: 0 })
    setSummary(null)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  const handleFileChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }
    setFileName(file.name)
    setSummary(null)
    setParseError('')
    setMissingColumns([])
    setRows([])
    setProgress({ done: 0, total: 0 })

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        if (results.errors?.length > 0 && (!results.data || results.data.length === 0)) {
          setParseError(results.errors[0].message || 'Could not parse CSV file.')
          return
        }
        const headers = results.meta?.fields || []
        const missing = requiredColumns.filter((col) => !headers.includes(col))
        if (missing.length > 0) {
          setMissingColumns(missing)
          return
        }
        setRows(results.data || [])
      },
      error: (err) => {
        setParseError(err?.message || 'Failed to read CSV file.')
      },
    })
  }

  const handleUpload = async () => {
    if (rows.length === 0 || missingColumns.length > 0 || uploading || disabledGlobal) {
      return
    }
    setUploading(true)
    onUploadStateChange(true)
    setSummary(null)
    setProgress({ done: 0, total: rows.length })

    let created = 0
    let failed = 0
    let done = 0
    const sampleErrors = []

    try {
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE)
        const results = await Promise.allSettled(
          batch.map(async (rawRow, offset) => {
            const payload = rowMapper(rawRow)
            if (!payload) {
              throw new Error(`Row ${i + offset + 2}: missing required field value`)
            }
            return pb.collection(collectionName).create(payload)
          })
        )

        for (const result of results) {
          if (result.status === 'fulfilled') {
            created += 1
          } else {
            failed += 1
            if (sampleErrors.length < 5) {
              const reason =
                result.reason?.data?.message ||
                result.reason?.message ||
                'Insert rejected'
              sampleErrors.push(reason)
            }
          }
        }

        done += batch.length
        setProgress({ done, total: rows.length })
      }

      setSummary({ created, failed, sampleErrors })
      showToast({
        variant: created > 0 ? 'success' : 'error',
        title: `${title} Complete`,
        message: `${created} created, ${failed} skipped/failed`,
      })
    } finally {
      setUploading(false)
      onUploadStateChange(false)
    }
  }

  const previewRows = rows.slice(0, 5)
  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0
  const canUpload =
    rows.length > 0 && missingColumns.length === 0 && !parseError && !uploading && !disabledGlobal

  return (
    <div className="flex flex-col rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#1C1917]" />
            <h3 className="text-base font-semibold tracking-tight text-[#1C1917]">{title}</h3>
          </div>
          <p className="mt-1 text-xs text-[#6B6258]">{description}</p>
        </div>
        {fileName && (
          <button
            type="button"
            disabled={uploading}
            onClick={resetCard}
            aria-label={`Clear ${title} file`}
            className="rounded-md border border-[#DDD4C4] bg-[#FFFFFF] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap gap-1.5">
        {requiredColumns.map((col) => {
          const isMissing = missingColumns.includes(col)
          return (
            <span
              key={col}
              className={
                isMissing
                  ? 'rounded border border-[#8C3A32]/35 bg-[#F4E8E6] px-1.5 py-0.5 font-mono text-[11px] text-[#8C3A32]'
                  : 'rounded border border-[#DDD4C4] bg-[#EFE9DD] px-1.5 py-0.5 font-mono text-[11px] text-[#1C1917]'
              }
            >
              {col}
            </span>
          )
        })}
      </div>

      <label
        className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#DDD4C4] bg-[#FFFFFF] px-4 py-7 text-center transition hover:border-[#1C1917]/50 hover:bg-[#EFE9DD]/50 ${uploading || disabledGlobal ? 'pointer-events-none opacity-50' : ''}`}
      >
        <Upload className="h-5 w-5 text-[#6B6258]" />
        <span className="mt-2 text-xs font-medium text-[#1C1917]">
          {fileName ? fileName : 'Click to select a .csv file'}
        </span>
        <span className="mt-0.5 text-[11px] text-[#6B6258]">
          {rows.length > 0 ? `${rows.length} rows parsed` : 'Client-side validation & preview'}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          disabled={uploading || disabledGlobal}
          onChange={handleFileChange}
          className="hidden"
        />
      </label>

      {parseError && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-3 text-xs text-[#8C3A32]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{parseError}</span>
        </div>
      )}

      {missingColumns.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-3 text-xs text-[#8C3A32]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            Missing required columns:{' '}
            <span className="font-mono font-semibold">{missingColumns.join(', ')}</span>
          </div>
        </div>
      )}

      {previewRows.length > 0 && missingColumns.length === 0 && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-[#6B6258]">
            <span>Preview (first {previewRows.length} rows)</span>
            <span className="tabular-nums">{rows.length} total</span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDD4C4] bg-[#EFE9DD] text-[11px] font-medium text-[#6B6258]">
                  {requiredColumns.map((col) => (
                    <th key={col} className="whitespace-nowrap px-3 py-2 font-mono font-medium">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD4C4]">
                {previewRows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {requiredColumns.map((col) => (
                      <td
                        key={col}
                        className="max-w-[160px] truncate whitespace-nowrap px-3 py-2 text-[#1C1917]"
                      >
                        {String(row[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(uploading || progress.total > 0) && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-[#6B6258]">
            <span className="tabular-nums">
              {uploading ? 'Uploading...' : 'Upload finished'} ({progress.done}/{progress.total})
            </span>
            <span className="font-medium tabular-nums text-[#2D5A43]">{pct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
            <div
              className="h-full rounded-full bg-[#2D5A43] transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {summary && (
        <div className="mt-4 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2D5A43]" />
            <span className="font-semibold text-[#1C1917]">
              {summary.created} created, {summary.failed} skipped/failed
            </span>
          </div>
          {summary.sampleErrors.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-[#DDD4C4] pt-2 font-mono text-[11px] text-[#8C3A32]">
              {summary.sampleErrors.map((err, index) => (
                <li key={index} className="truncate">
                  {err}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={!canUpload}
        onClick={handleUpload}
        className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-4 text-sm font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Upload className="h-4 w-4" />
        )}
        <span>{uploading ? `Uploading ${pct}%...` : 'Upload to PocketBase'}</span>
      </button>
    </div>
  )
}

async function runBatched(items, worker) {
  let succeeded = 0
  let failed = 0
  for (let i = 0; i < items.length; i += RESET_BATCH_SIZE) {
    const chunk = items.slice(i, i + RESET_BATCH_SIZE)
    const results = await Promise.allSettled(chunk.map(worker))
    for (const result of results) {
      if (result.status === 'fulfilled') {
        succeeded += 1
      } else {
        failed += 1
      }
    }
  }
  return { succeeded, failed }
}

export default function AdminDataImportTab({ showToast }) {
  const [globalBusy, setGlobalBusy] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetInput, setResetInput] = useState('')
  const [resetting, setResetting] = useState(false)
  const [resetStatus, setResetStatus] = useState('')
  const [resetSummary, setResetSummary] = useState(null)

  const handleCloseResetModal = () => {
    if (resetting) {
      return
    }
    setResetOpen(false)
    setResetInput('')
  }

  const handleConfirmReset = async () => {
    if (resetInput.trim() !== 'RESET' || resetting) {
      return
    }
    setResetting(true)
    setGlobalBusy(true)
    setResetSummary(null)

    try {
      setResetStatus('1/4 Deleting scores...')
      const scores = await pb.collection('scores').getFullList({ batch: 500 })
      const scoresRes = await runBatched(scores, (item) =>
        pb.collection('scores').delete(item.id)
      )

      setResetStatus('2/4 Deleting tickets...')
      const tickets = await pb.collection('tickets').getFullList({ batch: 500 })
      const ticketsRes = await runBatched(tickets, (item) =>
        pb.collection('tickets').delete(item.id)
      )

      setResetStatus('3/4 Resetting team check-in and meal flags...')
      const teams = await pb.collection('teams').getFullList({ batch: 500 })
      const teamsRes = await runBatched(teams, (team) =>
        pb.collection('teams').update(team.id, {
          checked_in: false,
          checked_in_at: '',
          assigned_room: '',
          seat_label: '',
          qr_token: '',
          brunch_claimed: false,
          dinner_claimed: false,
          breakfast: false,
          lunch: false,
          snacks: false,
          swag_id: false,
        })
      )

      setResetStatus('4/4 Resetting room occupancy counts...')
      const rooms = await pb.collection('rooms').getFullList({ batch: 200 })
      const roomsRes = await runBatched(rooms, (room) =>
        pb.collection('rooms').update(room.id, {
          used_size_2: 0,
          used_size_3: 0,
          used_size_4: 0,
          is_closed: false,
        })
      )

      const totalFailed =
        scoresRes.failed + ticketsRes.failed + teamsRes.failed + roomsRes.failed

      const summary = {
        scoresDeleted: scoresRes.succeeded,
        ticketsDeleted: ticketsRes.succeeded,
        teamsReset: teamsRes.succeeded,
        roomsReset: roomsRes.succeeded,
        totalFailed,
      }
      setResetSummary(summary)
      setResetOpen(false)
      setResetInput('')
      showToast({
        variant: totalFailed === 0 ? 'success' : 'error',
        title: totalFailed === 0 ? 'Test Data Reset' : 'Reset Completed with Warnings',
        message: `${scoresRes.succeeded} scores & ${ticketsRes.succeeded} tickets wiped; ${teamsRes.succeeded} teams & ${roomsRes.succeeded} rooms reset.`,
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Reset Failed',
        message: err?.message || 'Could not complete full reset.',
      })
    } finally {
      setResetting(false)
      setResetStatus('')
      setGlobalBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[#1C1917]">
          Bulk CSV Data Import
        </h2>
        <p className="mt-0.5 text-xs text-[#6B6258]">
          Parse and validate real event data client-side before uploading to PocketBase in batches.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <CsvImportCard
          title="Import Rooms CSV"
          description="Creates room records with used counts initialized to 0 and status open."
          collectionName="rooms"
          requiredColumns={ROOM_COLUMNS}
          rowMapper={mapRoomRow}
          disabledGlobal={globalBusy}
          onUploadStateChange={setGlobalBusy}
          showToast={showToast}
        />

        <CsvImportCard
          title="Import Teams CSV"
          description="Creates team records with check-in, meal, and ID/kit flags initialized to false."
          collectionName="teams"
          requiredColumns={TEAM_COLUMNS}
          rowMapper={mapTeamRow}
          disabledGlobal={globalBusy}
          onUploadStateChange={setGlobalBusy}
          showToast={showToast}
        />
      </div>

      <div className="rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#8C3A32]" />
              <h3 className="text-base font-semibold tracking-tight text-[#1C1917]">
                Reset All Test Data
              </h3>
              <StatusBadge label="Danger Zone" variant="red" dot={false} />
            </div>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#5C241E]">
              Wipes all records in <span className="font-mono font-medium text-[#1C1917]">scores</span> and{' '}
              <span className="font-mono font-medium text-[#1C1917]">tickets</span>, resets check-in, room assignment,
              and meal/ID flags on all <span className="font-mono font-medium text-[#1C1917]">teams</span>, and zeroes
              used counts (and reopens) all <span className="font-mono font-medium text-[#1C1917]">rooms</span>.
            </p>
          </div>

          <button
            type="button"
            disabled={globalBusy}
            onClick={() => {
              setResetInput('')
              setResetOpen(true)
            }}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#8C3A32] px-4 text-sm font-medium text-[#FAF7F2] transition hover:bg-[#732E27] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset All Test Data</span>
          </button>
        </div>

        {resetSummary && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[#8C3A32]/20 pt-3 text-xs tabular-nums text-[#1C1917]">
            <span>Scores wiped: {resetSummary.scoresDeleted}</span>
            <span>Tickets wiped: {resetSummary.ticketsDeleted}</span>
            <span>Teams reset: {resetSummary.teamsReset}</span>
            <span>Rooms reset: {resetSummary.roomsReset}</span>
            {resetSummary.totalFailed > 0 && (
              <span className="font-medium text-[#8C3A32]">
                Failed ops: {resetSummary.totalFailed}
              </span>
            )}
          </div>
        )}
      </div>

      {resetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/40 p-0 sm:items-center sm:p-4"
          onClick={handleCloseResetModal}
        >
          <div
            className="w-full max-w-md rounded-t-xl border border-[#DDD4C4] bg-[#FAF7F2] p-6 sm:rounded-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#DDD4C4] pb-4">
              <div>
                <div className="text-xs font-medium text-[#8C3A32]">Irreversible action</div>
                <h2
                  id="reset-modal-title"
                  className="mt-0.5 text-lg font-semibold tracking-tight text-[#1C1917]"
                >
                  Confirm Test Data Reset
                </h2>
              </div>
              <button
                type="button"
                disabled={resetting}
                onClick={handleCloseResetModal}
                aria-label="Close reset dialog"
                className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-1.5 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <p className="text-sm leading-relaxed text-[#6B6258]">
                This will permanently delete all mentor scores and helpdesk tickets, and reset every
                team and room back to its clean pre-event state. Team and room definitions will be kept.
              </p>

              <div>
                <label
                  htmlFor="reset-confirm-input"
                  className="mb-1.5 block text-xs font-medium text-[#6B6258]"
                >
                  Type <span className="font-mono font-bold text-[#8C3A32]">RESET</span> to confirm
                </label>
                <input
                  id="reset-confirm-input"
                  type="text"
                  autoFocus
                  disabled={resetting}
                  value={resetInput}
                  onChange={(event) => setResetInput(event.target.value)}
                  placeholder="RESET"
                  className="w-full rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2.5 font-mono text-sm tracking-widest text-[#1C1917] placeholder-[#6B6258]/60 outline-none transition focus:border-[#8C3A32]"
                />
              </div>

              {resetting && resetStatus && (
                <div className="flex items-center gap-2 rounded-lg border border-[#DDD4C4] bg-[#EFE9DD] px-3 py-2 text-xs text-[#1C1917]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8C3A32]" />
                  <span>{resetStatus}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleCloseResetModal}
                  className="h-10 rounded-lg border border-[#DDD4C4] bg-[#FFFFFF] text-sm font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resetInput.trim() !== 'RESET' || resetting}
                  onClick={handleConfirmReset}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#8C3A32] text-sm font-medium text-[#FAF7F2] transition hover:bg-[#732E27] disabled:cursor-not-allowed disabled:bg-[#EFE9DD] disabled:text-[#6B6258]"
                >
                  {resetting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{resetting ? 'Resetting...' : 'Confirm Reset'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
