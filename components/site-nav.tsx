'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Upload, LayoutDashboard, BarChart3, Lightbulb, Zap, type LucideIcon } from 'lucide-react'

const iconMap: Record<string, LucideIcon> = {
  Home,
  Upload,
  LayoutDashboard,
  BarChart3,
  Lightbulb,
  Zap,
}

type NavigationItem = {
  href: string
  label: string
  icon?: string
}

export function SiteNav({ items }: { items: NavigationItem[] }) {
  const pathname = usePathname()

  return (
    <nav className="flex w-full items-center justify-end gap-1 overflow-hidden text-sm md:w-auto md:gap-1">
      {items.map((item) => {
        const isActive = pathname === item.href
        const Icon = item.icon ? iconMap[item.icon] : null

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={`nav-link-hover flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 transition-all duration-200 ${
              isActive
                ? 'nav-active-indicator bg-white/[0.06] text-white'
                : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
            }`}
          >
            {Icon && (
              <Icon
                className={`size-3.5 ${
                  isActive ? 'text-indigo-400' : 'text-slate-500'
                }`}
              />
            )}
            <span className="hidden md:inline">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}