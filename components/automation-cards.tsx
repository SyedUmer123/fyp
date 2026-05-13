'use client'

import React, { useState } from 'react'
import {
  Server, Database, HardDrive, Copy, Check, X, Play, Square, RotateCcw,
  Loader2, AlertTriangle, CheckCircle2, Shield, Globe,
  Cpu, Network, Key, Clock, Settings,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { apiClient, type EC2Instance, type RDSInstance, type S3Bucket, type AutomationPreview } from '@/lib/api'

// ─── Shared helpers ─────────────────────────────────────────────────────────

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
      onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
      className="ml-1 text-slate-500 hover:text-slate-300 transition-colors"
      title="Copy"
    >
      {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
    </button>
  )
}

function StateBadge({ state }: { state: string }) {
  const cls = state === 'running' || state === 'available'
    ? 'bg-emerald-500/15 text-emerald-400'
    : state === 'stopped'
    ? 'bg-red-500/15 text-red-400'
    : 'bg-amber-500/15 text-amber-400'
  return <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${cls}`}>{state}</span>
}

function DetailItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-700/40 bg-slate-800/30 p-3 space-y-1.5">
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="text-[11px] text-slate-500 uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-sm text-slate-200 font-medium truncate" title={value}>{value}</p>
    </div>
  )
}

// ─── Action definitions ─────────────────────────────────────────────────────

type ActionDef = { key: string; label: string; icon: React.ReactNode; variant: 'danger' | 'success' | 'warning' }

function getEC2Actions(state: string): ActionDef[] {
  if (state === 'running') return [
    { key: 'stop_ec2', label: 'Stop', icon: <Square className="size-3.5" />, variant: 'danger' },
    { key: 'resize_ec2', label: 'Resize', icon: <Cpu className="size-3.5" />, variant: 'warning' },
  ]
  if (state === 'stopped') return [
    { key: 'start_ec2', label: 'Start', icon: <Play className="size-3.5" />, variant: 'success' },
  ]
  return []
}

function getRDSActions(status: string): ActionDef[] {
  if (status === 'available') return [
    { key: 'stop_rds', label: 'Stop', icon: <Square className="size-3.5" />, variant: 'danger' },
  ]
  if (status === 'stopped') return [
    { key: 'start_rds', label: 'Start', icon: <Play className="size-3.5" />, variant: 'success' },
  ]
  return []
}

function getS3Actions(): ActionDef[] {
  return [
    { key: 's3_lifecycle', label: 'Lifecycle', icon: <Settings className="size-3.5" />, variant: 'warning' },
  ]
}

const ACTION_BTN_STYLES: Record<string, string> = {
  danger: 'border-red-500/40 text-red-400 hover:bg-red-500/10 hover:text-red-300 hover:border-red-500/60',
  success: 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300 hover:border-emerald-500/60',
  warning: 'border-amber-500/40 text-amber-400 hover:bg-amber-500/10 hover:text-amber-300 hover:border-amber-500/60',
}

// Common EC2 instance types for resizing
const EC2_INSTANCE_TYPES = [
  't2.micro', 't2.small', 't2.medium', 't2.large', 't2.xlarge', 't2.2xlarge',
  't3.micro', 't3.small', 't3.medium', 't3.large', 't3.xlarge', 't3.2xlarge',
  'm5.large', 'm5.xlarge', 'm5.2xlarge', 'm5.4xlarge', 'm5.8xlarge',
  'm6i.large', 'm6i.xlarge', 'm6i.2xlarge', 'm6i.4xlarge',
  'c5.large', 'c5.xlarge', 'c5.2xlarge', 'c5.4xlarge',
  'c6i.large', 'c6i.xlarge', 'c6i.2xlarge', 'c6i.4xlarge',
]

// ─── Shared Modal Action Section ────────────────────────────────────────────

type ModalPhase = 'idle' | 'selecting-type' | 'previewing' | 'confirming' | 'executing' | 'done' | 'error'

function ActionSection({ actions, resourceId, region, onActionComplete }: {
  actions: ActionDef[]
  resourceId: string
  region: string
  onActionComplete: () => void
}) {
  const [phase, setPhase] = useState<ModalPhase>('idle')
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [selectedInstanceType, setSelectedInstanceType] = useState<string | null>(null)
  const [preview, setPreview] = useState<AutomationPreview | null>(null)
  const [resultMsg, setResultMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const handleTrigger = async (actionKey: string) => {
    if (actionKey === 'resize_ec2') {
      setPendingAction(actionKey)
      setPhase('selecting-type')
      return
    }
    
    setPhase('previewing'); setErrorMsg('')
    try {
      const p = await apiClient.automationTrigger({
        action: actionKey, resource_id: resourceId, region,
        reason: `User-initiated ${actionKey} from Automation Center`,
      })
      setPreview(p); setPhase('confirming')
    } catch (err: any) { setErrorMsg(err.message || 'Preflight failed'); setPhase('error') }
  }

  const handleInstanceTypeSelected = async (instanceType: string) => {
    setSelectedInstanceType(instanceType)
    setPhase('previewing'); setErrorMsg('')
    try {
      const p = await apiClient.automationTrigger({
        action: 'resize_ec2', resource_id: resourceId, region,
        reason: `User-initiated resize_ec2 from Automation Center`,
        params: { instance_type: instanceType },
      })
      setPreview(p); setPhase('confirming')
    } catch (err: any) { setErrorMsg(err.message || 'Preflight failed'); setPhase('error') }
  }

  const handleConfirm = async () => {
    if (!preview) return
    setPhase('executing')
    try {
      const r = await apiClient.automationConfirm(preview.log_id)
      setResultMsg(r.message); setPhase('done'); onActionComplete()
    } catch (err: any) { setErrorMsg(err.message || 'Execution failed'); setPhase('error') }
  }

  const reset = () => { 
    setPhase('idle'); 
    setPendingAction(null)
    setSelectedInstanceType(null)
    setPreview(null); 
    setResultMsg(''); 
    setErrorMsg('') 
  }

  return (
    <div>
      <p className="text-xs font-medium tracking-wider text-slate-400 uppercase mb-3">Automation Actions</p>

      {phase === 'idle' && (
        <div className="flex flex-wrap gap-2">
          {actions.length > 0 ? actions.map(a => (
            <Button key={a.key} variant="outline" onClick={() => handleTrigger(a.key)}
              className={`h-9 text-sm border ${ACTION_BTN_STYLES[a.variant]} transition-all duration-150`}>
              {a.icon}<span className="ml-2">{a.label}</span>
            </Button>
          )) : <p className="text-sm text-slate-500 italic">No actions available for this resource.</p>}
        </div>
      )}

      {phase === 'selecting-type' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-300">Select the new instance type:</p>
          <div className="grid grid-cols-3 gap-2 max-h-[300px] overflow-y-auto">
            {EC2_INSTANCE_TYPES.map(type => (
              <Button
                key={type}
                onClick={() => handleInstanceTypeSelected(type)}
                variant="outline"
                className="h-8 text-xs border-slate-700 hover:border-amber-500/60 hover:text-amber-300"
              >
                {type}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button onClick={reset} variant="outline" className="h-8 text-xs border-slate-700 text-slate-400 hover:text-white">Cancel</Button>
          </div>
        </div>
      )}

      {phase === 'previewing' && (
        <div className="flex items-center gap-3 rounded-lg border border-slate-700/50 bg-slate-800/30 p-4">
          <Loader2 className="size-5 text-indigo-400 animate-spin" /><p className="text-sm text-slate-300">Running preflight checks…</p>
        </div>
      )}

      {phase === 'confirming' && preview && (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="size-4 text-amber-400 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-amber-200">Confirm Action</p>
                <p className="text-xs text-amber-300/80 leading-relaxed">{preview.preview_message}</p>
              </div>
            </div>
            {preview.preflight_warnings.length > 0 && (
              <div className="ml-6 space-y-1">
                {preview.preflight_warnings.map((w, i) => <p key={i} className="text-xs text-amber-400/70">⚠ {w}</p>)}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={handleConfirm} className="h-9 bg-indigo-600 hover:bg-indigo-700 text-white text-sm">
              <CheckCircle2 className="size-3.5 mr-1.5" /> Confirm & Execute
            </Button>
            <Button onClick={reset} variant="outline" className="h-9 border-slate-700 text-slate-400 hover:text-white text-sm">Cancel</Button>
          </div>
        </div>
      )}

      {phase === 'executing' && (
        <div className="flex items-center gap-3 rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-4">
          <Loader2 className="size-5 text-indigo-400 animate-spin" /><p className="text-sm text-indigo-200">Executing action…</p>
        </div>
      )}

      {phase === 'done' && (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
            <CheckCircle2 className="size-4 text-emerald-400 mt-0.5 shrink-0" />
            <div><p className="text-sm font-medium text-emerald-300">Action Completed</p><p className="text-xs text-emerald-400/70 mt-0.5">{resultMsg}</p></div>
          </div>
          <Button onClick={reset} variant="outline" className="h-8 text-xs border-slate-700 text-slate-400 hover:text-white">Run Another Action</Button>
        </div>
      )}

      {phase === 'error' && (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/5 p-4">
            <AlertTriangle className="size-4 text-red-400 mt-0.5 shrink-0" />
            <div><p className="text-sm font-medium text-red-300">Action Failed</p><p className="text-xs text-red-400/70 mt-0.5">{errorMsg}</p></div>
          </div>
          <Button onClick={reset} variant="outline" className="h-8 text-xs border-slate-700 text-slate-400 hover:text-white">Try Again</Button>
        </div>
      )}
    </div>
  )
}

// ─── Shared Modal Shell ─────────────────────────────────────────────────────

function ModalShell({ accentColor, onClose, children }: { accentColor: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-700/60 bg-[#0f0f18] shadow-2xl shadow-black/40 animate-in zoom-in-95 fade-in duration-200"
          onClick={(e) => e.stopPropagation()}>
          <div className={`absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent ${accentColor} to-transparent rounded-t-xl`} />
          <button onClick={onClose} className="absolute right-4 top-4 z-10 flex size-8 items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-800 transition-colors">
            <X className="size-4" />
          </button>
          <div className="p-6 space-y-6">{children}</div>
        </div>
      </div>
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// EC2
// ═══════════════════════════════════════════════════════════════════════════

export function EC2AutoCard({ inst, onClick }: { inst: EC2Instance; onClick: () => void }) {
  const actions = getEC2Actions(inst.state)
  return (
    <Card className="p-5 space-y-3 bg-slate-800/40 border-slate-700/50 hover:border-indigo-500/40 transition-all duration-200 cursor-pointer group" onClick={onClick}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5"><StateDot state={inst.state} /><span className="font-semibold text-white text-sm truncate max-w-[180px]">{inst.name || 'Unnamed'}</span></div>
        <StateBadge state={inst.state} />
      </div>
      <div className="flex items-center gap-1"><code className="text-xs text-slate-400 font-mono">{inst.instance_id}</code><CopyButton text={inst.instance_id} /></div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-slate-500">Type</span><p className="text-slate-200 font-medium">{inst.instance_type}</p></div>
        <div><span className="text-slate-500">AZ</span><p className="text-slate-200">{inst.availability_zone}</p></div>
        <div><span className="text-slate-500">Public IP</span><p className="text-slate-200">{inst.public_ip || '—'}</p></div>
        <div><span className="text-slate-500">Private IP</span><p className="text-slate-200">{inst.private_ip || '—'}</p></div>
      </div>
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-slate-500">Launched {timeAgo(inst.launch_time)}</p>
        {actions.length > 0 && (
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            {actions.map(a => <span key={a.key} className={`text-[10px] px-1.5 py-0.5 rounded border ${ACTION_BTN_STYLES[a.variant]} pointer-events-none`}>{a.label}</span>)}
          </div>
        )}
      </div>
    </Card>
  )
}

export function InstanceModal({ inst, region, onClose, onActionComplete }: { inst: EC2Instance; region: string; onClose: () => void; onActionComplete: () => void }) {
  return (
    <ModalShell accentColor="via-indigo-500/50" onClose={onClose}>
      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20"><Server className="size-5 text-indigo-400" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3"><h2 className="text-xl font-semibold text-white truncate">{inst.name || 'Unnamed Instance'}</h2><StateBadge state={inst.state} /></div>
          <div className="flex items-center gap-1.5 mt-1"><code className="text-xs text-slate-400 font-mono">{inst.instance_id}</code><CopyButton text={inst.instance_id} /></div>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <DetailItem icon={<Cpu className="size-3.5 text-indigo-400" />} label="Instance Type" value={inst.instance_type} />
        <DetailItem icon={<Globe className="size-3.5 text-indigo-400" />} label="Availability Zone" value={inst.availability_zone} />
        <DetailItem icon={<Network className="size-3.5 text-slate-400" />} label="Public IP" value={inst.public_ip || '—'} />
        <DetailItem icon={<Network className="size-3.5 text-slate-400" />} label="Private IP" value={inst.private_ip || '—'} />
        <DetailItem icon={<Shield className="size-3.5 text-slate-400" />} label="VPC" value={inst.vpc_id ? inst.vpc_id.slice(0, 16) : '—'} />
        <DetailItem icon={<Key className="size-3.5 text-slate-400" />} label="Key Name" value={inst.key_name || '—'} />
        <DetailItem icon={<Server className="size-3.5 text-slate-400" />} label="Platform" value={inst.platform || 'Linux'} />
        <DetailItem icon={<Clock className="size-3.5 text-slate-400" />} label="Launched" value={timeAgo(inst.launch_time)} />
        {inst.security_groups.length > 0 && <DetailItem icon={<Shield className="size-3.5 text-amber-400" />} label="Security Groups" value={`${inst.security_groups.length} group${inst.security_groups.length !== 1 ? 's' : ''}`} />}
      </div>
      <div className="border-t border-slate-700/50" />
      <ActionSection actions={getEC2Actions(inst.state)} resourceId={inst.instance_id} region={region} onActionComplete={onActionComplete} />
    </ModalShell>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// RDS
// ═══════════════════════════════════════════════════════════════════════════

export function RDSAutoCard({ db, onClick }: { db: RDSInstance; onClick: () => void }) {
  const actions = getRDSActions(db.status)
  return (
    <Card className="p-5 space-y-3 bg-slate-800/40 border-slate-700/50 hover:border-amber-500/40 transition-all duration-200 cursor-pointer group" onClick={onClick}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5"><StateDot state={db.status} /><span className="font-semibold text-white text-sm truncate max-w-[200px]">{db.db_identifier}</span></div>
        <StateBadge state={db.status} />
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-medium">{db.engine} {db.engine_version}</span>
        <span className="text-xs text-slate-400">{db.instance_class}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-slate-500">Storage</span><p className="text-slate-200">{db.allocated_storage_gb} GB</p></div>
        <div><span className="text-slate-500">Multi-AZ</span><p className="text-slate-200">{db.multi_az ? 'Yes' : 'No'}</p></div>
        <div><span className="text-slate-500">Encrypted</span><p className="text-slate-200">{db.storage_encrypted ? '🔒 Yes' : 'No'}</p></div>
        <div><span className="text-slate-500">Port</span><p className="text-slate-200">{db.port}</p></div>
      </div>
      {db.endpoint && (
        <div className="flex items-center gap-1"><code className="text-[11px] text-slate-400 font-mono truncate max-w-[240px]">{db.endpoint}</code><CopyButton text={db.endpoint} /></div>
      )}
      {actions.length > 0 && (
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          {actions.map(a => <span key={a.key} className={`text-[10px] px-1.5 py-0.5 rounded border ${ACTION_BTN_STYLES[a.variant]} pointer-events-none`}>{a.label}</span>)}
        </div>
      )}
    </Card>
  )
}

export function RDSModal({ db, region, onClose, onActionComplete }: { db: RDSInstance; region: string; onClose: () => void; onActionComplete: () => void }) {
  return (
    <ModalShell accentColor="via-amber-500/50" onClose={onClose}>
      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20"><Database className="size-5 text-amber-400" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3"><h2 className="text-xl font-semibold text-white truncate">{db.db_identifier}</h2><StateBadge state={db.status} /></div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-medium">{db.engine} {db.engine_version}</span>
            <span className="text-xs text-slate-400">{db.instance_class}</span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <DetailItem icon={<Database className="size-3.5 text-amber-400" />} label="Engine" value={`${db.engine} ${db.engine_version}`} />
        <DetailItem icon={<Server className="size-3.5 text-amber-400" />} label="Instance Class" value={db.instance_class} />
        <DetailItem icon={<HardDrive className="size-3.5 text-slate-400" />} label="Storage" value={`${db.allocated_storage_gb} GB`} />
        <DetailItem icon={<Shield className="size-3.5 text-slate-400" />} label="Multi-AZ" value={db.multi_az ? 'Yes' : 'No'} />
        <DetailItem icon={<Shield className="size-3.5 text-slate-400" />} label="Encrypted" value={db.storage_encrypted ? 'Yes' : 'No'} />
        <DetailItem icon={<Network className="size-3.5 text-slate-400" />} label="Port" value={String(db.port)} />
        <DetailItem icon={<Globe className="size-3.5 text-slate-400" />} label="Public Access" value={db.publicly_accessible ? 'Yes' : 'No'} />
        {db.endpoint && <DetailItem icon={<Network className="size-3.5 text-slate-400" />} label="Endpoint" value={db.endpoint} />}
      </div>
      <div className="border-t border-slate-700/50" />
      <ActionSection actions={getRDSActions(db.status)} resourceId={db.db_identifier} region={region} onActionComplete={onActionComplete} />
    </ModalShell>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// S3
// ═══════════════════════════════════════════════════════════════════════════

export function S3AutoCard({ bucket, onClick }: { bucket: S3Bucket; onClick: () => void }) {
  return (
    <Card className="p-5 space-y-3 bg-slate-800/40 border-slate-700/50 hover:border-emerald-500/40 transition-all duration-200 cursor-pointer group" onClick={onClick}>
      <div className="flex items-center gap-2.5">
        <HardDrive className="size-4 text-emerald-400" />
        <span className="font-semibold text-white text-sm truncate max-w-[200px]">{bucket.bucket_name}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-slate-500">Region</span><p className="text-slate-200">{bucket.region}</p></div>
        <div><span className="text-slate-500">Lifecycle</span><p className="text-slate-200">{bucket.lifecycle_rules_count} rule{bucket.lifecycle_rules_count !== 1 ? 's' : ''}</p></div>
      </div>
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-slate-500">Created {timeAgo(bucket.creation_date)}</p>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${ACTION_BTN_STYLES.warning} pointer-events-none`}>Lifecycle</span>
        </div>
      </div>
    </Card>
  )
}

export function S3Modal({ bucket, region, onClose, onActionComplete }: { bucket: S3Bucket; region: string; onClose: () => void; onActionComplete: () => void }) {
  return (
    <ModalShell accentColor="via-emerald-500/50" onClose={onClose}>
      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20"><HardDrive className="size-5 text-emerald-400" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold text-white truncate">{bucket.bucket_name}</h2>
          <p className="text-xs text-slate-400 mt-1">S3 Bucket</p>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <DetailItem icon={<Globe className="size-3.5 text-emerald-400" />} label="Region" value={bucket.region} />
        <DetailItem icon={<Settings className="size-3.5 text-slate-400" />} label="Lifecycle Rules" value={`${bucket.lifecycle_rules_count} rule${bucket.lifecycle_rules_count !== 1 ? 's' : ''}`} />
        <DetailItem icon={<Clock className="size-3.5 text-slate-400" />} label="Created" value={timeAgo(bucket.creation_date)} />
      </div>
      <div className="border-t border-slate-700/50" />
      <ActionSection actions={getS3Actions()} resourceId={bucket.bucket_name} region={region} onActionComplete={onActionComplete} />
    </ModalShell>
  )
}
