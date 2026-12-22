import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import PocketBase from 'pocketbase'

const PB_URL = process.env.PB_URL || 'http://127.0.0.1:8090'

const autodateFields = [
  { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
  { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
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
    throw new Error('Both email and password are required to authenticate as superuser.')
  }

  return { email, password }
}

async function ensureCollection(pb, name, fields) {
  try {
    const existing = await pb.collections.getOne(name)
    console.log(`Skipped "${name}" (already exists, id=${existing.id})`)
    return existing
  } catch (err) {
    if (err?.status !== 404) {
      throw err
    }
  }

  const created = await pb.collections.create({
    name,
    type: 'base',
    fields: [...fields, ...autodateFields],
    listRule: '',
    viewRule: '',
    createRule: '',
    updateRule: '',
    deleteRule: '',
  })
  console.log(`Created "${name}" (id=${created.id})`)
  return created
}

async function main() {
  const pb = new PocketBase(PB_URL)
  pb.autoCancellation(false)

  const { email, password } = await resolveCredentials()
  await pb.collection('_superusers').authWithPassword(email, password)
  console.log(`Authenticated as superuser against ${PB_URL}`)

  const rooms = await ensureCollection(pb, 'rooms', [
    { type: 'text', name: 'name', required: true },
    { type: 'text', name: 'floor', required: false },
    { type: 'number', name: 'cap_size_2', required: false },
    { type: 'number', name: 'cap_size_3', required: false },
    { type: 'number', name: 'cap_size_4', required: false },
    { type: 'number', name: 'used_size_2', required: false },
    { type: 'number', name: 'used_size_3', required: false },
    { type: 'number', name: 'used_size_4', required: false },
    { type: 'bool', name: 'is_closed', required: false },
  ])

  const teams = await ensureCollection(pb, 'teams', [
    { type: 'text', name: 'team_id', required: true },
    { type: 'text', name: 'team_name', required: true },
    { type: 'text', name: 'leader_name', required: true },
    { type: 'email', name: 'leader_email', required: false },
    { type: 'text', name: 'leader_phone', required: false },
    { type: 'number', name: 'team_size', required: false },
    { type: 'bool', name: 'checked_in', required: false },
    { type: 'date', name: 'checked_in_at', required: false },
    {
      type: 'relation',
      name: 'assigned_room',
      required: false,
      collectionId: rooms.id,
      maxSelect: 1,
      minSelect: 0,
      cascadeDelete: false,
    },
    { type: 'text', name: 'seat_label', required: false },
    { type: 'text', name: 'qr_token', required: false },
    { type: 'bool', name: 'brunch_claimed', required: false },
    { type: 'bool', name: 'dinner_claimed', required: false },
    { type: 'bool', name: 'breakfast', required: false },
    { type: 'bool', name: 'lunch', required: false },
    { type: 'bool', name: 'snacks', required: false },
    { type: 'bool', name: 'swag_id', required: false },
  ])

  await ensureCollection(pb, 'scores', [
    {
      type: 'relation',
      name: 'team',
      required: true,
      collectionId: teams.id,
      maxSelect: 1,
      minSelect: 0,
      cascadeDelete: false,
    },
    {
      type: 'relation',
      name: 'room',
      required: false,
      collectionId: rooms.id,
      maxSelect: 1,
      minSelect: 0,
      cascadeDelete: false,
    },
    { type: 'text', name: 'mentor_name', required: true },
    { type: 'text', name: 'mentor_pin', required: true },
    { type: 'number', name: 'mvp_quality', required: false },
    { type: 'number', name: 'innovation', required: false },
    { type: 'number', name: 'technical_execution', required: false },
    { type: 'number', name: 'problem_clarity', required: false },
    { type: 'number', name: 'market_feasibility', required: false },
    { type: 'number', name: 'revenue_potential', required: false },
    { type: 'number', name: 'presentation', required: false },
    { type: 'number', name: 'raw_total', required: false },
    { type: 'text', name: 'notes', required: false },
  ])

  await ensureCollection(pb, 'tickets', [
    { type: 'text', name: 'room_name', required: true },
    { type: 'text', name: 'seat_label', required: false },
    {
      type: 'select',
      name: 'category',
      required: false,
      values: ['Wi-Fi', 'Power Strip', 'Adapter', 'Other'],
      maxSelect: 1,
    },
    { type: 'text', name: 'description', required: true },
    {
      type: 'select',
      name: 'status',
      required: false,
      values: ['Open', 'In Progress', 'Resolved'],
      maxSelect: 1,
    },
    { type: 'text', name: 'reported_by', required: false },
  ])

  await ensureCollection(pb, 'announcements', [
    { type: 'text', name: 'message', required: true },
    { type: 'bool', name: 'active', required: false },
  ])

  await ensureCollection(pb, 'mentors', [
    { type: 'text', name: 'name', required: true },
    {
      type: 'relation',
      name: 'assigned_room',
      required: true,
      collectionId: rooms.id,
      maxSelect: 1,
      minSelect: 0,
      cascadeDelete: false,
    },
    { type: 'text', name: 'pin', required: false },
  ])

  if (existsSync('seed.js')) {
    console.log('Running seed.js...')
    const result = spawnSync(process.execPath, ['seed.js'], { stdio: 'inherit' })
    if (result.status !== 0) {
      throw new Error(`seed.js exited with code ${result.status}`)
    }
  } else {
    console.log('seed.js not found in root folder, skipping seeding.')
  }

  console.log('PocketBase setup complete.')
}

main().catch((err) => {
  console.error('Setup failed:', {
    status: err?.status,
    message: err?.message,
    response: err?.response,
    originalError: err?.originalError,
  })
  process.exit(1)
})
