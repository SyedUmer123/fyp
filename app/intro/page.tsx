'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion'
import {
  Cloud,
  ArrowRight,
  Sparkles,
  BarChart3,
  Shield,
  Leaf,
  Zap,
  TrendingDown,
  ChevronDown,
} from 'lucide-react'
import { isLoggedIn } from '@/lib/auth'

/* ─── Floating particle component ─── */
function FloatingParticle({ delay, duration, x, y, size }: {
  delay: number; duration: number; x: number; y: number; size: number
}) {
  return (
    <motion.div
      className="absolute rounded-full"
      style={{
        width: size,
        height: size,
        left: `${x}%`,
        top: `${y}%`,
        background: `radial-gradient(circle, rgba(99,102,241,0.35) 0%, rgba(56,189,248,0.15) 60%, transparent 100%)`,
      }}
      animate={{
        y: [0, -40, 0],
        x: [0, 15, -10, 0],
        opacity: [0.2, 0.6, 0.2],
        scale: [1, 1.3, 1],
      }}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
    />
  )
}

/* ─── Typewriter hook ─── */
function useTypewriter(text: string, speed = 50, startDelay = 800) {
  const [displayed, setDisplayed] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    let i = 0
    const timeout = setTimeout(() => {
      const interval = setInterval(() => {
        if (i < text.length) {
          setDisplayed(text.slice(0, i + 1))
          i++
        } else {
          clearInterval(interval)
          setDone(true)
        }
      }, speed)
      return () => clearInterval(interval)
    }, startDelay)
    return () => clearTimeout(timeout)
  }, [text, speed, startDelay])

  return { displayed, done }
}

/* ─── Feature card ─── */
function FeatureCard({
  icon: Icon,
  title,
  description,
  gradient,
  index,
}: {
  icon: any
  title: string
  description: string
  gradient: string
  index: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.6, delay: index * 0.12 }}
      whileHover={{ y: -6, scale: 1.02 }}
      className="group relative rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-xl p-4 transition-all duration-300 hover:border-indigo-500/30 hover:bg-white/[0.04]"
    >
      {/* Top glow line */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

      <div
        className={`mb-3 inline-flex rounded-xl p-2.5 ${gradient}`}
      >
        <Icon className="size-4 text-white" />
      </div>
      <h3 className="mb-1.5 text-base font-semibold text-white">{title}</h3>
      <p className="text-xs leading-relaxed text-slate-400">{description}</p>
    </motion.div>
  )
}

/* ─── Stat counter ─── */
function AnimatedStat({ value, suffix, label, index }: {
  value: number; suffix: string; label: string; index: number
}) {
  const [count, setCount] = useState(0)
  const [hasStarted, setHasStarted] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasStarted) {
          setHasStarted(true)
        }
      },
      { threshold: 0.3 }
    )
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [hasStarted])

  useEffect(() => {
    if (!hasStarted) return
    let start = 0
    const step = Math.ceil(value / 40)
    const interval = setInterval(() => {
      start += step
      if (start >= value) {
        setCount(value)
        clearInterval(interval)
      } else {
        setCount(start)
      }
    }, 30)
    return () => clearInterval(interval)
  }, [hasStarted, value])

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.8 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: index * 0.15 }}
      className="text-center"
    >
      <div className="text-4xl font-bold bg-gradient-to-r from-indigo-400 via-cyan-400 to-blue-400 bg-clip-text text-transparent md:text-5xl">
        {count}{suffix}
      </div>
      <div className="mt-2 text-sm text-slate-400">{label}</div>
    </motion.div>
  )
}

/* ═══════════════════ MAIN INTRO PAGE ═══════════════════ */
export default function IntroPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const { scrollYProgress } = useScroll()
  const heroOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0])
  const heroScale = useTransform(scrollYProgress, [0, 0.25], [1, 0.95])

  const tagline = 'Optimize Costs. Reduce Carbon. Scale Smarter.'
  const { displayed, done } = useTypewriter(tagline, 40, 1200)

  useEffect(() => {
    setMounted(true)
    if (isLoggedIn()) {
      router.replace('/')
    }
  }, [router])

  if (!mounted) return null

  const particles = [
    { delay: 0, duration: 6, x: 10, y: 20, size: 6 },
    { delay: 1.2, duration: 8, x: 85, y: 15, size: 4 },
    { delay: 0.5, duration: 7, x: 70, y: 60, size: 8 },
    { delay: 2, duration: 5, x: 25, y: 75, size: 5 },
    { delay: 1.5, duration: 9, x: 55, y: 30, size: 3 },
    { delay: 0.8, duration: 6.5, x: 40, y: 85, size: 7 },
    { delay: 3, duration: 7.5, x: 92, y: 50, size: 4 },
    { delay: 0.3, duration: 8.5, x: 15, y: 45, size: 5 },
  ]

  const features = [
    {
      icon: BarChart3,
      title: 'Real-Time Cost Analytics',
      description:
        'Visualize your AWS spending across services, regions, and time with interactive charts and instant insights.',
      gradient: 'bg-gradient-to-br from-indigo-600 to-indigo-800',
    },
    {
      icon: TrendingDown,
      title: 'Smart Recommendations',
      description:
        'Get 15+ actionable optimization suggestions with savings estimates, risk levels, and step-by-step guides.',
      gradient: 'bg-gradient-to-br from-cyan-600 to-cyan-800',
    },
    {
      icon: Leaf,
      title: 'Carbon Footprint Tracking',
      description:
        'Monitor your Green Score (0-100) and track the environmental impact of your cloud infrastructure.',
      gradient: 'bg-gradient-to-br from-emerald-600 to-emerald-800',
    },
    {
      icon: Sparkles,
      title: 'Predictive Forecasting',
      description:
        'ML-powered 30-day cost forecasts with confidence levels to help you plan budgets proactively.',
      gradient: 'bg-gradient-to-br from-violet-600 to-violet-800',
    },
  ]

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#06060b]">
      {/* ─── Background effects ─── */}
      <div className="pointer-events-none fixed inset-0 z-0">
        {/* Large gradient orbs */}
        <div className="absolute -left-[300px] -top-[200px] h-[700px] w-[700px] rounded-full bg-indigo-600/[0.07] blur-[120px]" />
        <div className="absolute -right-[250px] top-[30%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.06] blur-[120px]" />
        <div className="absolute -left-[200px] bottom-[10%] h-[500px] w-[500px] rounded-full bg-violet-600/[0.05] blur-[100px]" />

        {/* Dot grid */}
        <div className="absolute inset-0 bg-[radial-gradient(rgba(99,102,241,0.08)_1px,transparent_1px)] bg-[length:48px_48px]" />

        {/* Floating particles */}
        {particles.map((p, i) => (
          <FloatingParticle key={i} {...p} />
        ))}
      </div>

      {/* ═══════════ HERO SECTION ═══════════ */}
      <motion.section
        style={{ opacity: heroOpacity, scale: heroScale }}
        className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6 text-center"
      >
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mb-8"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/[0.08] px-4 py-1.5 text-xs font-medium tracking-wider text-indigo-300 uppercase backdrop-blur-sm">
            <Sparkles className="size-3" />
            Intelligent Cloud Cost Management
          </span>
        </motion.div>

        {/* Main heading */}
        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="max-w-4xl text-5xl font-bold leading-[1.1] tracking-tight text-white sm:text-6xl md:text-7xl lg:text-8xl"
        >
          Your Cloud.{' '}
          <br className="hidden sm:block" />
          <span className="bg-gradient-to-r from-indigo-400 via-cyan-400 to-blue-400 bg-clip-text text-transparent">
            Optimized.
          </span>
        </motion.h1>

        {/* Typewriter tagline */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 1 }}
          className="mt-6 h-8 text-lg text-slate-400 sm:text-xl md:text-2xl"
        >
          <span>{displayed}</span>
          <span
            className={`ml-0.5 inline-block w-[2px] h-6 bg-indigo-400 align-middle ${
              done ? 'animate-pulse' : 'animate-[blink_0.6s_step-end_infinite]'
            }`}
          />
        </motion.div>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.4 }}
          className="mt-6 max-w-2xl text-base leading-relaxed text-slate-500 sm:text-lg"
        >
          CloudBuddy analyzes your AWS infrastructure to uncover hidden savings,
          predict future costs, and track your carbon footprint — all in one
          beautiful dashboard.
        </motion.p>

        {/* CTA Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.8 }}
          className="mt-10 flex flex-col items-center gap-4 sm:flex-row"
        >
          <Link
            href="/login"
            className="group relative inline-flex items-center gap-2.5 overflow-hidden rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 px-8 py-3.5 text-base font-semibold text-white shadow-2xl shadow-indigo-500/30 transition-all duration-300 hover:shadow-indigo-500/50 hover:scale-[1.03]"
          >
            {/* Shimmer effect */}
            <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            <span className="relative flex items-center gap-2.5">
              Get Started Free
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </Link>

          <Link
            href="#features"
            className="flex items-center gap-2 rounded-full border border-white/10 px-6 py-3.5 text-sm font-medium text-slate-400 transition-all duration-300 hover:border-white/20 hover:text-white hover:bg-white/[0.03]"
          >
            Explore Features
            <ChevronDown className="size-4" />
          </Link>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2.5, duration: 0.8 }}
          className="absolute bottom-12 flex flex-col items-center gap-2"
        >
          <span className="text-[10px] uppercase tracking-[0.3em] text-slate-600">
            Scroll
          </span>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ChevronDown className="size-4 text-slate-600" />
          </motion.div>
        </motion.div>
      </motion.section>

      {/* ═══════════ STATS SECTION ═══════════ */}
      <section className="relative z-10 py-20 px-6">
        <div className="mx-auto grid max-w-4xl grid-cols-2 gap-8 md:grid-cols-4">
          <AnimatedStat value={15} suffix="+" label="Optimization Rules" index={0} />
          <AnimatedStat value={40} suffix="%" label="Avg. Cost Savings" index={1} />
          <AnimatedStat value={100} suffix="" label="Green Score Tracking" index={2} />
          <AnimatedStat value={30} suffix="d" label="Cost Forecasting" index={3} />
        </div>
      </section>

      {/* ═══════════ FEATURES SECTION ═══════════ */}
      <section id="features" className="relative z-10 px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mb-16 text-center"
          >
            <span className="mb-4 inline-block text-xs font-medium uppercase tracking-[0.3em] text-indigo-400">
              Why CloudBuddy
            </span>
            <h2 className="text-3xl font-bold text-white sm:text-4xl md:text-5xl">
              Everything you need to{' '}
              <span className="bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                master cloud costs
              </span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-slate-500">
              From real-time analytics to predictive insights — a single platform
              that turns your AWS bills into actionable intelligence.
            </p>
          </motion.div>

          <div className="grid gap-4 grid-cols-4">
            {features.map((f, i) => (
              <FeatureCard key={f.title} {...f} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════ FINAL CTA SECTION ═══════════ */}
      <section className="relative z-10 px-6 py-32">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
          >
            <h2 className="text-3xl font-bold text-white sm:text-4xl md:text-5xl">
              Ready to{' '}
              <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
                take control
              </span>{' '}
              of your cloud?
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-lg text-slate-400">
              Join CloudBuddy and start optimizing your AWS infrastructure in
              minutes. No credit card required.
            </p>

            <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
              <Link
                href="/login"
                className="group relative inline-flex items-center gap-2.5 overflow-hidden rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 px-10 py-4 text-base font-semibold text-white shadow-2xl shadow-indigo-500/30 transition-all duration-300 hover:shadow-indigo-500/50 hover:scale-[1.03]"
              >
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                <span className="relative flex items-center gap-2.5">
                  Create Free Account
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                </span>
              </Link>
              <Link
                href="/login"
                className="flex items-center gap-2 rounded-full border border-white/10 px-8 py-4 text-sm font-medium text-slate-400 transition-all duration-300 hover:border-white/20 hover:text-white"
              >
                Sign In to Dashboard
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── Footer ─── */}
      <footer className="relative z-10 border-t border-white/[0.04] px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 md:flex-row">
          <div className="flex items-center gap-2">
            <div className="flex size-6 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400">
              <Cloud className="size-3 text-white" />
            </div>
            <span className="text-xs font-semibold tracking-[0.15em] uppercase text-slate-500">
              CloudBuddy
            </span>
          </div>
          <p className="text-xs text-slate-600">
            © 2026 CloudBuddy. Built for smarter cloud infrastructure.
          </p>
        </div>
      </footer>

      {/* ─── Custom keyframe for cursor blink ─── */}
      <style jsx global>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }
      `}</style>
    </div>
  )
}
