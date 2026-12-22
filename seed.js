import PocketBase from 'pocketbase'

const pb = new PocketBase(process.env.PB_URL || 'http://127.0.0.1:8090')
pb.autoCancellation(false)

const realRooms = [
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
  'Dr. Rohan Kulkarni', 'Meera Deshmukh',
  'Anirudh Iyer', 'Prof. Snehal Patil',
  'Vikram Chatterjee', 'Nisha Verma',
  'Dr. Amitav Sen', 'Priyanka Nair',
  'Karanveer Singh', 'Prof. Divya Menon',
  'Saurabh Joshi', 'Aditi Kulkarni',
  'Dr. Manish Gupta', 'Ritu Malhotra',
]

async function seed() {
  const existingRooms = await pb.collection('rooms').getFullList({ batch: 200 })
  const roomNames = new Set(existingRooms.map((r) => r.name))
  let roomsCreated = 0

  for (const room of realRooms) {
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
      leader_phone: '+91 9820592887',
      team_size: size,
      checked_in: false,
      qr_token: '',
      brunch_claimed: false,
      dinner_claimed: false,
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
