import { Link, useLocation } from 'react-router-dom'
import {
  Box,
  Chip,
  Divider,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material'
import HomeIcon from '@mui/icons-material/Home'
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturing'
import AddBoxIcon from '@mui/icons-material/AddBox'
import TuneIcon from '@mui/icons-material/Tune'
import AssignmentIcon from '@mui/icons-material/Assignment'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import InsightsIcon from '@mui/icons-material/Insights'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import MenuIcon from '@mui/icons-material/Menu'

export const SIDEBAR_EXPANDED_WIDTH = 256
export const SIDEBAR_COLLAPSED_WIDTH = 68

interface NavItem {
  label: string
  to?: string
  icon: React.ReactNode
  exact?: boolean
  badge?: string
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Overview', to: '/', icon: <HomeIcon fontSize="small" />, exact: true },
      {
        label: 'Configurations',
        to: '/configs',
        icon: <PrecisionManufacturingIcon fontSize="small" />,
      },
      {
        label: 'New Config',
        to: '/configs/new',
        icon: <AddBoxIcon fontSize="small" />,
        exact: true,
      },
    ],
  },
  {
    title: 'Pipeline',
    items: [
      { label: 'Problems', to: '/problems', icon: <AssignmentIcon fontSize="small" /> },
      { label: 'Solvers', to: '/solvers', icon: <TuneIcon fontSize="small" /> },
      { label: 'Runs & Solutions', to: '/runs', icon: <AccountTreeIcon fontSize="small" /> },
    ],
  },
  {
    title: 'Monitoring',
    items: [{ label: 'Dashboards', icon: <InsightsIcon fontSize="small" />, badge: 'Soon' }],
  },
]

interface SidebarProps {
  open: boolean
  onToggle: () => void
}

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (!item.to) return false
  if (item.exact) return pathname === item.to
  if (item.to === '/configs') {
    return pathname === '/configs' || (pathname.startsWith('/configs/') && pathname !== '/configs/new')
  }
  if (item.to === '/runs') {
    return (
      pathname.startsWith('/runs') ||
      pathname.startsWith('/run-sets') ||
      pathname.startsWith('/batches')
    )
  }
  return pathname.startsWith(item.to)
}

export function Sidebar({ open, onToggle }: SidebarProps) {
  const { pathname } = useLocation()

  return (
    <Box
      component="aside"
      sx={{
        width: open ? SIDEBAR_EXPANDED_WIDTH : SIDEBAR_COLLAPSED_WIDTH,
        flexShrink: 0,
        height: '100vh',
        position: 'sticky',
        top: 0,
        backgroundColor: '#ffffff',
        borderRight: '1px solid #e0e0e0',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 240ms cubic-bezier(0.4, 0, 0.2, 1)',
        zIndex: 100,
      }}
    >
      {/* Brand Header + Toggle */}
      <Box
        sx={{
          height: '64px',
          px: open ? '16px' : '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: open ? 'space-between' : 'center',
          flexShrink: 0,
          transition: 'padding 240ms cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        {open && (
          <Box
            component={Link}
            to="/"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              textDecoration: 'none',
              minWidth: 0,
            }}
          >
            <Box
              sx={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#2e7d32',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '14px',
                flexShrink: 0,
              }}
            >
              JS
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: '15px',
                  fontWeight: 700,
                  color: '#202124',
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                }}
              >
                JobShop
              </Typography>
              <Typography
                sx={{
                  fontSize: '11px',
                  color: '#5f6368',
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                }}
              >
                Control Center
              </Typography>
            </Box>
          </Box>
        )}

        <Tooltip title={open ? 'Collapse sidebar' : 'Expand sidebar'} placement="right">
          <IconButton
            onClick={onToggle}
            size="small"
            aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
            sx={{
              color: '#5f6368',
              borderRadius: '8px',
              '&:hover': { backgroundColor: '#f1f3f4', color: '#202124' },
            }}
          >
            {open ? <ChevronLeftIcon fontSize="small" /> : <MenuIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Box>

      <Divider sx={{ borderColor: '#e0e0e0' }} />

      {/* Navigation Groups */}
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          py: '12px',
          px: '10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {NAV_GROUPS.map((group) => (
          <Box key={group.title} sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {open ? (
              <Typography
                sx={{
                  px: '10px',
                  pb: '4px',
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                  color: '#80868b',
                  whiteSpace: 'nowrap',
                }}
              >
                {group.title}
              </Typography>
            ) : (
              <Divider sx={{ my: '4px', borderColor: '#f1f3f4' }} />
            )}

            {group.items.map((item) => {
              const active = isRouteActive(pathname, item)
              const disabled = !item.to

              const content = (
                <Box
                  component={item.to ? Link : 'div'}
                  to={item.to}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: open ? 'space-between' : 'center',
                    gap: '12px',
                    px: open ? '12px' : '0px',
                    height: '40px',
                    borderRadius: '8px',
                    textDecoration: 'none',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    backgroundColor: active ? '#e8f5e9' : 'transparent',
                    color: disabled ? '#9aa0a6' : active ? '#2e7d32' : '#3c4043',
                    fontWeight: active ? 600 : 500,
                    transition: 'background-color 150ms ease, color 150ms ease',
                    '&:hover': disabled
                      ? {}
                      : {
                          backgroundColor: active ? '#e8f5e9' : '#f1f3f4',
                          color: active ? '#2e7d32' : '#202124',
                        },
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      minWidth: 0,
                    }}
                  >
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {item.icon}
                    </Box>
                    {open && (
                      <Typography
                        sx={{
                          fontSize: '14px',
                          fontWeight: 'inherit',
                          color: 'inherit',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {item.label}
                      </Typography>
                    )}
                  </Box>

                  {open && item.badge && (
                    <Chip
                      label={item.badge}
                      size="small"
                      sx={{
                        height: '18px',
                        fontSize: '10px',
                        fontWeight: 600,
                        backgroundColor: '#f1f3f4',
                        color: '#80868b',
                        borderRadius: '4px',
                        '& .MuiChip-label': { px: '6px' },
                      }}
                    />
                  )}
                </Box>
              )

              return open ? (
                <Box key={item.label}>{content}</Box>
              ) : (
                <Tooltip
                  key={item.label}
                  title={item.badge ? `${item.label} (${item.badge})` : item.label}
                  placement="right"
                >
                  <Box>{content}</Box>
                </Tooltip>
              )
            })}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
