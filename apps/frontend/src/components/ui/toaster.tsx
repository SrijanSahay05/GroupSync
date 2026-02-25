/**
 * Toast notification system using Radix UI Toast
 * Usage: import { useToast } from '@/components/ui/use-toast'
 */
import * as React from 'react'
import * as ToastPrimitives from '@radix-ui/react-toast'
import { CheckCircle, XCircle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── Store ──────────────────────────────────────────────────────────────────

type ToastType = 'success' | 'error' | 'info'

interface Toast {
    id: string
    type: ToastType
    title: string
    description?: string
}

type ToastState = {
    toasts: Toast[]
    add: (toast: Omit<Toast, 'id'>) => void
    remove: (id: string) => void
}

// Simple module-level store (avoids Zustand dependency)
let _dispatch: ((toast: Omit<Toast, 'id'>) => void) | null = null

export function useToast() {
    return {
        toast: (toast: Omit<Toast, 'id'>) => _dispatch?.(toast),
        success: (title: string, description?: string) =>
            _dispatch?.({ type: 'success', title, description }),
        error: (title: string, description?: string) =>
            _dispatch?.({ type: 'error', title, description }),
        info: (title: string, description?: string) =>
            _dispatch?.({ type: 'info', title, description }),
    }
}

// ── Provider ───────────────────────────────────────────────────────────────

const icons: Record<ToastType, React.ElementType> = {
    success: CheckCircle,
    error: XCircle,
    info: Info,
}

const iconColors: Record<ToastType, string> = {
    success: 'text-green-500',
    error: 'text-destructive',
    info: 'text-blue-500',
}

export function Toaster() {
    const [toasts, setToasts] = React.useState<Toast[]>([])

    // Expose dispatch so useToast() can call it
    React.useEffect(() => {
        _dispatch = (toast) => {
            const id = Math.random().toString(36).slice(2)
            setToasts((prev) => [...prev, { ...toast, id }])
        }
        return () => { _dispatch = null }
    }, [])

    const remove = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id))

    return (
        <ToastPrimitives.Provider swipeDirection="right" duration={4000}>
            {toasts.map((toast) => {
                const Icon = icons[toast.type]
                return (
                    <ToastPrimitives.Root
                        key={toast.id}
                        open
                        onOpenChange={(open) => !open && remove(toast.id)}
                        className={cn(
                            'group pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-xl border',
                            'bg-card/95 p-4 shadow-lg backdrop-blur-sm',
                            'data-[state=open]:animate-in data-[state=closed]:animate-out',
                            'data-[state=closed]:fade-out-80 data-[state=open]:fade-in-0',
                            'data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-right-full',
                            'transition-all duration-200'
                        )}
                    >
                        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconColors[toast.type])} />
                        <div className="flex-1 min-w-0">
                            <ToastPrimitives.Title className="text-sm font-medium">
                                {toast.title}
                            </ToastPrimitives.Title>
                            {toast.description && (
                                <ToastPrimitives.Description className="mt-0.5 text-xs text-muted-foreground">
                                    {toast.description}
                                </ToastPrimitives.Description>
                            )}
                        </div>
                        <ToastPrimitives.Close
                            className="shrink-0 rounded-md p-1 text-muted-foreground/60 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                            onClick={() => remove(toast.id)}
                        >
                            <X className="h-3.5 w-3.5" />
                        </ToastPrimitives.Close>
                    </ToastPrimitives.Root>
                )
            })}
            <ToastPrimitives.Viewport className="fixed bottom-4 right-4 z-[100] flex w-[360px] flex-col gap-2" />
        </ToastPrimitives.Provider>
    )
}
