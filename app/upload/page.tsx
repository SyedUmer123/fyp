'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, FolderOpen, UploadCloud } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { isLoggedIn } from '@/lib/auth'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

function formatFileSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function UploadPage() {
  const router = useRouter()
  const [isChecking, setIsChecking] = useState(true)
  const [isMounted, setIsMounted] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    setIsMounted(true)
    if (!isLoggedIn()) {
      router.replace('/login')
      return
    }
    setIsChecking(false)
  }, [])

  if (isChecking) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="text-secondary">Loading...</p>
        </div>
      </main>
    )
  }

  const handleFile = (selectedFile?: File | null) => {
    if (!selectedFile) {
      return
    }

    if (!selectedFile.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a CSV file.')
      setFile(null)
      return
    }

    setFile(selectedFile)
    setError(null)
  }

  const handleBrowse = () => {
    inputRef.current?.click()
  }

  const handleUpload = async () => {
    if (!file) {
      return
    }

    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch(`${API_BASE_URL}/api/upload`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('Upload failed')
      }

      const data = await response.json()
      localStorage.setItem('reportId', data.report_id)
      router.push('/dashboard')
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  const handleUseSampleData = async () => {
    setLoading(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/analyze-sample`, {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Analysis failed')
      }

      const data = await response.json()
      localStorage.setItem('reportId', data.report_id)
      router.push('/dashboard')
    } catch (sampleError) {
      setError(sampleError instanceof Error ? sampleError.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-background px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <Card className="mx-auto max-w-[560px] p-8 sm:p-10">
        <div className="space-y-8">
          <div className="space-y-3 text-left">
            <p className="text-sm font-medium tracking-[0.28em] text-white uppercase">
              Upload CUR data
            </p>
            <h1 className="text-3xl text-white sm:text-4xl">Upload your report</h1>
            <p className="text-sm leading-6 text-muted-foreground">
              Provide a CSV export of your AWS Cost and Usage Report to generate the analysis.
            </p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".csv"
            onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
            className="hidden"
          />

          <div
            onDragOver={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              handleFile(event.dataTransfer.files?.[0] ?? null)
            }}
            className={`rounded-lg border border-dashed bg-[#0d0d14] px-6 py-10 text-center transition-colors ${
              isDragging ? 'border-primary' : 'border-border'
            }`}
          >
            <UploadCloud className="mx-auto size-10 text-secondary" />
            <p className="mt-4 text-lg text-white">Drop your CUR CSV file here</p>
            <button
              type="button"
              onClick={handleBrowse}
              className="mt-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              or click to browse
            </button>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              CSV only. Maximum file size: 25 MB.
            </p>
          </div>

          {file && (
            <div className="rounded-lg border border-border bg-[#0d0d14] px-4 py-3 text-sm text-secondary">
              <div className="flex items-center gap-3">
                <FileUp className="size-4 text-primary" />
                <div>
                  <p className="font-medium text-white">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#3f1d25] bg-[#1a1014] px-4 py-3 text-sm text-[#fca5a5]">
              {error}
            </div>
          )}

          <Button
            onClick={handleUpload}
            disabled={!file || loading}
            className="h-11 w-full bg-gradient-to-b from-[#6366f1] to-[#4f46e5] text-white hover:from-[#7074f4] hover:to-[#4f46e5] disabled:cursor-not-allowed disabled:border-border disabled:bg-[#1e1e2e] disabled:text-muted-foreground"
          >
            {loading ? 'Analyzing...' : 'Upload & Analyze'}
          </Button>

          <div className="flex items-center gap-4">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium tracking-[0.24em] text-muted-foreground uppercase">
              OR
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="space-y-4">
            <div className="space-y-2 text-left">
              <h2 className="text-xl text-white">Quick demo</h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Use the bundled sample data to explore the dashboard immediately.
              </p>
            </div>

            <Button
              onClick={handleUseSampleData}
              disabled={loading}
              variant="outline"
              className="h-11 w-full border-border text-secondary hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'Loading sample data...' : 'Use Sample Data'}
            </Button>
          </div>
        </div>
      </Card>
    </main>
  )
}