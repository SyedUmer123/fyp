'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { isLoggedIn, getStoredUser, type AuthUser } from '@/lib/auth'
import { apiClient, type AWSCredentialsStatus } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  User,
  Key,
  Eye,
  EyeOff,
  Save,
  Trash2,
  Zap,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Calendar,
  Upload,
} from 'lucide-react'

export default function ProfilePage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Auth state
  const [isChecking, setIsChecking] = useState(true)
  const [isMounted, setIsMounted] = useState(false)
  const [user, setUser] = useState<AuthUser | null>(null)

  // Credential form state
  const [accessKey, setAccessKey] = useState('')
  const [secretKey, setSecretKey] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const [credStatus, setCredStatus] = useState<AWSCredentialsStatus | null>(null)
  const [credLoading, setCredLoading] = useState(false)

  // Feedback
  const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [testMsg, setTestMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [testLoading, setTestLoading] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncMsg, setSyncMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    setIsMounted(true)
    if (!isLoggedIn()) {
      router.replace('/login')
      return
    }
    setUser(getStoredUser())
    setIsChecking(false)
    loadCredentialStatus()
  }, [])

  async function loadCredentialStatus() {
    try {
      const status = await apiClient.getCredentialsStatus()
      setCredStatus(status)
    } catch {
      setCredStatus({ exists: false })
    }
  }

  // ==================== CSV Upload Handling ====================
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.endsWith('.csv')) {
      setSaveMsg({ type: 'error', text: 'Please upload a valid CSV file' })
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string
        const parsed = parseAwsCredentialsCsv(text)

        if (parsed.accessKey && parsed.secretKey) {
          setAccessKey(parsed.accessKey)
          setSecretKey(parsed.secretKey)
          setSaveMsg({ type: 'success', text: 'Credentials loaded from CSV successfully!' })
        } else {
          setSaveMsg({
            type: 'error',
            text: 'Could not find Access Key ID and Secret Access Key in the CSV. Make sure you downloaded the credentials file from AWS IAM.'
          })
        }
      } catch (err) {
        setSaveMsg({ type: 'error', text: 'Failed to parse CSV file' })
      }
    }

    reader.readAsText(file)

    // Reset input so same file can be selected again
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // Simple but effective AWS IAM CSV parser
  function parseAwsCredentialsCsv(csvText: string): { accessKey: string; secretKey: string } {
    const lines = csvText.trim().split('\n')
    let accessKey = ''
    let secretKey = ''

    // Look for header row
    const headerLine = lines.find(line => 
      line.toLowerCase().includes('access key') || 
      line.toLowerCase().includes('secret access')
    )

    if (!headerLine) {
      // Try parsing every line
      for (const line of lines) {
        const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''))
        for (let i = 0; i < values.length; i++) {
          const val = values[i]
          if (val.startsWith('AKIA') && val.length > 16) {
            accessKey = val
          }
          if (val.length > 30 && !val.startsWith('AKIA') && /[A-Za-z0-9/+]/.test(val)) {
            secretKey = val
          }
        }
      }
    } else {
      // More robust parsing using headers
      const headers = headerLine.split(',').map(h => h.trim().toLowerCase())
      const accessIdx = headers.findIndex(h => h.includes('access key'))
      const secretIdx = headers.findIndex(h => h.includes('secret'))

      for (const line of lines.slice(1)) {
        const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''))
        if (accessIdx !== -1 && values[accessIdx]) accessKey = values[accessIdx]
        if (secretIdx !== -1 && values[secretIdx]) secretKey = values[secretIdx]
      }
    }

    return { accessKey, secretKey }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaveMsg(null)
    setTestMsg(null)

    if (!accessKey.trim() || !secretKey.trim()) {
      setSaveMsg({ type: 'error', text: 'Both fields are required' })
      return
    }

    setCredLoading(true)
    try {
      await apiClient.saveCredentials(accessKey.trim(), secretKey.trim())
      setSaveMsg({ type: 'success', text: 'AWS credentials saved securely' })
      setAccessKey('')
      setSecretKey('')
      await loadCredentialStatus()
    } catch (err: any) {
      setSaveMsg({ type: 'error', text: err.message || 'Failed to save credentials' })
    } finally {
      setCredLoading(false)
    }
  }

  async function handleTest() {
    setTestMsg(null)
    setTestLoading(true)
    try {
      const result = await apiClient.testCredentials()
      setTestMsg({
        type: 'success',
        text: `Connection successful! AWS Account: ${result.account}`,
      })
    } catch (err: any) {
      setTestMsg({ type: 'error', text: err.message || 'Connection test failed' })
    } finally {
      setTestLoading(false)
    }
  }

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete your AWS credentials?')) return
    setDeleteLoading(true)
    setSaveMsg(null)
    setTestMsg(null)
    try {
      await apiClient.deleteCredentials()
      setCredStatus({ exists: false })
      setSaveMsg({ type: 'success', text: 'Credentials deleted' })
    } catch (err: any) {
      setSaveMsg({ type: 'error', text: err.message || 'Failed to delete' })
    } finally {
      setDeleteLoading(false)
    }
  }

  async function handleSync() {
    setSyncMsg(null)
    setSyncLoading(true)
    try {
      const token = localStorage.getItem('cloudbuddy_token')
      if (!token) {
        router.push('/login')
        return
      }

      const response = await fetch('http://localhost:8000/api/sync/start', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ region: 'us-east-1' }),
      })

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}))
        throw new Error(errorBody?.detail || `Failed to sync data (${response.status})`)
      }

      const result = await response.json()
      setSyncMsg({
        type: 'success',
        text: `Data synced successfully! Synced services: ${result.services_synced?.join(', ') || 'EC2, S3, RDS'}`,
      })
    } catch (err: any) {
      setSyncMsg({ type: 'error', text: err.message || 'Failed to sync data' })
    } finally {
      setSyncLoading(false)
    }
  }

  if (isChecking) return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background">
      <div className="text-center space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
        <p className="text-secondary">Loading profile...</p>
      </div>
    </main>
  )

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-background px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-8">
        {/* Page header */}
        <div className="space-y-3">
          <p className="text-sm font-medium tracking-[0.28em] text-white uppercase">Profile</p>
          <h1 className="text-4xl text-white">Your Account</h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            Manage your account details, AWS credentials, and data sync settings.
          </p>
        </div>

        {/* Account Info Card */}
        <Card className="border-border bg-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-b from-[#6366f1] to-[#4f46e5]">
                <User className="size-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-white">Account Info</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Your CloudBuddy account details
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border bg-[#0d0d14] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Name</span>
                <span className="text-sm font-medium text-white">{user?.name || '—'}</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Email</span>
                <span className="text-sm font-medium text-white">{user?.email || '—'}</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Member since</span>
                <span className="text-sm font-medium text-white flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-muted-foreground" />
                  {user?.created_at ? new Date(user.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* AWS Credentials Card */}
        <Card className="border-border bg-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-b from-emerald-500 to-emerald-600">
                <Key className="size-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-white">AWS Credentials</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Securely store your AWS access keys for cost analysis
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Current credential status */}
            {credStatus?.exists && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm text-emerald-400">
                  <CheckCircle2 className="size-4" />
                  <span className="font-medium">AWS credentials configured</span>
                </div>
                {credStatus.updated_at && (
                  <p className="text-xs text-emerald-300/70">
                    Last updated: {new Date(credStatus.updated_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleTest}
                    disabled={testLoading}
                    className="border-emerald-800/50 text-emerald-300 hover:bg-emerald-900/30 hover:text-emerald-200"
                  >
                    {testLoading ? (
                      <><Loader2 className="size-3.5 animate-spin mr-1" /> Testing…</>
                    ) : (
                      <><Zap className="size-3.5 mr-1" /> Test Connection</>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDelete}
                    disabled={deleteLoading}
                    className="border-red-800/50 text-red-400 hover:bg-red-900/30 hover:text-red-300"
                  >
                    {deleteLoading ? (
                      <><Loader2 className="size-3.5 animate-spin mr-1" /> Deleting…</>
                    ) : (
                      <><Trash2 className="size-3.5 mr-1" /> Delete</>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Test result */}
            {testMsg && (
              <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                testMsg.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-red-500/30 bg-red-500/10 text-red-400'
              }`}>
                {testMsg.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                )}
                {testMsg.text}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="aws-access-key" className="text-secondary">
                  AWS Access Key ID
                </Label>
                <Input
                  id="aws-access-key"
                  type="text"
                  placeholder="AKIAIOSFODNN7EXAMPLE"
                  value={accessKey}
                  onChange={(e) => setAccessKey(e.target.value)}
                  autoComplete="off"
                  className="border-border bg-[#0d0d14] font-mono text-sm text-white placeholder:text-muted-foreground focus-visible:ring-primary"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="aws-secret-key" className="text-secondary">
                  AWS Secret Access Key
                </Label>
                <div className="relative">
                  <Input
                    id="aws-secret-key"
                    type={showSecret ? 'text' : 'password'}
                    placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    autoComplete="off"
                    className="border-border bg-[#0d0d14] pr-10 font-mono text-sm text-white placeholder:text-muted-foreground focus-visible:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret(!showSecret)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-white"
                  >
                    {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {/* Buttons Row */}
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 border-border hover:bg-muted"
                >
                  <Upload className="size-4 mr-2" />
                  Upload CSV
                </Button>

                <Button
                  type="submit"
                  disabled={credLoading}
                  className="flex-1 bg-gradient-to-b from-[#6366f1] to-[#4f46e5] text-white hover:from-[#7074f4] hover:to-[#4f46e5]"
                >
                  {credLoading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="size-4" />
                      {credStatus?.exists ? 'Update Credentials' : 'Save Credentials'}
                    </>
                  )}
                </Button>
              </div>

              {/* Hidden File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleCsvUpload}
                className="hidden"
              />

              {/* Save feedback */}
              {saveMsg && (
                <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                  saveMsg.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                    : 'border-red-500/30 bg-red-500/10 text-red-400'
                }`}>
                  {saveMsg.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  )}
                  {saveMsg.text}
                </div>
              )}
            </form>

            {/* Security note */}
            <div className="flex items-start gap-2 rounded-lg border border-border bg-[#0d0d14] p-4 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" />
              <p>
                Your credentials are encrypted using AES-256 (Fernet) before storage.
                They are never exposed in API responses and are only decrypted server-side
                when making AWS API calls on your behalf.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Data Sync Card */}
        <Card className="border-border bg-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-b from-blue-500 to-blue-600">
                <Zap className="size-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-white">Sync AWS Data</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Fetch real-time cost and usage data from your AWS account
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {credStatus?.exists ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Once synced, your analytics dashboard will display 14 days of historical data and 7 days of cost predictions from your AWS account.
                </p>
                <Button
                  onClick={handleSync}
                  disabled={syncLoading}
                  className="w-full bg-gradient-to-b from-blue-500 to-blue-600 text-white hover:from-blue-600 hover:to-blue-700"
                >
                  {syncLoading ? (
                    <>
                      <Loader2 className="size-4 animate-spin mr-2" />
                      Syncing…
                    </>
                  ) : (
                    <>
                      <Zap className="size-4 mr-2" />
                      Sync AWS Data Now
                    </>
                  )}
                </Button>
                {syncMsg && (
                  <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                    syncMsg.type === 'success'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                      : 'border-red-500/30 bg-red-500/10 text-red-400'
                  }`}>
                    {syncMsg.type === 'success' ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    )}
                    {syncMsg.text}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Save your AWS credentials first to enable data syncing.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}