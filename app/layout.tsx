import type { Metadata } from 'next'
import Link from 'next/link'
import { Inter } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { SiteNav } from '@/components/site-nav'
import { AuthNav } from '@/components/auth-nav'
import { Toaster } from '@/components/ui/toaster'
import { Cloud } from 'lucide-react'

const inter = Inter({ subsets: ['latin'], display: 'swap' })

const navigationItems = [
  { href: '/', label: 'Home', icon: 'Home' },
  { href: '/upload', label: 'Upload', icon: 'Upload' },
  { href: '/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' },
  { href: '/analytics', label: 'Analytics', icon: 'BarChart3' },
  { href: '/recommendations', label: 'Recommendations', icon: 'Lightbulb' },
  { href: '/automation', label: 'Automation', icon: 'Zap' },
]

export const metadata: Metadata = {
  title: 'CloudBuddy - AWS Cost Optimization',
  description: 'CloudBuddy: AI-powered AWS cost optimization and carbon footprint analysis. Analyze your CUR reports and get smart recommendations to reduce costs and environmental impact.',
  generator: 'v0.app',
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-background text-foreground antialiased`}>
        <div className="min-h-screen bg-background text-foreground">
          <header className="glass-header sticky top-0 z-50">
            <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
              <Link href="/" className="flex items-center gap-2.5 group">
                <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 shadow-lg shadow-indigo-500/25 transition-shadow group-hover:shadow-indigo-500/40">
                  <Cloud className="size-4.5 text-white" />
                </div>
                <span className="text-sm font-semibold tracking-[0.2em] uppercase bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                  CloudBuddy
                </span>
              </Link>
              <div className="flex items-center gap-4 md:gap-6">
                <SiteNav items={navigationItems} />
                <div className="h-5 w-px bg-gradient-to-b from-transparent via-indigo-500/40 to-transparent hidden md:block" />
                <AuthNav />
              </div>
            </div>
          </header>

          <div className="page-enter">{children}</div>
        </div>
        <Toaster />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

