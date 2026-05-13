'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { isLoggedIn, getStoredUser, logout, type AuthUser } from '@/lib/auth'
import { LogIn, User, LogOut } from 'lucide-react'

export function AuthNav() {
  const pathname = usePathname()
  const router = useRouter()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    // Check auth state on client side only after mount
    if (isLoggedIn()) {
      setUser(getStoredUser())
    } else {
      setUser(null)
    }
    setMounted(true)
  }, [])

  useEffect(() => {
    // Re-check user on route change
    if (mounted && isLoggedIn()) {
      setUser(getStoredUser())
    } else if (mounted) {
      setUser(null)
    }
  }, [pathname, mounted]) // re-check on route change

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/profile"
          className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-all duration-200 ${
            pathname === '/profile'
              ? 'bg-indigo-500/10 text-white ring-1 ring-indigo-500/30'
              : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
          }`}
        >
          <div className="flex size-6 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-400">
            <User className="size-3 text-white" />
          </div>
          <span className="hidden md:inline font-medium">{user.name}</span>
        </Link>
        <button
          onClick={() => {
            logout()
            setUser(null)
            router.push('/login')
          }}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-slate-500 transition-all duration-200 hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut className="size-3.5" />
          <span className="hidden md:inline">Logout</span>
        </button>
      </div>
    )
  }

  return (
    <Link
      href="/login"
      className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-all duration-200 ${
        pathname === '/login'
          ? 'bg-indigo-500/10 text-white ring-1 ring-indigo-500/30'
          : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
      }`}
    >
      <LogIn className="size-3.5" />
      <span className="hidden md:inline">Login</span>
    </Link>
  )
}
