import { Link, useNavigate } from 'react-router-dom'
import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturing'
import AssignmentIcon from '@mui/icons-material/Assignment'
import TuneIcon from '@mui/icons-material/Tune'
import AccountTreeIcon from '@mui/icons-material/AccountTree'

interface WorkspaceEntitiesCardProps {
  loading: boolean
  totalConfigs: number
  validConfigs: number
  invalidConfigs: number
  problemsCount: number
  solversCount: number
  buildersCount: number
  runsCount: number
  batchesCount: number
}

interface EntityCardItem {
  key: string
  title: string
  subtitle: string
  metric: string
  to: string
  createTo: string
  createLabel: string
  accent: string
  icon: React.ReactNode
}

export function WorkspaceEntitiesCard({
  loading,
  totalConfigs,
  validConfigs,
  invalidConfigs,
  problemsCount,
  solversCount,
  buildersCount,
  runsCount,
  batchesCount,
}: WorkspaceEntitiesCardProps) {
  const navigate = useNavigate()

  const entities: EntityCardItem[] = [
    {
      key: 'configs',
      title: 'Configurations',
      subtitle: 'DAGs & Machines',
      metric: loading
        ? '…'
        : `${validConfigs}/${totalConfigs} valid${invalidConfigs > 0 ? ` · ${invalidConfigs} err` : ''}`,
      to: '/configs',
      createTo: '/configs/new',
      createLabel: 'New Configuration',
      accent: '#2e7d32',
      icon: <PrecisionManufacturingIcon sx={{ fontSize: '18px' }} />,
    },
    {
      key: 'problems',
      title: 'Problems',
      subtitle: 'Orders & Job Sets',
      metric: loading ? '…' : `${problemsCount} created`,
      to: '/problems',
      createTo: '/problems/new',
      createLabel: 'New Problem',
      accent: '#1a73e8',
      icon: <AssignmentIcon sx={{ fontSize: '18px' }} />,
    },
    {
      key: 'solvers',
      title: 'Solvers',
      subtitle: 'Presets & Registry',
      metric: loading ? '…' : `${solversCount} saved · ${buildersCount} builders`,
      to: '/solvers',
      createTo: '/solvers/new',
      createLabel: 'New Solver',
      accent: '#7627bb',
      icon: <TuneIcon sx={{ fontSize: '18px' }} />,
    },
    {
      key: 'runs',
      title: 'Runs & Solutions',
      subtitle: 'Batches & Schedules',
      metric: loading ? '…' : `${runsCount} runs · ${batchesCount} batches`,
      to: '/runs',
      createTo: '/runs/new',
      createLabel: 'Launch Run / Batch',
      accent: '#00796b',
      icon: <AccountTreeIcon sx={{ fontSize: '18px' }} />,
    },
  ]

  return (
    <Box
      sx={{
        backgroundColor: '#ffffff',
        border: '1px solid #e0e0e0',
        borderRadius: '14px',
        p: { xs: '18px', md: '20px 24px' },
        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <Typography
          sx={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#3c4043',
            textTransform: 'uppercase',
            letterSpacing: '0.7px',
          }}
        >
          Workspace Entities
        </Typography>
        <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
          Click any entity to open or use + to create directly
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' },
          gap: '12px',
        }}
      >
        {entities.map((entity) => (
          <Box
            key={entity.key}
            component={Link}
            to={entity.to}
            sx={{
              minWidth: 0,
              textDecoration: 'none',
              p: '14px 16px',
              borderRadius: '10px',
              border: '1px solid #e0e0e0',
              borderTop: `3px solid ${entity.accent}`,
              backgroundColor: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '10px',
              transition: 'transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease',
              '&:hover': {
                transform: 'translateY(-2px)',
                boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                borderColor: entity.accent,
              },
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
              <Box
                sx={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  backgroundColor: `${entity.accent}14`,
                  color: entity.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {entity.icon}
              </Box>

              <Tooltip title={entity.createLabel}>
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    navigate(entity.createTo)
                  }}
                  sx={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '6px',
                    backgroundColor: '#f1f3f4',
                    color: '#3c4043',
                    '&:hover': { backgroundColor: entity.accent, color: '#ffffff' },
                  }}
                >
                  <AddIcon sx={{ fontSize: '16px' }} />
                </IconButton>
              </Tooltip>
            </Box>

            <Box>
              <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
                {entity.title}
              </Typography>
              <Typography sx={{ fontSize: '12px', color: '#80868b' }}>
                {entity.subtitle}
              </Typography>
            </Box>

            <Typography
              sx={{
                fontSize: '12px',
                fontWeight: 600,
                color: entity.accent,
                pt: '8px',
                borderTop: '1px solid #f1f3f4',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {entity.metric}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
