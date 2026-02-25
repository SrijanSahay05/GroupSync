import { BrowserRouter } from 'react-router-dom'
import AppRouter from '@/router/AppRouter'
import { Toaster } from '@/components/ui/toaster'
import { useEffect } from 'react'
import { useUIStore } from '@/stores/uiStore'

/** Apply persisted dark/light theme to <html> on first mount */
function ThemeInitializer() {
  const theme = useUIStore((s) => s.theme)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeInitializer />
      <AppRouter />
      <Toaster />
    </BrowserRouter>
  )
}
