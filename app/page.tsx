'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileUp, LineChart, ShieldCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { isLoggedIn } from '@/lib/auth'

export default function Home() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(true)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
    // Check auth on client side only
    if (!isLoggedIn()) {
      router.replace('/intro')
      return
    }
    setIsLoading(false)
  }, [])

  if (isLoading) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="text-secondary">Loading...</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-background">
      <section className="mx-auto grid max-w-[1280px] gap-12 px-4 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8 lg:py-24">
        <div className="space-y-8 text-left">
          <div className="space-y-4">
            <p className="text-sm font-medium tracking-[0.28em] text-secondary uppercase">
              AWS cost intelligence
            </p>
            <h1 className="max-w-2xl text-5xl leading-tight text-white sm:text-6xl lg:text-7xl">
              AWS Cost Intelligence
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-secondary sm:text-xl">
              Identify waste, reduce spend, track carbon efficiency across your infrastructure.
            </p>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row">
            <Button asChild className="bg-gradient-to-b from-[#3b82f6] to-[#2563eb] px-6 text-white hover:from-[#60a5fa] hover:to-[#2563eb]">
              <Link href="/analytics">
                <LineChart className="size-4" />
                View Real AWS Analytics
              </Link>
            </Button>
            <Button asChild className="bg-gradient-to-b from-[#6366f1] to-[#4f46e5] px-6 text-white hover:from-[#7074f4] hover:to-[#4f46e5]">
              <Link href="/upload">
                <FileUp className="size-4" />
                Upload CUR Report
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-border px-6 text-secondary hover:text-white">
              <Link href="/profile">
                <ShieldCheck className="size-4" />
                Setup AWS Credentials
              </Link>
            </Button>
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-400" />
              Security-first analysis
            </div>
            <div className="flex items-center gap-2">
              <LineChart className="size-4 text-indigo-400" />
              Daily spend tracking
            </div>
          </div>

          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            Built for fast review of finance, engineering, and sustainability metrics in one place.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-6 shadow-[0_1px_3px_rgba(0,0,0,0.4)]">
          <div className="mb-5 flex items-center justify-between border-b border-border pb-4">
            <div>
              <p className="text-sm text-muted-foreground">Preview</p>
              <p className="text-base font-semibold text-white">Cost signal overview</p>
            </div>
            <div className="rounded-lg border border-border bg-[#0d0d14] px-3 py-2 text-xs text-secondary">
              Last 30 days
            </div>
          </div>

          <svg viewBox="0 0 640 420" className="h-auto w-full" role="img" aria-label="Dashboard preview chart">
            <rect x="0" y="0" width="640" height="420" rx="16" fill="#0d0d14" />
            <rect x="28" y="28" width="584" height="364" rx="12" fill="#111118" stroke="#1e1e2e" />

            <line x1="68" y1="318" x2="572" y2="318" stroke="#1e1e2e" strokeWidth="1" />
            <line x1="68" y1="252" x2="572" y2="252" stroke="#1e1e2e" strokeWidth="1" />
            <line x1="68" y1="186" x2="572" y2="186" stroke="#1e1e2e" strokeWidth="1" />

            <path
              d="M68 286 L132 272 L196 245 L260 238 L324 220 L388 226 L452 198 L516 182 L572 164"
              fill="none"
              stroke="#6366f1"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M68 300 L132 296 L196 286 L260 280 L324 268 L388 262 L452 258 L516 252 L572 244"
              fill="none"
              stroke="#10b981"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M68 326 L132 324 L196 320 L260 316 L324 312 L388 309 L452 303 L516 298 L572 294"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            <rect x="68" y="86" width="180" height="52" rx="10" fill="#0d0d14" stroke="#1e1e2e" />
            <text x="88" y="110" fill="#94a3b8" fontSize="14">Total spend</text>
            <text x="88" y="128" fill="#f1f5f9" fontSize="20" fontWeight="600">$84,420</text>

            <rect x="268" y="86" width="148" height="52" rx="10" fill="#0d0d14" stroke="#1e1e2e" />
            <text x="288" y="110" fill="#94a3b8" fontSize="14">Savings</text>
            <text x="288" y="128" fill="#10b981" fontSize="20" fontWeight="600">$12,880</text>

            <rect x="436" y="86" width="136" height="52" rx="10" fill="#0d0d14" stroke="#1e1e2e" />
            <text x="456" y="110" fill="#94a3b8" fontSize="14">Resources</text>
            <text x="456" y="128" fill="#f1f5f9" fontSize="20" fontWeight="600">1,248</text>

            <circle cx="572" cy="164" r="6" fill="#6366f1" />
            <circle cx="572" cy="244" r="6" fill="#10b981" />
            <circle cx="572" cy="294" r="6" fill="#f59e0b" />
          </svg>
        </div>
      </section>
    </main>
  )
}