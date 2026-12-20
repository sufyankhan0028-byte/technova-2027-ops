import PocketBase from 'pocketbase'

const pb = new PocketBase(process.env.PB_URL || 'http://127.0.0.1:8090')
pb.autoCancellation(false)

const dummyRooms = [
  { name: 'Room 101', floor: '1st Floor', cap_size_2: 3, cap_size_3: 3, cap_size_4: 4 },
  { name: 'Room 102', floor: '1st Floor', cap_size_2: 2, cap_size_3: 4, cap_size_4: 4 },
  { name: 'Room 201', floor: '2nd Floor', cap_size_2: 4, cap_size_3: 3, cap_size_4: 3 },
  { name: 'Room 202', floor: '2nd Floor', cap_size_2: 2, cap_size_3: 3, cap_size_4: 5 },
  { name: 'Room 203', floor: '2nd Floor', cap_size_2: 3, cap_size_3: 3, cap_size_4: 3 },
  { name: 'Room 301', floor: '3rd Floor', cap_size_2: 2, cap_size_3: 4, cap_size_4: 4 },
  { name: 'Room 302', floor: '3rd Floor', cap_size_2: 3, cap_size_3: 2, cap_size_4: 5 },
  { name: 'Room 303', floor: '3rd Floor', cap_size_2: 4, cap_size_3: 4, cap_size_4: 2 },
  { name: 'Lab A', floor: '4th Floor', cap_size_2: 2, cap_size_3: 3, cap_size_4: 6 },
  { name: 'Lab B', floor: '4th Floor', cap_size_2: 2, cap_size_3: 3, cap_size_4: 6 },
]

const teamNames = [
  'Code Paglus', 'Byte Builders', 'Neural Nomads', 'Stack Overflowers', 'Pixel Forge',
  'Bug Hunters', 'Zero Latency', 'Alpha Devs', 'Logic Gates', 'Cloud Crew',
  'Data Drifters', 'Quantum Leap', 'Cyber Sentinels', 'Syntax Squad', 'Binary Beasts',
  'Kernel Panic', 'Vector Vision', 'Node Ninjas', 'React Rangers', 'Prompt Pilots',
  'Git Happens', 'Cache Cow', 'API Architects', 'Edge Runners', 'Hash Masters',
  'Loop Legends', 'Tensor Team', 'Edge Pulse', 'Shell Shock', 'Core Dump',
]

const leaders = [
  'Aarav Sharma', 'Zoya Khan', 'Rohan Desai', 'Priya Patel', 'Kabir Shaikh',
  'Ananya Nair', 'Imran Ansari', 'Sneha Verma', 'Vikram Joshi', 'Meera Iyer',
  'Siddharth Rao', 'Fatima Siddiqui', 'Arjun Mehta', 'Neha Kulkarni', 'Aditya Gupta',
  'Sara Sayyed', 'Karan Malhotra', 'Ishita Shah', 'Farhan Qureshi', 'Tanvi Bhat',
  'Nikhil Sawant', 'Aisha Pathan', 'Devika Menon', 'Rahul Yadav', 'Pooja Tiwari',
  'Sameer Mirza', 'Riya Banerjee', 'Harsh Parekh', 'Zainab Ali', 'Manav Chawla',
]

const mentorNames = [
  'Dr. Rajesh Kulkarni', 'Prof. Meenakshi Iyer',
  'Vikramaditya Rao', 'Nandini Deshmukh',
  'Dr. Sameer Joshi', 'Kavita Sharma',
  'Arvind Menon', 'Prof. Farida Khan',
  'Pranav Gokhale', 'Shruti Nair',
  'Dr. Deepak Verma', 'Anjali Malhotra',
  'Raghavendra Bhat', 'Sonal Kulkarni',
  'Dr. Kunal Shah', 'Reema Chatterjee',
  'Nitin Sawant', 'Prof. Pallavi Joshi',
  'Siddhant Kapoor', 'Ayesha Siddiqui',
]

async function seed() {
  const existingRooms = await pb.collection('rooms').getFullList({ batch: 200 })
  const roomNames = new Set(existingRooms.map((r) => r.name))
  let roomsCreated = 0

  for (const room of dummyRooms) {
    if (roomNames.has(room.name)) {
      continue
    }
    await pb.collection('rooms').create({
      ...room,
      used_size_2: 0,
      used_size_3: 0,
      used_size_4: 0,
      is_closed: false,
    })
    roomsCreated += 1
  }

  const existingTeams = await pb.collection('teams').getFullList({ batch: 500 })
  const existingTeamIds = new Set(existingTeams.map((t) => t.team_id))
  let teamsCreated = 0

  for (let i = 0; i < 30; i++) {
    const id = `TN-${String(i + 1).padStart(3, '0')}`
    if (existingTeamIds.has(id)) {
      continue
    }
    const size = [2, 3, 4][i % 3]
    await pb.collection('teams').create({
      team_id: id,
      team_name: teamNames[i],
      leader_name: leaders[i],
      leader_email: `leader${i + 1}@example.com`,
      team_size: size,
      checked_in: false,
      breakfast: false,
      lunch: false,
      snacks: false,
      swag_id: false,
    })
    teamsCreated += 1
  }

  const allRooms = (await pb.collection('rooms').getFullList({ batch: 200 })).sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  )
  const existingMentors = await pb.collection('mentors').getFullList({ batch: 200 })
  const mentorCountByRoom = new Map()
  for (const mentor of existingMentors) {
    mentorCountByRoom.set(
      mentor.assigned_room,
      (mentorCountByRoom.get(mentor.assigned_room) || 0) + 1
    )
  }

  let mentorsCreated = 0
  let nameIndex = 0
  for (const room of allRooms) {
    const currentCount = mentorCountByRoom.get(room.id) || 0
    const needed = Math.max(0, 2 - currentCount)
    for (let j = 0; j < needed; j++) {
      const mentorName =
        mentorNames[nameIndex % mentorNames.length] || `Mentor ${nameIndex + 1}`
      await pb.collection('mentors').create({
        name: mentorName,
        assigned_room: room.id,
        pin: '',
      })
      mentorsCreated += 1
      nameIndex += 1
    }
  }

  console.log(
    `Seed complete: ${roomsCreated} rooms created, ${teamsCreated} teams created, ${mentorsCreated} mentors created.`
  )
}

seed().catch((err) => {
  console.error(err?.response || err?.message || err)
  process.exit(1)
})
