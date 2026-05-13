'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Script from 'next/script'
import { login, signup, googleLogin, isLoggedIn } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ShieldCheck, AlertCircle, Loader2, Cloud } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

export default function LoginPage() {
  const router = useRouter()
  const [isChecking, setIsChecking] = useState(true)

  // Login state
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)

  // Signup state
  const [signupName, setSignupName] = useState('')
  const [signupEmail, setSignupEmail] = useState('')
  const [signupPassword, setSignupPassword] = useState('')
  const [signupConfirm, setSignupConfirm] = useState('')
  const [signupError, setSignupError] = useState('')
  const [signupLoading, setSignupLoading] = useState(false)

  // Google auth state
  const [googleLoading, setGoogleLoading] = useState(false)
  const [googleError, setGoogleError] = useState('')
  const googleBtnRef = useRef<HTMLDivElement>(null)

  const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
  const tokenClientRef = useRef<any>(null)

  // Initialize Google OAuth2 token client after GSI script loads
  const initGoogleClient = useCallback(() => {
    if (typeof window === 'undefined' || !(window as any).google) return
    tokenClientRef.current = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'email profile openid',
      callback: async (tokenResponse: any) => {
        if (tokenResponse.error) {
          setGoogleError('Google sign-in was cancelled')
          setGoogleLoading(false)
          return
        }
        // Use the access token to get user info from Google
        setGoogleError('')
        setGoogleLoading(true)
        try {
          // Get ID token via userinfo endpoint
          const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
          })
          const userInfo = await userInfoRes.json()
          // Sign up / login via our backend using Google user info
          await googleLogin(JSON.stringify({
            access_token: tokenResponse.access_token,
            email: userInfo.email,
            name: userInfo.name,
            sub: userInfo.sub,
          }))
          router.push('/profile')
        } catch (err: any) {
          setGoogleError(err.message || 'Google sign-in failed')
        } finally {
          setGoogleLoading(false)
        }
      },
    })
  }, [GOOGLE_CLIENT_ID, router])

  const handleGoogleClick = useCallback(() => {
    if (tokenClientRef.current) {
      setGoogleLoading(true)
      tokenClientRef.current.requestAccessToken()
    } else {
      setGoogleError('Google sign-in not loaded. Please refresh the page.')
    }
  }, [])

  useEffect(() => {
    if (isLoggedIn()) {
      router.replace('/profile')
      return
    }
    setIsChecking(false)
  }, [router])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginError('')
    setLoginLoading(true)
    try {
      await login(loginEmail, loginPassword)
      router.push('/profile')
    } catch (err: any) {
      setLoginError(err.message || 'Invalid credentials')
    } finally {
      setLoginLoading(false)
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setSignupError('')

    if (signupPassword !== signupConfirm) {
      setSignupError('Passwords do not match')
      return
    }
    if (signupPassword.length < 6) {
      setSignupError('Password must be at least 6 characters')
      return
    }

    setSignupLoading(true)
    try {
      await signup(signupEmail, signupPassword, signupName)
      router.push('/profile')
    } catch (err: any) {
      setSignupError(err.message || 'Signup failed')
    } finally {
      setSignupLoading(false)
    }
  }

  if (isChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0f]">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500" />
          <p className="text-slate-400">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <main className="min-h-screen relative flex items-center justify-center px-4 py-16 overflow-hidden">
      {/* Google Identity Services script */}
      {GOOGLE_CLIENT_ID && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onLoad={() => initGoogleClient()}
        />
      )}
      {/* Vibrant Cloud Background - Improved */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat z-[-1]"
        style={{
          backgroundImage: `url('https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=2070')`,
          filter: 'brightness(0.85) contrast(1.05) saturate(1.1)'
        }}
      />
      {/* Subtle Tech Grid */}
      <div className="absolute inset-0 bg-[radial-gradient(#60a5fa25_1px,transparent_1px)] bg-[length:60px_60px] z-[-1]" />
      <div className="relative z-10 w-full max-w-md space-y-8">
        {/* Animated Header */}
        <div className="text-center space-y-6">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-cyan-400 to-indigo-600 shadow-2xl shadow-blue-500/50"
          >
            <ShieldCheck className="size-8 text-white" />
          </motion.div>

          <div className="space-y-3">
            <motion.h1
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="text-4xl font-semibold tracking-tight text-white"
            >
              Welcome to{' '}
              <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
                CloudBuddy
              </span>
            </motion.h1>
            <motion.p
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="text-slate-200 text-lg"
            >
              Intelligent AWS cost optimization &amp; credential management
            </motion.p>
          </div>
        </div>

        {/* Main Card */}
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <Card className="border-white/10 bg-[#111118]/95 backdrop-blur-2xl shadow-2xl">
            <CardHeader className="pb-4">
              <Tabs defaultValue="login" className="w-full">
                <TabsList className="grid w-full grid-cols-2 bg-slate-950/90">
                  <TabsTrigger
                    value="login"
                    className="data-[state=active]:bg-blue-600 data-[state=active]:text-white"
                  >
                    Sign In
                  </TabsTrigger>
                  <TabsTrigger
                    value="signup"
                    className="data-[state=active]:bg-blue-600 data-[state=active]:text-white"
                  >
                    Create Account
                  </TabsTrigger>
                </TabsList>

                {/* Login Tab */}
                <TabsContent value="login" className="mt-6">
                  <form onSubmit={handleLogin}>
                    <CardContent className="space-y-5">
                      <div className="space-y-2">
                        <Label htmlFor="login-email">Email Address</Label>
                        <Input
                          id="login-email"
                          type="email"
                          placeholder="you@company.com"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          className="bg-slate-950 border-slate-700 focus:border-blue-500 h-12"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="login-password">Password</Label>
                        <Input
                          id="login-password"
                          type="password"
                          placeholder="••••••••"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          className="bg-slate-950 border-slate-700 focus:border-blue-500 h-12"
                        />
                      </div>

                      {loginError && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                          <AlertCircle className="size-4" />
                          {loginError}
                        </div>
                      )}

                      <Button
                        type="submit"
                        disabled={loginLoading}
                        className="w-full h-12 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-base font-medium shadow-lg shadow-blue-500/30"
                      >
                        {loginLoading ? (
                          <>
                            <Loader2 className="mr-2 size-5 animate-spin" />
                            Signing in...
                          </>
                        ) : (
                          'Sign In'
                        )}
                      </Button>

                      {/* OR Divider */}
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-slate-700" />
                        </div>
                        <div className="relative flex justify-center text-xs">
                          <span className="bg-[#111118] px-3 text-slate-500 uppercase tracking-wider">or continue with</span>
                        </div>
                      </div>

                      {/* Google Sign-In Button */}
                      <button
                        type="button"
                        disabled={googleLoading}
                        onClick={handleGoogleClick}
                        className="w-full h-12 flex items-center justify-center gap-3 rounded-lg border border-slate-700 bg-slate-950 text-sm font-medium text-slate-200 transition-all duration-200 hover:bg-slate-900 hover:border-slate-600 disabled:opacity-50"
                      >
                        {googleLoading ? (
                          <>
                            <Loader2 className="size-5 animate-spin" />
                            Signing in...
                          </>
                        ) : (
                          <>
                            <svg className="size-5" viewBox="0 0 24 24">
                              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                            </svg>
                            Sign in with Google
                          </>
                        )}
                      </button>

                      {googleError && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                          <AlertCircle className="size-4" />
                          {googleError}
                        </div>
                      )}
                    </CardContent>
                  </form>
                </TabsContent>

                {/* Signup Tab */}
                <TabsContent value="signup" className="mt-6">
                  <form onSubmit={handleSignup}>
                    <CardContent className="space-y-5">
                      {/* ... (same signup fields as before) ... */}
                      <div className="space-y-2">
                        <Label htmlFor="signup-name">Full Name</Label>
                        <Input
                          id="signup-name"
                          type="text"
                          placeholder="John Doe"
                          required
                          value={signupName}
                          onChange={(e) => setSignupName(e.target.value)}
                          className="bg-slate-950 border-slate-700 focus:border-blue-500 h-12"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signup-email">Email Address</Label>
                        <Input
                          id="signup-email"
                          type="email"
                          placeholder="you@company.com"
                          required
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          className="bg-slate-950 border-slate-700 focus:border-blue-500 h-12"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="signup-password">Password</Label>
                          <Input
                            id="signup-password"
                            type="password"
                            placeholder="Min 6 chars"
                            required
                            value={signupPassword}
                            onChange={(e) => setSignupPassword(e.target.value)}
                            className="bg-slate-950 border-slate-700 focus:border-blue-500 h-12"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="signup-confirm">Confirm</Label>
                          <Input
                            id="signup-confirm"
                            type="password"
                            placeholder="••••••••"
                            required
                            value={signupConfirm}
                            onChange={(e) => setSignupConfirm(e.target.value)}
                            className="bg-slate-950 border-slate-700 focus:border-blue-500 h-12"
                          />
                        </div>
                      </div>

                      {signupError && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                          <AlertCircle className="size-4" />
                          {signupError}
                        </div>
                      )}

                      <Button
                        type="submit"
                        disabled={signupLoading}
                        className="w-full h-12 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-base font-medium shadow-lg shadow-blue-500/30"
                      >
                        {signupLoading ? (
                          <>
                            <Loader2 className="mr-2 size-5 animate-spin" />
                            Creating account...
                          </>
                        ) : (
                          'Create Account'
                        )}
                      </Button>

                      {/* OR Divider */}
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-slate-700" />
                        </div>
                        <div className="relative flex justify-center text-xs">
                          <span className="bg-[#111118] px-3 text-slate-500 uppercase tracking-wider">or continue with</span>
                        </div>
                      </div>

                      {/* Google Sign-Up Button */}
                      <button
                        type="button"
                        disabled={googleLoading}
                        onClick={handleGoogleClick}
                        className="w-full h-12 flex items-center justify-center gap-3 rounded-lg border border-slate-700 bg-slate-950 text-sm font-medium text-slate-200 transition-all duration-200 hover:bg-slate-900 hover:border-slate-600 disabled:opacity-50"
                      >
                        {googleLoading ? (
                          <>
                            <Loader2 className="size-5 animate-spin" />
                            Creating account...
                          </>
                        ) : (
                          <>
                            <svg className="size-5" viewBox="0 0 24 24">
                              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                            </svg>
                            Sign up with Google
                          </>
                        )}
                      </button>

                      {googleError && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                          <AlertCircle className="size-4" />
                          {googleError}
                        </div>
                      )}
                    </CardContent>
                  </form>
                </TabsContent>
              </Tabs>
            </CardHeader>
          </Card>
        </motion.div>

        <p className="text-center text-xs text-slate-400">
          🔒 Your data is encrypted and stored locally
        </p>
      </div>
    </main>
  )
}