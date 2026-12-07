import { useState } from 'react'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import {
  LayoutDashboard,
  Files,
  Search,
  MessageSquare,
  BookOpenText,
  GitCompare,
  Braces,
  History,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Upload,
} from 'lucide-react'
import { useTheme } from '../hooks/useTheme'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { BrandMark } from './BrandMark'
import { Button } from './ui/Button'
import { cn } from '../utils/cn'

const navGroups = [
  {
    label: 'Workspace',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Documents', href: '/documents', icon: Files },
      { name: 'Chat', href: '/chat', icon: MessageSquare },
      { name: 'History', href: '/history', icon: History },
    ],
  },
  {
    label: 'Analysis',
    items: [
      { name: 'Search', href: '/search', icon: Search },
      { name: 'Summarize', href: '/summarize', icon: BookOpenText },
      { name: 'Compare', href: '/compare', icon: GitCompare },
      { name: 'Extract', href: '/extract', icon: Braces },
    ],
  },
]

const routeTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/documents': 'Documents',
  '/chat': 'Chat',
  '/history': 'History',
  '/search': 'Search',
  '/summarize': 'Summarize',
  '/compare': 'Compare',
  '/extract': 'Extract',
}

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { user, logout } = useAuthStore()
  const { theme, toggleTheme } = useTheme()
  const isMobile = useMediaQuery('(max-width: 1023px)')
  const navigate = useNavigate()
  const location = useLocation()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const currentTitle = routeTitles[location.pathname] || 'Workspace'
  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : 'U'

  return (
    <div className="min-h-screen bg-background flex text-foreground">
      {/* Mobile sidebar backdrop */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-50 h-screen w-60 flex-shrink-0 bg-sidebar border-r border-border flex flex-col transition-transform duration-200 ease-unslop lg:translate-x-0',
          isMobile ? (sidebarOpen ? 'translate-x-0' : '-translate-x-full') : 'translate-x-0'
        )}
      >
        {/* Brand header */}
        <div className="h-14 px-4 border-b border-border flex items-center justify-between flex-shrink-0">
          <NavLink to="/dashboard" onClick={() => setSidebarOpen(false)}>
            <BrandMark />
          </NavLink>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-muted-foreground hover:bg-raised hover:text-foreground transition-colors"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
          {navGroups.map((group, groupIndex) => (
            <div key={group.label} className={groupIndex > 0 ? 'mt-6' : ''}>
              <p className="px-2.5 mb-2 text-xs font-medium text-muted-foreground">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.name}
                    to={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ease-unslop',
                        isActive
                          ? 'bg-card text-foreground border border-border shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                          : 'text-secondary-text border border-transparent hover:bg-raised/70 hover:text-foreground'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon
                          className={cn(
                            'h-4 w-4 flex-shrink-0 transition-colors duration-150',
                            isActive
                              ? 'text-accent-ink'
                              : 'text-muted-foreground group-hover:text-foreground'
                          )}
                          strokeWidth={1.5}
                        />
                        <span className="truncate">{item.name}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* User footer */}
        <div className="p-3 border-t border-border space-y-2 flex-shrink-0">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md border border-border bg-card font-mono text-xs font-medium text-foreground">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">
                {user?.email || 'Account'}
              </p>
              <p className="text-[11px] text-muted-foreground">Signed in</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 h-8 px-2.5 rounded-lg text-xs font-medium text-secondary-text hover:bg-raised hover:text-foreground transition-colors duration-150 ease-unslop"
          >
            <LogOut className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-14 bg-background border-b border-border flex items-center justify-between px-4 sm:px-6 lg:px-8 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden -ml-1.5 p-2 rounded-lg text-secondary-text hover:bg-raised hover:text-foreground transition-colors"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <span className="text-sm font-medium text-foreground truncate">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/documents')}
              className="hidden sm:inline-flex"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
              Upload PDF
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="h-8 w-8"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.5} />
              )}
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

