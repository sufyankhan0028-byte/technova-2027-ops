import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react'
import pb from '../lib/pb'
import StatusBadge from './StatusBadge'

const STATUS_FILTERS = ['Open', 'In Progress', 'Resolved']

function sortNewestFirst(list) {
  return [...list].sort((a, b) =>
    String(b.created || '').localeCompare(String(a.created || ''))
  )
}

function applyTicketEvent(prev, event) {
  const { action, record } = event
  if (!record?.id) {
    return prev
  }
  if (action === 'delete') {
    return prev.filter((item) => item.id !== record.id)
  }
  const index = prev.findIndex((item) => item.id === record.id)
  if (index === -1) {
    return sortNewestFirst([record, ...prev])
  }
  const next = [...prev]
  next[index] = record
  return sortNewestFirst(next)
}

function formatTimestamp(iso) {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AdminHelpdeskTab({ showToast }) {
  const [tickets, setTickets] = useState([])
  const [statusFilter, setStatusFilter] = useState('Open')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)
  const [error, setError] = useState('')

  const fetchTickets = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError('')
    try {
      const list = await pb.collection('tickets').getFullList({
        batch: 200,
        sort: '-created',
      })
      setTickets(sortNewestFirst(list))
    } catch (err) {
      setError(err?.message || 'Unable to load tickets from PocketBase.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchTickets(false)
    let active = true

    pb.collection('tickets')
      .subscribe('*', (event) => {
        if (active) {
          setTickets((prev) => applyTicketEvent(prev, event))
        }
      })
      .catch(() => {})

    return () => {
      active = false
      pb.collection('tickets').unsubscribe('*').catch(() => {})
    }
  }, [fetchTickets])

  const counts = useMemo(() => {
    const result = { Open: 0, 'In Progress': 0, Resolved: 0 }
    for (const ticket of tickets) {
      const status = ticket.status || 'Open'
      if (result[status] !== undefined) {
        result[status] += 1
      }
    }
    return result
  }, [tickets])

  const filteredTickets = useMemo(
    () => tickets.filter((ticket) => (ticket.status || 'Open') === statusFilter),
    [tickets, statusFilter]
  )

  const handleUpdateStatus = async (ticket, nextStatus) => {
    if (updatingId) {
      return
    }
    const previousStatus = ticket.status || 'Open'
    setUpdatingId(ticket.id)
    setTickets((prev) =>
      prev.map((item) => (item.id === ticket.id ? { ...item, status: nextStatus } : item))
    )

    try {
      const updated = await pb.collection('tickets').update(ticket.id, {
        status: nextStatus,
      })
      setTickets((prev) => applyTicketEvent(prev, { action: 'update', record: updated }))
      showToast({
        variant: 'success',
        title: `Ticket ${nextStatus}`,
        message: `${ticket.category || 'Issue'} · ${ticket.room_name || 'Room'}`,
      })
    } catch (err) {
      setTickets((prev) =>
        prev.map((item) => (item.id === ticket.id ? { ...item, status: previousStatus } : item))
      )
      showToast({
        variant: 'error',
        title: 'Status Update Failed',
        message: err?.message || 'Could not update ticket status.',
      })
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#1C1917]">
            IT Helpdesk Queue
          </h2>
          <p className="mt-0.5 text-xs text-[#6B6258]">
            Live room issue tickets sorted newest first.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing || loading}
          onClick={() => fetchTickets(true)}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#EFE9DD] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((status) => {
          const isActive = statusFilter === status
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={
                isActive
                  ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917] bg-[#1C1917] px-3.5 py-1.5 text-xs font-medium text-[#FAF7F2] transition'
                  : 'inline-flex items-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]'
              }
            >
              <span>{status}</span>
              <span className="tabular-nums opacity-75">{counts[status]}</span>
            </button>
          )
        })}
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-[#8C3A32]/30 bg-[#F4E8E6] p-4 text-xs text-[#8C3A32]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-[#6B6258]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1C1917]" />
          <span className="text-sm">Loading helpdesk tickets...</span>
        </div>
      ) : filteredTickets.length === 0 ? (
        <div className="rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-12 text-center">
          <p className="text-sm font-medium text-[#1C1917]">
            No {statusFilter.toLowerCase()} tickets.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#DDD4C4] overflow-hidden rounded-lg border border-[#DDD4C4] bg-[#FFFFFF]">
          {filteredTickets.map((ticket) => {
            const status = ticket.status || 'Open'
            const isBusy = updatingId === ticket.id
            const badgeVariant =
              status === 'Open' ? 'red' : status === 'Resolved' ? 'emerald' : 'neutral'

            return (
              <article
                key={ticket.id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge label={status} variant={badgeVariant} />
                    <span className="rounded border border-[#DDD4C4] bg-[#EFE9DD] px-2 py-0.5 text-[11px] font-medium text-[#1C1917]">
                      {ticket.category || 'Other'}
                    </span>
                    <span className="text-xs font-medium text-[#1C1917]">
                      {ticket.room_name || 'Unknown Room'}
                      {ticket.seat_label && (
                        <span className="font-mono font-normal text-[#6B6258]">
                          {' '}· {ticket.seat_label}
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="text-sm text-[#1C1917]">{ticket.description}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#6B6258]">
                    <span>Reported by {ticket.reported_by || 'Volunteer'}</span>
                    {ticket.created && <span>{formatTimestamp(ticket.created)}</span>}
                  </div>
                </div>

                <div className="shrink-0">
                  {status === 'Open' && (
                    <button
                      type="button"
                      disabled={Boolean(updatingId)}
                      onClick={() => handleUpdateStatus(ticket, 'In Progress')}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-3.5 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#1C1917]/90 disabled:opacity-50 sm:w-auto"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                      <span>Claim -&gt; In Progress</span>
                    </button>
                  )}

                  {status === 'In Progress' && (
                    <button
                      type="button"
                      disabled={Boolean(updatingId)}
                      onClick={() => handleUpdateStatus(ticket, 'Resolved')}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#2D5A43] px-3.5 text-xs font-medium text-[#FAF7F2] transition hover:bg-[#234735] disabled:opacity-50 sm:w-auto"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>Resolve -&gt; Resolved</span>
                    </button>
                  )}

                  {status === 'Resolved' && (
                    <button
                      type="button"
                      disabled={Boolean(updatingId)}
                      onClick={() => handleUpdateStatus(ticket, 'Open')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] px-3 text-xs font-medium text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917] disabled:opacity-50 sm:w-auto"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reopen</span>
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
