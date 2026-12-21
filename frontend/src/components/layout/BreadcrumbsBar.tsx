import { Link, useLocation } from 'react-router-dom'
import { Box, Breadcrumbs, Typography } from '@mui/material'
import NavigateNextIcon from '@mui/icons-material/NavigateNext'
import { useBreadcrumbState, type BreadcrumbItem } from './BreadcrumbContext'

function resolveDefaultBreadcrumbs(pathname: string): BreadcrumbItem[] {
  if (pathname === '/') {
    return []
  }

  if (pathname === '/configs') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Configurations' },
    ]
  }

  if (pathname === '/configs/new') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Configurations', to: '/configs' },
      { label: 'New Configuration' },
    ]
  }

  if (pathname.startsWith('/configs/')) {
    const id = pathname.slice('/configs/'.length)
    return [
      { label: 'Home', to: '/' },
      { label: 'Configurations', to: '/configs' },
      { label: id.length > 12 ? `${id.slice(0, 8)}…` : id },
    ]
  }

  if (pathname === '/problems') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Problems' },
    ]
  }

  if (pathname === '/problems/new') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Problems', to: '/problems' },
      { label: 'New Problem' },
    ]
  }

  if (pathname.startsWith('/problems/')) {
    const id = pathname.slice('/problems/'.length)
    return [
      { label: 'Home', to: '/' },
      { label: 'Problems', to: '/problems' },
      { label: id.length > 12 ? `${id.slice(0, 8)}…` : id },
    ]
  }

  if (pathname === '/solvers') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Solvers' },
    ]
  }

  if (pathname === '/solvers/new') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Solvers', to: '/solvers' },
      { label: 'New Solver' },
    ]
  }

  if (pathname.startsWith('/solvers/')) {
    const id = pathname.slice('/solvers/'.length)
    return [
      { label: 'Home', to: '/' },
      { label: 'Solvers', to: '/solvers' },
      { label: id.length > 12 ? `${id.slice(0, 8)}…` : id },
    ]
  }

  if (pathname === '/runs') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions' },
    ]
  }

  if (pathname === '/runs/new') {
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs' },
      { label: 'Launch Run Set / Batch' },
    ]
  }

  if (pathname.startsWith('/run-sets/')) {
    const id = pathname.slice('/run-sets/'.length)
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs' },
      { label: id.length > 12 ? `${id.slice(0, 8)}…` : id },
    ]
  }

  if (pathname.startsWith('/runs/')) {
    const id = pathname.slice('/runs/'.length)
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs?tab=runs' },
      { label: id.length > 12 ? `${id.slice(0, 8)}…` : id },
    ]
  }

  if (pathname.startsWith('/batches/')) {
    const id = pathname.slice('/batches/'.length)
    return [
      { label: 'Home', to: '/' },
      { label: 'Runs & Solutions', to: '/runs?tab=batches' },
      { label: id.length > 12 ? `${id.slice(0, 8)}…` : id },
    ]
  }

  return [{ label: 'Home', to: '/' }]
}

export function BreadcrumbsBar() {
  const { pathname } = useLocation()
  const customItems = useBreadcrumbState()

  if (pathname === '/') {
    return null
  }

  const items = customItems ?? resolveDefaultBreadcrumbs(pathname)
  if (items.length === 0) {
    return null
  }

  return (
    <Box sx={{ mb: '14px', px: '2px' }}>
      <Breadcrumbs
        aria-label="breadcrumb"
        separator={<NavigateNextIcon sx={{ fontSize: '16px', color: '#9aa0a6' }} />}
        sx={{ '& .MuiBreadcrumbs-ol': { alignItems: 'center' } }}
      >
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1
          if (isLast || !item.to) {
            return (
              <Typography
                key={`${idx}-${item.label}`}
                sx={{
                  fontSize: '13px',
                  fontWeight: isLast ? 600 : 500,
                  color: isLast ? '#202124' : '#5f6368',
                }}
              >
                {item.label}
              </Typography>
            )
          }

          return (
            <Box
              key={`${idx}-${item.label}`}
              component={Link}
              to={item.to}
              sx={{
                fontSize: '13px',
                fontWeight: 500,
                color: '#5f6368',
                textDecoration: 'none',
                transition: 'color 150ms ease',
                '&:hover': {
                  color: '#2e7d32',
                  textDecoration: 'underline',
                },
              }}
            >
              {item.label}
            </Box>
          )
        })}
      </Breadcrumbs>
    </Box>
  )
}
