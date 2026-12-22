import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import pb from './lib/pb'
import BroadcastBanner from './components/BroadcastBanner'
import Navbar from './components/Navbar'
import DeskPage from './pages/DeskPage'
import RoomsPage from './pages/RoomsPage'
import ScanPage from './pages/ScanPage'
import FoodPage from './pages/FoodPage'
import PassPage from './pages/PassPage'
import BroadcastsPage from './pages/BroadcastsPage'
import MentorPage from './pages/MentorPage'
import AdminPage from './pages/AdminPage'

function AppLayout() {
  const { pathname } = useLocation()
  const isIsolatedRoute =
    pathname.startsWith('/mentor') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/food') ||
    pathname.startsWith('/pass')
  const [announcements, setAnnouncements] = useState([])
  const [announcementsLoading, setAnnouncementsLoading] = useState(true)
  const [announcementsError, setAnnouncementsError] = useState('')
  const [dismissedKeys, setDismissedKeys] = useState([])

  const fetchAnnouncements = useCallback(async () => {
    setAnnouncementsError('')
    try {
      const result = await pb.collection('announcements').getFullList({
        batch: 200,
        sort: '-created',
      })
      setAnnouncements(result)
    } catch (err) {
      setAnnouncementsError(err?.message || 'Unable to load announcements from PocketBase.')
    } finally {
      setAnnouncementsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAnnouncements()
    let active = true

    pb.collection('announcements')
      .subscribe('*', () => {
        if (active) {
          fetchAnnouncements()
        }
      })
      .catch(() => {})

    return () => {
      active = false
      pb.collection('announcements').unsubscribe('*').catch(() => {})
    }
  }, [fetchAnnouncements])

  const latestActive = announcements.find((item) => Boolean(item.active)) || null
  const activeCount = announcements.filter((item) => Boolean(item.active)).length

  const handleDismissBanner = useCallback((key) => {
    setDismissedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]))
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F0E6] text-[#1C1917]">
      <BroadcastBanner
        announcement={latestActive}
        dismissedKeys={dismissedKeys}
        onDismiss={handleDismissBanner}
      />
      {!isIsolatedRoute && <Navbar activeAnnouncementsCount={activeCount} />}
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Navigate to="/desk" replace />} />
          <Route path="/desk" element={<DeskPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/food" element={<FoodPage />} />
          <Route path="/pass/:token" element={<PassPage />} />
          <Route
            path="/broadcasts"
            element={
              <BroadcastsPage
                announcements={announcements}
                loading={announcementsLoading}
                error={announcementsError}
                onRefresh={fetchAnnouncements}
              />
            }
          />
          <Route path="/mentor" element={<MentorPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/desk" replace />} />
        </Routes>
      </main>
      <footer className="border-t border-[#DDD4C4] bg-[#F5F0E6] py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 text-xs text-[#6B6258] sm:px-6">
          <span className="font-medium text-[#1C1917]">TECHNOVA 2027</span>
          <span>Operations Console</span>
        </div>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  )
}
