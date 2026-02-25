/**
 * EventIngestModal — AI-powered event document ingestion UI.
 *
 * Flow:
 *   1. Drag-and-drop or click to select PDF / TXT
 *   2. "Extract" → spinner while Llama 3.2 processes
 *   3. Preview extracted fields; uncertain fields shown amber
 *   4. "Create Event" CTA navigates to /dashboard/new with pre-filled state
 */
import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
    X, Upload, FileText, Loader2, AlertTriangle,
    CheckCircle, Sparkles, ChevronRight, RefreshCw,
} from 'lucide-react'
import { ingestApi, type ExtractedEventData } from '@/api/groupsync'
import { Button } from '@/components/ui/button'

// ── Helpers ───────────────────────────────────────────────────────────────────

const FIELD_LABELS: Record<keyof ExtractedEventData, string> = {
    name: 'Event Name',
    venue_name: 'Venue Name',
    description: 'Description',
    hotel_name_hint: 'Hotel (hint)',
    city_name_hint: 'City (hint)',
    country_name_hint: 'Country (hint)',
    start_date: 'Check-in Date',
    end_date: 'Check-out Date',
    validity_date: 'Booking Deadline',
    guest_nationality: 'Guest Nationality',
    estimated_rooms: 'Estimated Rooms',
    confidence_score: 'Confidence',
    raw_warnings: 'Warnings',
}

const DISPLAY_FIELDS: (keyof ExtractedEventData)[] = [
    'name', 'venue_name', 'hotel_name_hint', 'city_name_hint', 'country_name_hint',
    'start_date', 'end_date', 'validity_date', 'guest_nationality',
    'estimated_rooms', 'description',
]

function confidenceColor(score: number) {
    if (score >= 0.75) return 'text-green-600 dark:text-green-400'
    if (score >= 0.45) return 'text-amber-600 dark:text-amber-400'
    return 'text-red-600 dark:text-red-400'
}

function confidenceLabel(score: number) {
    if (score >= 0.75) return 'High'
    if (score >= 0.45) return 'Medium'
    return 'Low'
}

// ── Drop zone ─────────────────────────────────────────────────────────────────

function DropZone({ onFile }: { onFile: (f: File) => void }) {
    const [over, setOver] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault()
            setOver(false)
            const f = e.dataTransfer.files[0]
            if (f) onFile(f)
        },
        [onFile]
    )

    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`
        flex cursor-pointer flex-col items-center justify-center gap-3
        rounded-xl border-2 border-dashed p-10 transition-all
        ${over
                    ? 'border-primary bg-primary/5 scale-[1.01]'
                    : 'border-border/60 bg-muted/30 hover:border-primary/50 hover:bg-primary/3'}
      `}
        >
            <motion.div
                animate={over ? { scale: 1.15, rotate: -5 } : { scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="rounded-full bg-primary/10 p-4"
            >
                <Upload className="h-7 w-7 text-primary" />
            </motion.div>
            <div className="text-center">
                <p className="font-medium">Drop your event briefing here</p>
                <p className="mt-1 text-sm text-muted-foreground">PDF, TXT, or Markdown · max 10 MB</p>
            </div>
            <Button variant="outline" size="sm" type="button">Browse files</Button>
            <input
                ref={inputRef}
                type="file"
                accept=".pdf,.txt,.md,.text"
                className="hidden"
                onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) onFile(f)
                }}
            />
        </div>
    )
}

// ── Preview card ──────────────────────────────────────────────────────────────

function PreviewRow({
    label,
    value,
    isWarning,
}: {
    label: string
    value: string | number | null
    isWarning: boolean
}) {
    const display = value !== null && value !== undefined ? String(value) : '—'
    return (
        <div className={`flex gap-3 rounded-lg px-3 py-2 text-sm ${isWarning ? 'bg-amber-50 dark:bg-amber-950/30' : 'bg-muted/40'}`}>
            <span className={`w-36 shrink-0 font-medium ${isWarning ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>
                {isWarning && <AlertTriangle className="mr-1 inline h-3 w-3" />}
                {label}
            </span>
            <span className={`break-words ${isWarning ? 'text-amber-800 dark:text-amber-300' : ''}`}>
                {display}
            </span>
        </div>
    )
}

// ── Main Modal ────────────────────────────────────────────────────────────────

interface EventIngestModalProps {
    onClose: () => void
}

type Phase = 'pick' | 'loading' | 'preview' | 'error'

export default function EventIngestModal({ onClose }: EventIngestModalProps) {
    const navigate = useNavigate()
    const [phase, setPhase] = useState<Phase>('pick')
    const [file, setFile] = useState<File | null>(null)
    const [extracted, setExtracted] = useState<ExtractedEventData | null>(null)
    const [errorMsg, setErrorMsg] = useState('')

    const handleFile = async (f: File) => {
        setFile(f)
        setPhase('loading')
        setErrorMsg('')
        try {
            const data = await ingestApi.upload(f)
            setExtracted(data)
            setPhase('preview')
        } catch (err: unknown) {
            const msg =
                (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
                'Extraction failed. Ensure Ollama is running with llama3.2 pulled.'
            setErrorMsg(msg)
            setPhase('error')
        }
    }

    const handleCreateEvent = () => {
        if (!extracted) return
        // Navigate to the CreateEvent wizard with pre-filled state
        navigate('/dashboard/create', { state: { ingestData: extracted } })
        onClose()
    }

    return (
        <AnimatePresence>
            {/* Backdrop */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
                onClick={(e) => e.target === e.currentTarget && onClose()}
            >
                <motion.div
                    initial={{ scale: 0.93, opacity: 0, y: 16 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.93, opacity: 0, y: 16 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                    className="relative w-full max-w-xl rounded-2xl border border-border/60 bg-background shadow-2xl"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-border/50 px-6 py-4">
                        <div className="flex items-center gap-2.5">
                            <div className="rounded-lg bg-primary/10 p-1.5">
                                <Sparkles className="h-4 w-4 text-primary" />
                            </div>
                            <div>
                                <h2 className="text-base font-semibold">Import from Document</h2>
                                <p className="text-xs text-muted-foreground">Powered by Llama 3.2 · local & private</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
                        {/* PICK */}
                        {phase === 'pick' && <DropZone onFile={handleFile} />}

                        {/* LOADING */}
                        {phase === 'loading' && (
                            <div className="flex flex-col items-center gap-4 py-12 text-center">
                                <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                                    className="rounded-full bg-primary/10 p-4"
                                >
                                    <Loader2 className="h-8 w-8 text-primary" />
                                </motion.div>
                                <div>
                                    <p className="font-medium">Extracting event details…</p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        Llama 3.2 is reading <span className="font-mono text-xs">{file?.name}</span>
                                        <br />This can take up to 60 s on first run.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* ERROR */}
                        {phase === 'error' && (
                            <div className="space-y-4 py-4">
                                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                                    <p className="flex items-center gap-2 font-medium">
                                        <AlertTriangle className="h-4 w-4 shrink-0" /> Extraction failed
                                    </p>
                                    <p className="mt-1.5 text-muted-foreground">{errorMsg}</p>
                                </div>
                                <Button
                                    variant="outline"
                                    className="w-full gap-2"
                                    onClick={() => setPhase('pick')}
                                >
                                    <RefreshCw className="h-4 w-4" /> Try another file
                                </Button>
                            </div>
                        )}

                        {/* PREVIEW */}
                        {phase === 'preview' && extracted && (
                            <div className="space-y-4">
                                {/* Confidence badge */}
                                <div className="flex items-center gap-3 rounded-lg bg-muted/40 px-4 py-3">
                                    <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                                    <div className="flex-1 truncate text-sm font-medium">{file?.name}</div>
                                    <span className={`text-sm font-semibold ${confidenceColor(extracted.confidence_score)}`}>
                                        {confidenceLabel(extracted.confidence_score)} confidence
                                        ({Math.round(extracted.confidence_score * 100)}%)
                                    </span>
                                </div>

                                {extracted.raw_warnings.length > 0 && (
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-700 dark:text-amber-400">
                                        <span className="font-medium">Fields marked amber</span> were uncertain — review before creating.
                                    </div>
                                )}

                                {/* Field rows */}
                                <div className="space-y-1.5">
                                    {DISPLAY_FIELDS.map((key) => (
                                        <PreviewRow
                                            key={key}
                                            label={FIELD_LABELS[key]}
                                            value={extracted[key] as string | number | null}
                                            isWarning={extracted.raw_warnings.some((w) => w.includes(key))}
                                        />
                                    ))}
                                </div>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-2 text-xs"
                                    onClick={() => setPhase('pick')}
                                >
                                    <RefreshCw className="h-3.5 w-3.5" /> Upload a different file
                                </Button>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    {phase === 'preview' && extracted && (
                        <div className="flex items-center justify-end gap-3 border-t border-border/50 px-6 py-4">
                            <Button variant="ghost" onClick={onClose}>Cancel</Button>
                            <Button onClick={handleCreateEvent} className="gap-2">
                                <CheckCircle className="h-4 w-4" />
                                Create Event with this Data
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                    )}
                </motion.div>
            </motion.div>
        </AnimatePresence>
    )
}
