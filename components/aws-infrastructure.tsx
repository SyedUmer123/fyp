'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { Server, Database, HardDrive, RefreshCw, ChevronDown, Shield, Globe, Copy, Check, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { apiClient, type ResourceDiscovery, type EC2Instance, type RDSInstance, type S3Bucket } from '@/lib/api'

const REGIONS = [
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
  'ca-central-1', 'ca-west-1',
  'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1', 'eu-central-2',
  'eu-north-1', 'eu-south-1', 'eu-south-2',
  'ap-south-1', 'ap-south-2', 'ap-southeast-1', 'ap-southeast-2', 'ap-southeast-3', 'ap-southeast-4',
  'ap-northeast-1', 'ap-northeast-2', 'ap-northeast-3', 'ap-east-1',
  'sa-east-1',
  'af-south-1',
  'me-south-1', 'me-central-1',
  'il-central-1',
]

function timeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime()
  const days = Math.floor(diff / 86400000)
  if (days > 365) return `${Math.floor(days / 365)}y ago`
  if (days > 30) return `${Math.floor(days / 30)}mo ago`
  if (days > 0) return `${days}d ago`
  const hrs = Math.floor(diff / 3600000)
  if (hrs > 0) return `${hrs}h ago`
  return 'just now'
}

function StateDot({ state }: { state: string }) {
  const color = ['running', 'available'].includes(state)
    ? 'bg-emerald-400 shadow-emerald-400/40'
    : ['stopped'].includes(state)
    ? 'bg-red-400 shadow-red-400/40'
    : 'bg-amber-400 shadow-amber-400/40'
  return <span className={`inline-block size-2.5 rounded-full shadow-md ${color}`} />
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
      className="ml-1 text-slate-500 hover:text-slate-300 transition-colors"
      title="Copy"
    >
      {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
    </button>
  )
}

function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-44 rounded-xl border border-slate-700/50 bg-slate-800/30 animate-pulse" />
      ))}
    </div>
  )
}

function EC2Card({ inst }: { inst: EC2Instance }) {
  return (
    <Card className="p-5 space-y-3 bg-slate-800/40 border-slate-700/50 hover:border-indigo-500/30 transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <StateDot state={inst.state} />
          <span className="font-semibold text-white text-sm truncate max-w-[180px]">
            {inst.name || 'Unnamed'}
          </span>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
          inst.state === 'running' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
        }`}>{inst.state}</span>
      </div>
      <div className="flex items-center gap-1">
        <code className="text-xs text-slate-400 font-mono">{inst.instance_id}</code>
        <CopyButton text={inst.instance_id} />
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-slate-500">Type</span><p className="text-slate-200 font-medium">{inst.instance_type}</p></div>
        <div><span className="text-slate-500">AZ</span><p className="text-slate-200">{inst.availability_zone}</p></div>
        <div><span className="text-slate-500">Public IP</span><p className="text-slate-200">{inst.public_ip || '—'}</p></div>
        <div><span className="text-slate-500">Private IP</span><p className="text-slate-200">{inst.private_ip || '—'}</p></div>
      </div>
      <p className="text-[11px] text-slate-500">Launched {timeAgo(inst.launch_time)}</p>
    </Card>
  )
}

function RDSCard({ db }: { db: RDSInstance }) {
  return (
    <Card className="p-5 space-y-3 bg-slate-800/40 border-slate-700/50 hover:border-amber-500/30 transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <StateDot state={db.status} />
          <span className="font-semibold text-white text-sm truncate max-w-[200px]">{db.db_identifier}</span>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
          db.status === 'available' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
        }`}>{db.status}</span>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-medium">
          {db.engine} {db.engine_version}
        </span>
        <span className="text-xs text-slate-400">{db.instance_class}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-slate-500">Storage</span><p className="text-slate-200">{db.allocated_storage_gb} GB</p></div>
        <div><span className="text-slate-500">Multi-AZ</span><p className="text-slate-200">{db.multi_az ? 'Yes' : 'No'}</p></div>
        <div><span className="text-slate-500">Encrypted</span><p className="text-slate-200">{db.storage_encrypted ? '🔒 Yes' : 'No'}</p></div>
        <div><span className="text-slate-500">Port</span><p className="text-slate-200">{db.port}</p></div>
      </div>
      {db.endpoint && (
        <div className="flex items-center gap-1">
          <code className="text-[11px] text-slate-400 font-mono truncate max-w-[240px]">{db.endpoint}</code>
          <CopyButton text={db.endpoint} />
        </div>
      )}
    </Card>
  )
}

function S3Card({ bucket }: { bucket: S3Bucket }) {
  return (
    <Card className="p-4 space-y-2 bg-slate-800/40 border-slate-700/50 hover:border-emerald-500/30 transition-colors">
      <div className="flex items-center gap-2">
        <HardDrive className="size-4 text-emerald-400" />
        <span className="font-semibold text-white text-sm truncate max-w-[200px]">{bucket.bucket_name}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-slate-500">Region</span><p className="text-slate-200">{bucket.region}</p></div>
        <div><span className="text-slate-500">Lifecycle</span><p className="text-slate-200">{bucket.lifecycle_rules_count} rule{bucket.lifecycle_rules_count !== 1 ? 's' : ''}</p></div>
      </div>
      <p className="text-[11px] text-slate-500">Created {timeAgo(bucket.creation_date)}</p>
    </Card>
  )
}

export function AWSInfrastructureSection() {
  const [data, setData] = useState<ResourceDiscovery | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [region, setRegion] = useState('us-east-1')
  const [showRegionPicker, setShowRegionPicker] = useState(false)
  const [hasCreds, setHasCreds] = useState<boolean | null>(null)

  const fetchResources = useCallback(async (r: string) => {
    setLoading(true)
    setError(null)
    try {
      const result = await apiClient.discoverResources(r)
      setData(result)
      setHasCreds(true)
    } catch (err: any) {
      if (err.message?.includes('No AWS credentials')) {
        setHasCreds(false)
      } else {
        setError(err.message || 'Discovery failed')
        setHasCreds(true)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchResources(region) }, [region, fetchResources])

  // No credentials state
  if (hasCreds === false) {
    return (
      <section className="mb-8">
        <Card className="p-8 text-center space-y-4 bg-slate-800/30 border-slate-700/50">
          <Globe className="size-12 text-indigo-400 mx-auto" />
          <h3 className="text-lg font-semibold text-white">Connect Your AWS Account</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Save your AWS credentials on the Profile page to see your live EC2 instances, RDS databases, and S3 buckets here.
          </p>
          <Button onClick={() => window.location.href = '/profile'} className="bg-indigo-600 hover:bg-indigo-700">
            Go to Profile →
          </Button>
        </Card>
      </section>
    )
  }

  return (
    <section className="mb-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium tracking-[0.28em] text-indigo-400 uppercase mb-1">AWS Infrastructure</p>
          <h2 className="text-2xl font-semibold text-white">Live Resource Inventory</h2>
        </div>
        <div className="flex items-center gap-2">
          {/* Region picker */}
          <div className="relative">
            <button
              onClick={() => setShowRegionPicker(!showRegionPicker)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800/60 text-sm text-slate-200 hover:border-indigo-500/40 transition-colors"
            >
              <Globe className="size-3.5 text-indigo-400" />
              {region}
              <ChevronDown className="size-3.5 text-slate-500" />
            </button>
            {showRegionPicker && (
              <div className="absolute right-0 top-full mt-1 z-20 w-44 rounded-lg border border-slate-700 bg-slate-900 shadow-xl max-h-56 overflow-y-auto">
                {REGIONS.map(r => (
                  <button
                    key={r}
                    onClick={() => { setRegion(r); setShowRegionPicker(false) }}
                    className={`block w-full text-left px-3 py-2 text-sm hover:bg-slate-800 transition-colors ${
                      r === region ? 'text-indigo-400 bg-slate-800/50' : 'text-slate-300'
                    }`}
                  >{r}</button>
                ))}
              </div>
            )}
          </div>
          <Button
            onClick={() => fetchResources(region)}
            variant="outline"
            size="sm"
            disabled={loading}
            className="border-slate-700 hover:bg-slate-800"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="bg-red-950/60 border border-red-700/50 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="size-5 text-red-400 shrink-0 mt-0.5" />
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      {/* Loading */}
      {loading && <SkeletonCards count={6} />}

      {/* Data loaded */}
      {!loading && data && (
        <>
          {/* Account + Summary */}
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {data.account && (
              <Card className="p-4 bg-slate-800/40 border-slate-700/50">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="size-4 text-indigo-400" />
                  <span className="text-xs text-slate-500 uppercase tracking-wider">AWS Account</span>
                </div>
                <p className="text-white font-mono text-sm">{data.account.account_id}</p>
              </Card>
            )}
            <Card className="p-4 bg-slate-800/40 border-slate-700/50">
              <div className="flex items-center gap-2 mb-2">
                <Server className="size-4 text-indigo-400" />
                <span className="text-xs text-slate-500 uppercase tracking-wider">EC2 Instances</span>
              </div>
              <p className="text-2xl font-bold text-white">{data.summary.total_ec2}</p>
              <p className="text-xs text-slate-400">{data.summary.ec2_running} running · {data.summary.ec2_stopped} stopped</p>
            </Card>
            <Card className="p-4 bg-slate-800/40 border-slate-700/50">
              <div className="flex items-center gap-2 mb-2">
                <Database className="size-4 text-amber-400" />
                <span className="text-xs text-slate-500 uppercase tracking-wider">RDS Databases</span>
              </div>
              <p className="text-2xl font-bold text-white">{data.summary.total_rds}</p>
              <p className="text-xs text-slate-400">{data.summary.rds_available} available · {data.summary.rds_stopped} stopped</p>
            </Card>
            <Card className="p-4 bg-slate-800/40 border-slate-700/50">
              <div className="flex items-center gap-2 mb-2">
                <HardDrive className="size-4 text-emerald-400" />
                <span className="text-xs text-slate-500 uppercase tracking-wider">S3 Buckets</span>
              </div>
              <p className="text-2xl font-bold text-white">{data.summary.total_s3}</p>
            </Card>
          </div>

          {/* Partial errors */}
          {data.errors.length > 0 && (
            <div className="bg-amber-950/40 border border-amber-700/40 rounded-lg p-3">
              <p className="text-xs text-amber-300 font-medium mb-1">Some services returned errors:</p>
              {data.errors.map((e, i) => <p key={i} className="text-xs text-amber-400/80">• {e}</p>)}
            </div>
          )}

          {/* EC2 */}
          {data.ec2_instances.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Server className="size-4 text-indigo-400" /> EC2 Instances ({data.ec2_instances.length})
              </h3>
              <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                {data.ec2_instances.map(inst => <EC2Card key={inst.instance_id} inst={inst} />)}
              </div>
            </div>
          )}

          {/* RDS */}
          {data.rds_instances.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Database className="size-4 text-amber-400" /> RDS Databases ({data.rds_instances.length})
              </h3>
              <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                {data.rds_instances.map(db => <RDSCard key={db.db_identifier} db={db} />)}
              </div>
            </div>
          )}

          {/* S3 */}
          {data.s3_buckets.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <HardDrive className="size-4 text-emerald-400" /> S3 Buckets ({data.s3_buckets.length})
              </h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                {data.s3_buckets.map(b => <S3Card key={b.bucket_name} bucket={b} />)}
              </div>
            </div>
          )}

          {/* Empty state */}
          {data.ec2_instances.length === 0 && data.rds_instances.length === 0 && data.s3_buckets.length === 0 && data.errors.length === 0 && (
            <Card className="p-6 text-center bg-slate-800/30 border-slate-700/50">
              <p className="text-slate-400 text-sm">No resources found in <strong>{region}</strong>. Try selecting a different region.</p>
            </Card>
          )}
        </>
      )}
    </section>
  )
}
