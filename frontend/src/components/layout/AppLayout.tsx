import { useState, type ReactNode } from 'react'
import { Box } from '@mui/material'
import { Sidebar } from './Sidebar'
import { BreadcrumbProvider } from './BreadcrumbContext'
import { BreadcrumbsBar } from './BreadcrumbsBar'
import { ToastProvider } from '../common/ToastContext'

const SIDEBAR_STORAGE_KEY = 'jobshop_sidebar_open'

function getInitialSidebarState(): boolean {
  try {
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (saved !== null) return saved === 'true'
  } catch {
    // Ignore storage access errors.
  }
  return true
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(getInitialSidebarState)

  const handleToggle = () => {
    setSidebarOpen((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {
        // Ignore storage access errors.
      }
      return next
    })
  }

  return (
    <ToastProvider>
      <BreadcrumbProvider>
        <Box
          sx={{
            display: 'flex',
            width: '100%',
            minHeight: '100vh',
            backgroundColor: '#f8f9fa',
          }}
        >
          <Sidebar open={sidebarOpen} onToggle={handleToggle} />

          <Box
            component="main"
            sx={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              padding: { xs: '16px', md: '24px 40px 32px' },
              boxSizing: 'border-box',
              transition: 'padding 240ms cubic-bezier(0.4, 0, 0.2, 1)',
            }}
          >
            <BreadcrumbsBar />
            {children}
          </Box>
        </Box>
      </BreadcrumbProvider>
    </ToastProvider>
  )
}
