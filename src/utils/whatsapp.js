export function formatWhatsAppNumber(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  if (digits.length === 10) {
    digits = `91${digits}`
  }
  return digits.length >= 11 ? digits : ''
}

export function buildPassUrl(qrToken) {
  const token = String(qrToken || '').trim()
  if (!token) {
    return ''
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/pass/${encodeURIComponent(token)}`
}

export function buildWhatsAppPassMessage({
  teamId,
  teamName,
  roomName,
  floor,
  seatLabel,
  teamSize,
  qrToken,
}) {
  const passUrl = buildPassUrl(qrToken)
  const teamLine = teamId ? `${teamId} · ${teamName}` : teamName || 'Your Team'
  const floorLine = floor !== undefined && floor !== '' ? ` (Floor ${floor})` : ''
  const lines = [
    '*TECHNOVA 2027 — Check-In & Meal Pass*',
    '',
    `Team: ${teamLine}`,
    `Room: ${roomName || 'Assigned Room'}${floorLine}`,
    `Seat: ${seatLabel || 'TBD'}`,
    teamSize ? `Size: ${teamSize}` : '',
    '',
    '2-Scan Meal Pass (1st = Brunch, 2nd = Early Dinner)',
    passUrl ? `Open your QR pass: ${passUrl}` : '',
    qrToken ? `Token: ${qrToken}` : '',
  ].filter((line, idx, arr) => {
    if (line !== '') {
      return true
    }
    return idx > 0 && arr[idx - 1] !== ''
  })

  return lines.join('\n').trim()
}

export function buildWhatsAppShareUrl(rawPhone, details) {
  const phone = formatWhatsAppNumber(rawPhone)
  const message = buildWhatsAppPassMessage(details)
  const encoded = encodeURIComponent(message)
  if (phone) {
    return `https://wa.me/${phone}?text=${encoded}`
  }
  return `https://wa.me/?text=${encoded}`
}
