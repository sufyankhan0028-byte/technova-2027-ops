import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import PocketBase from 'pocketbase'

const PB_URL = (process.env.PB_URL || 'https://api.technova2027.info').trim()

const REAL_ROOMS = [
  { name: 'Room 21', floor: '2', cap_size_2: 22, cap_size_3: 0, cap_size_4: 0 },
  { name: 'Room 22', floor: '2', cap_size_2: 20, cap_size_3: 0, cap_size_4: 0 },
  { name: 'Room 23', floor: '2', cap_size_2: 0, cap_size_3: 16, cap_size_4: 0 },
  { name: 'Room 24', floor: '2', cap_size_2: 0, cap_size_3: 0, cap_size_4: 17 },
  { name: 'Room 25', floor: '2', cap_size_2: 0, cap_size_3: 0, cap_size_4: 25 },
  { name: 'Room 26', floor: '2', cap_size_2: 0, cap_size_3: 0, cap_size_4: 17 },
  { name: 'Room 27', floor: '2', cap_size_2: 0, cap_size_3: 0, cap_size_4: 25 },
  { name: 'Room 28', floor: '2', cap_size_2: 0, cap_size_3: 24, cap_size_4: 0 },
  { name: 'Room 29', floor: '2', cap_size_2: 14, cap_size_3: 0, cap_size_4: 0 },
  { name: 'Room 32', floor: '3', cap_size_2: 0, cap_size_3: 0, cap_size_4: 17 },
  { name: 'Room 33', floor: '3', cap_size_2: 0, cap_size_3: 0, cap_size_4: 25 },
  { name: 'Room 34', floor: '3', cap_size_2: 0, cap_size_3: 0, cap_size_4: 18 },
  { name: 'Room 35', floor: '3', cap_size_2: 24, cap_size_3: 0, cap_size_4: 0 },
  { name: 'Room 36', floor: '3', cap_size_2: 0, cap_size_3: 24, cap_size_4: 0 },
  { name: 'Room 37', floor: '3', cap_size_2: 34, cap_size_3: 0, cap_size_4: 0 },
  { name: 'Room 38', floor: '3', cap_size_2: 0, cap_size_3: 24, cap_size_4: 0 },
  { name: 'Room 39', floor: '3', cap_size_2: 0, cap_size_3: 21, cap_size_4: 0 },
]

async function resolveCredentials() {
  let email = (process.env.PB_EMAIL || '').trim()
  let password = process.env.PB_PASS || ''

  if (!email || !password) {
    if (!stdin.isTTY) {
      throw new Error('Missing PB_EMAIL or PB_PASS environment variables.')
    }
    const rl = createInterface({ input: stdin, output: stdout })
    try {
      if (!email) {
        email = (await rl.question('PocketBase superuser email: ')).trim()
      }
      if (!password) {
        password = await rl.question('PocketBase superuser password: ')
      }
    } finally {
      rl.close()
    }
  }

  if (!email || !password) {
    throw new Error('Both email and password are required.')
  }

  return { email, password }
}

async function runBatched(items, size, worker) {
  let ok = 0
  let failed = 0
  for (let i = 0; i < items.length; i += size) {
    const chunk = items.slice(i, i + size)
    const results = await Promise.allSettled(chunk.map(worker))
    for (const r of results) {
      if (r.status === 'fulfilled') {
        ok += 1
      } else {
        failed += 1
        console.error('Batch item failed:', r.reason?.data || r.reason?.message || r.reason)
      }
    }
  }
  return { ok, failed }
}

async function main() {
  const pb = new PocketBase(PB_URL)
  pb.autoCancellation(false)

  const { email, password } = await resolveCredentials()
  await pb.collection('_superusers').authWithPassword(email, password)
  console.log(`Authenticated against ${PB_URL}`)

  const scores = await pb.collection('scores').getFullList({ batch: 500 })
  const scoresRes = await runBatched(scores, 10, (item) => pb.collection('scores').delete(item.id))
  console.log(`Deleted scores: ${scoresRes.ok} ok, ${scoresRes.failed} failed`)

  const mentors = await pb.collection('mentors').getFullList({ batch: 500 })
  const mentorsRes = await runBatched(mentors, 10, (item) => pb.collection('mentors').delete(item.id))
  console.log(`Deleted old mentors: ${mentorsRes.ok} ok, ${mentorsRes.failed} failed`)

  const teams = await pb.collection('teams').getFullList({ batch: 500 })
  const teamsRes = await runBatched(teams, 10, (team) =>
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
  console.log(`Reset teams: ${teamsRes.ok} ok, ${teamsRes.failed} failed`)

  const oldRooms = await pb.collection('rooms').getFullList({ batch: 200 })
  const oldRoomsRes = await runBatched(oldRooms, 10, (room) => pb.collection('rooms').delete(room.id))
  console.log(`Deleted old rooms: ${oldRoomsRes.ok} ok, ${oldRoomsRes.failed} failed`)

  const createdRooms = []
  for (const room of REAL_ROOMS) {
    const rec = await pb.collection('rooms').create({
      ...room,
      used_size_2: 0,
      used_size_3: 0,
      used_size_4: 0,
      is_closed: false,
    })
    createdRooms.push(rec)
  }

  console.log(`Created ${createdRooms.length} real rooms:`)
  for (const r of createdRooms) {
    console.log(`  - ${r.name} (Floor ${r.floor}): S2=${r.cap_size_2} S3=${r.cap_size_3} S4=${r.cap_size_4}`)
  }
}

main().catch((err) => {
  console.error('Replace rooms failed:', {
    status: err?.status,
    message: err?.message,
    response: err?.response,
    originalError: err?.originalError,
  })
  process.exit(1)
})
