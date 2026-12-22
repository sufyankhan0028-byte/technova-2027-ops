import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ClipboardCheck, Building2, ScanLine, Megaphone, Menu, X } from 'lucide-react'

const navItems = [
  {
    to: '/desk',
    label: 'Desk',
    description: 'Registration & Meals',
    icon: ClipboardCheck,
  },
  {
    to: '/rooms',
    label: 'Rooms',
    description: 'Live Capacity & Floor View',
    icon: Building2,
  },
  {
    to: '/scan',
    label: 'Scan',
    description: '2-Scan QR Meal Pass',
    icon: ScanLine,
  },
  {
    to: '/broadcasts',
    label: 'Broadcasts',
    description: 'Live Event Updates',
    icon: Megaphone,
    showActiveCount: true,
  },
]

export default function Navbar({ activeAnnouncementsCount = 0 }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDD4C4] bg-[#FAF7F2]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <NavLink
          to="/desk"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-2.5 text-[#1C1917] transition hover:opacity-80"
        >
          <img
            src="/tn-logo.png"
            alt="TECHNOVA 2027"
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span className="text-sm font-semibold tracking-tight text-[#1C1917]">
            TECHNOVA <span className="font-normal text-[#6B6258]">2027</span>
          </span>
        </NavLink>

        <nav aria-label="Primary" className="hidden h-full items-center gap-6 md:flex">
          {navItems.map(({ to, label, icon: Icon, showActiveCount }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                [
                  'inline-flex h-full items-center gap-1.5 border-b-2 px-1 text-sm font-medium transition',
                  isActive
                    ? 'border-[#1C1917] text-[#1C1917]'
                    : 'border-transparent text-[#6B6258] hover:text-[#1C1917]',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              {showActiveCount && activeAnnouncementsCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[#2D5A43] px-1 text-[10px] font-semibold leading-none tabular-nums text-[#FAF7F2]">
                  {activeAnnouncementsCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          className="relative inline-flex items-center justify-center rounded-lg border border-[#DDD4C4] bg-[#FAF7F2] p-2 text-[#1C1917] transition hover:bg-[#EFE9DD] md:hidden"
        >
          {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          {!menuOpen && activeAnnouncementsCount > 0 && (
            <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#2D5A43]" />
          )}
        </button>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile"
          className="border-t border-[#DDD4C4] bg-[#FAF7F2] px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map(({ to, label, description, icon: Icon, showActiveCount }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  [
                    'flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition',
                    isActive
                      ? 'bg-[#1C1917] text-[#FAF7F2]'
                      : 'text-[#1C1917] hover:bg-[#EFE9DD]',
                  ].join(' ')
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium leading-tight">{label}</div>
                        <div
                          className={
                            isActive
                              ? 'truncate text-xs text-[#DDD4C4]'
                              : 'truncate text-xs text-[#6B6258]'
                          }
                        >
                          {description}
                        </div>
                      </div>
                    </div>
                    {showActiveCount && activeAnnouncementsCount > 0 && (
                      <span
                        className={
                          isActive
                            ? 'inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-[#FAF7F2] px-1.5 text-[11px] font-semibold tabular-nums text-[#2D5A43]'
                            : 'inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-[#2D5A43] px-1.5 text-[11px] font-semibold tabular-nums text-[#FAF7F2]'
                        }
                      >
                        {activeAnnouncementsCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  )
}
