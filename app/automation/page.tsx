'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Zap, RefreshCw, ChevronDown, Globe, Server, Database, HardDrive,
  Clock, CheckCircle2, XCircle, RotateCcw, AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { isLoggedIn } from '@/lib/auth'
import { apiClient, type EC2Instance, type RDSInstance, type S3Bucket, type AutomationLogEntry } from '@/lib/api'
import { EC2AutoCard, InstanceModal, RDSAutoCard, RDSModal, S3AutoCard, S3Modal } from '@/components/automation-cards'

const REGIONS = [
  'us-east-1','us-east-2','us-west-1','us-west-2',
  'ca-central-1','eu-west-1','eu-west-2','eu-west-3','eu-central-1',
  'eu-north-1','ap-south-1','ap-southeast-1','ap-southeast-2',
  'ap-northeast-1','ap-northeast-2','ap-northeast-3','sa-east-1',
]

const ACTION_LABELS: Record<string, string> = {
  stop_ec2: 'Stop EC2', start_ec2: 'Start EC2', resize_ec2: 'Resize EC2',
  reboot_ec2: 'Reboot EC2',
  stop_rds: 'Stop RDS', start_rds: 'Start RDS', s3_lifecycle: 'S3 Lifecycle',
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'text-amber-400', success: 'text-emerald-400',
  failed: 'text-red-400', rolled_back: 'text-indigo-400',
}

const STATUS_ICONS: Record<string, React.ReactNode> = {
  pending: <Clock className="size-3.5" />, success: <CheckCircle2 className="size-3.5" />,
  failed: <XCircle className="size-3.5" />, rolled_back: <RotateCcw className="size-3.5" />,
}

export default function AutomationPage() {
  const router = useRouter()
  const [isChecking, setIsChecking] = useState(true)

  // region + instances
  const [region, setRegion] = useState('us-east-1')
  const [showRegionPicker, setShowRegionPicker] = useState(false)
  const [instances, setInstances] = useState<EC2Instance[]>([])
  const [rdsInstances, setRdsInstances] = useState<RDSInstance[]>([])
  const [s3Buckets, setS3Buckets] = useState<S3Bucket[]>([])
  const [loadingInst, setLoadingInst] = useState(true)
  const [instError, setInstError] = useState<string | null>(null)
  const [hasCreds, setHasCreds] = useState<boolean | null>(null)

  // modal
  const [selectedInst, setSelectedInst] = useState<EC2Instance | null>(null)
  const [selectedRds, setSelectedRds] = useState<RDSInstance | null>(null)
  const [selectedS3, setSelectedS3] = useState<S3Bucket | null>(null)

  // audit log
  const [logs, setLogs] = useState<AutomationLogEntry[]>([])
  const [logsLoading, setLogsLoading] = useState(false)

  // loading state for rollback
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // auth check
  useEffect(() => {
    if (!isLoggedIn()) { router.replace('/login'); return }
    setIsChecking(false)
  }, [router])

  // fetch EC2, RDS, and S3 instances
  const fetchInstances = useCallback(async (r: string) => {
    setLoadingInst(true); setInstError(null)
    try {
      const data = await apiClient.discoverResources(r)
      setInstances(data.ec2_instances)
      setRdsInstances(data.rds_instances)
      setS3Buckets(data.s3_buckets)
      setHasCreds(true)
    } catch (err: any) {
      if (err.message?.includes('No AWS credentials')) { setHasCreds(false) }
      else { setInstError(err.message || 'Discovery failed'); setHasCreds(true) }
    } finally { setLoadingInst(false) }
  }, [])

  useEffect(() => { if (!isChecking) fetchInstances(region) }, [region, isChecking, fetchInstances])

  // fetch audit log
  const fetchLogs = async () => {
    setLogsLoading(true)
    try { setLogs(await apiClient.automationLog(20)) } catch {}
    finally { setLogsLoading(false) }
  }
  useEffect(() => { if (!isChecking) fetchLogs() }, [isChecking])

  // rollback handler
  const handleRollback = async (logId: string) => {
    setActionLoading(true); setActionError(null)
    try {
      await apiClient.automationRollback(logId)
      fetchLogs()
    } catch (e: any) { setActionError(e.message) }
    finally { setActionLoading(false) }
  }

  if (isChecking) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto" />
          <p className="text-secondary">Loading...</p>
        </div>
      </main>
    )
  }

  // No credentials
  if (hasCreds === false) {
    return (
      <main className="bg-background px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mx-auto max-w-[1280px]">
          <Card className="p-8 text-center space-y-4 bg-slate-800/30 border-slate-700/50">
            <Globe className="size-12 text-indigo-400 mx-auto" />
            <h3 className="text-lg font-semibold text-white">Connect Your AWS Account</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Save your AWS credentials on the Profile page to see your live EC2 instances and run automation actions.
            </p>
            <Button onClick={() => router.push('/profile')} className="bg-indigo-600 hover:bg-indigo-700">
              Go to Profile →
            </Button>
          </Card>
        </div>
      </main>
    )
  }

  return (
    <main className="bg-background px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="mx-auto max-w-[1280px] space-y-8">

        {/* ── Header ── */}
        <section className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 shadow-lg shadow-amber-500/25">
                <Zap className="size-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium tracking-[0.28em] text-secondary uppercase">Infrastructure</p>
                <h1 className="text-4xl text-white">Automation Center</h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {/* Region picker */}
              <div className="relative">
                <button onClick={() => setShowRegionPicker(!showRegionPicker)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800/60 text-sm text-slate-200 hover:border-indigo-500/40 transition-colors">
                  <Globe className="size-3.5 text-indigo-400" /> {region} <ChevronDown className="size-3.5 text-slate-500" />
                </button>
                {showRegionPicker && (
                  <div className="absolute right-0 top-full mt-1 z-20 w-44 rounded-lg border border-slate-700 bg-slate-900 shadow-xl max-h-56 overflow-y-auto">
                    {REGIONS.map(r => (
                      <button key={r} onClick={() => { setRegion(r); setShowRegionPicker(false) }}
                        className={`block w-full text-left px-3 py-2 text-sm hover:bg-slate-800 transition-colors ${
                          r === region ? 'text-indigo-400 bg-slate-800/50' : 'text-slate-300'
                        }`}>{r}</button>
                    ))}
                  </div>
                )}
              </div>
              <Button onClick={() => fetchInstances(region)} variant="outline" size="sm" disabled={loadingInst}
                className="border-slate-700 hover:bg-slate-800">
                <RefreshCw className={`size-3.5 mr-1.5 ${loadingInst ? 'animate-spin' : ''}`} /> Refresh
              </Button>
            </div>
          </div>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            Click any resource to view details and run automation actions. Actions are state-aware and follow a safe preview → confirm workflow.
          </p>
        </section>

        {/* ── Error banners ── */}
        {instError && (
          <div className="flex gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-400" /><p>{instError}</p>
          </div>
        )}
        {actionError && (
          <div className="flex gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-400" /><p>{actionError}</p>
          </div>
        )}

        {/* ── EC2 Instances Section (full-width, like Dashboard) ── */}
        <section className="space-y-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Server className="size-4 text-indigo-400" /> EC2 Instances ({instances.length})
          </h3>

          {loadingInst && (
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-44 rounded-xl border border-slate-700/50 bg-slate-800/30 animate-pulse" />
              ))}
            </div>
          )}

          {!loadingInst && instances.length === 0 && (
            <Card className="p-8 text-center bg-slate-800/30 border-slate-700/50">
              <Server className="size-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No EC2 instances found in <strong className="text-slate-300">{region}</strong>.</p>
              <p className="text-slate-500 text-xs mt-1">Try selecting a different region from the dropdown above.</p>
            </Card>
          )}

          {!loadingInst && instances.length > 0 && (
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {instances.map(inst => (
                <EC2AutoCard key={inst.instance_id} inst={inst} onClick={() => setSelectedInst(inst)} />
              ))}
            </div>
          )}
        </section>

        {/* ── RDS Instances Section ── */}
        <section className="space-y-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Database className="size-4 text-amber-400" /> RDS Instances ({rdsInstances.length})
          </h3>

          {loadingInst && (
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-44 rounded-xl border border-slate-700/50 bg-slate-800/30 animate-pulse" />
              ))}
            </div>
          )}

          {!loadingInst && rdsInstances.length === 0 && (
            <Card className="p-8 text-center bg-slate-800/30 border-slate-700/50">
              <Database className="size-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No RDS instances found in <strong className="text-slate-300">{region}</strong>.</p>
              <p className="text-slate-500 text-xs mt-1">RDS instances will appear here when they are available in the selected region.</p>
            </Card>
          )}

          {!loadingInst && rdsInstances.length > 0 && (
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {rdsInstances.map(db => (
                <RDSAutoCard key={db.db_identifier} db={db} onClick={() => setSelectedRds(db)} />
              ))}
            </div>
          )}
        </section>

        {/* ── S3 Buckets Section ── */}
        <section className="space-y-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <HardDrive className="size-4 text-emerald-400" /> S3 Buckets ({s3Buckets.length})
          </h3>

          {loadingInst && (
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-44 rounded-xl border border-slate-700/50 bg-slate-800/30 animate-pulse" />
              ))}
            </div>
          )}

          {!loadingInst && s3Buckets.length === 0 && (
            <Card className="p-8 text-center bg-slate-800/30 border-slate-700/50">
              <HardDrive className="size-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No S3 buckets found in your AWS account.</p>
              <p className="text-slate-500 text-xs mt-1">S3 buckets will appear here when they are available.</p>
            </Card>
          )}

          {!loadingInst && s3Buckets.length > 0 && (
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {s3Buckets.map(bucket => (
                <S3AutoCard key={bucket.bucket_name} bucket={bucket} onClick={() => setSelectedS3(bucket)} />
              ))}
            </div>
          )}
        </section>

        {/* ── Divider ── */}
        <div className="border-t border-slate-700/50" />

        {/* ── Audit Log Section (full-width, like Dashboard sections) ── */}
        <section className="space-y-4">
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm tracking-[0.24em] text-white uppercase">Audit Log</p>
                <p className="text-xs text-muted-foreground mt-0.5">Recent automation actions</p>
              </div>
              <Button onClick={fetchLogs} variant="outline" className="border-slate-700 text-secondary hover:text-white hover:bg-slate-800 h-8 text-xs px-3">
                <RefreshCw className={`size-3 mr-1.5 ${logsLoading ? 'animate-spin' : ''}`} /> Refresh
              </Button>
            </div>

            {logsLoading && (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
              </div>
            )}

            {!logsLoading && logs.length === 0 && (
              <div className="rounded-lg border border-border bg-[#0d0d14] p-8 text-center">
                <Clock className="size-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No automation actions recorded yet.</p>
                <p className="text-xs text-slate-600 mt-1">Actions you run will appear here with full audit trails.</p>
              </div>
            )}

            {!logsLoading && logs.length > 0 && (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {logs.map(log => (
                  <div key={log.id} className="rounded-lg border border-border bg-[#0d0d14] p-4">
                    <div className="flex items-start justify-between gap-4">
                      {/* Left: action info */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-slate-700/50 mt-0.5">
                          <Server className="size-3.5 text-indigo-400" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-2">
                          <div>
                            <p className="text-sm font-medium text-white">{ACTION_LABELS[log.action] || log.action}</p>
                            <p className="text-xs text-muted-foreground font-mono break-all">{log.resource_id}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span><span className="text-muted-foreground">Region: </span><span className="text-slate-300">{log.region}</span></span>
                            <span><span className="text-muted-foreground">Time: </span><span className="text-slate-300">{new Date(log.created_at).toLocaleString()}</span></span>
                          </div>
                          {log.reason && (
                            <p className="text-xs text-slate-500 italic">{log.reason}</p>
                          )}
                          {log.error_message && (
                            <div className="rounded border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">{log.error_message}</div>
                          )}
                        </div>
                      </div>

                      {/* Right: status + rollback */}
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <div className={`flex items-center gap-1.5 text-xs font-medium ${STATUS_COLORS[log.status] || 'text-muted-foreground'}`}>
                          {STATUS_ICONS[log.status]}<span className="capitalize">{log.status}</span>
                        </div>
                        {log.status === 'success' && (
                          <Button onClick={() => handleRollback(log.id)} disabled={actionLoading} variant="outline"
                            className="h-7 text-xs border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/10 hover:text-indigo-300">
                            <RotateCcw className="size-3 mr-1.5" /> Rollback
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>

      </div>

      {/* Modal */}
      {selectedInst && (
        <InstanceModal
          inst={selectedInst}
          region={region}
          onClose={() => setSelectedInst(null)}
          onActionComplete={() => { fetchLogs(); fetchInstances(region) }}
        />
      )}

      {selectedRds && (
        <RDSModal
          db={selectedRds}
          region={region}
          onClose={() => setSelectedRds(null)}
          onActionComplete={() => { fetchLogs(); fetchInstances(region) }}
        />
      )}

      {selectedS3 && (
        <S3Modal
          bucket={selectedS3}
          region={region}
          onClose={() => setSelectedS3(null)}
          onActionComplete={() => { fetchLogs(); fetchInstances(region) }}
        />
      )}
    </main>
  )
}
