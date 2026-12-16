import { Link } from 'react-router-dom'
import { Box, Typography, Button, Divider, Chip } from '@mui/material'
import { PageCard } from '../components/CommonComponents'

interface ModuleCardConfig {
  title: string
  badge: string
  badgeVariant: 'active' | 'coming-soon' | 'dependency'
  description: string
  ctaLabel: string
  to?: string
}

const SECTIONS: Array<{ heading: string; cards: ModuleCardConfig[] }> = [
  {
    heading: '1. Core Foundations (Independent)',
    cards: [
      {
        title: 'Configurations',
        badge: 'Active',
        badgeVariant: 'active',
        description:
          'Manage factory layouts, DAG templates, upload JSON configurations, and inspect machine parameters.',
        ctaLabel: 'Open Configurations →',
        to: '/configs',
      },
      {
        title: 'Strategies',
        badge: 'Coming Soon',
        badgeVariant: 'coming-soon',
        description:
          'Configure metaheuristics, genetic algorithm parameters, mutation rates, and DAG optimization rules.',
        ctaLabel: 'Configure Strategies',
      },
    ],
  },
  {
    heading: '2. Optimization Pipeline (Derived & Synthesis)',
    cards: [
      {
        title: 'Problems',
        badge: 'Depends on: Config',
        badgeVariant: 'dependency',
        description:
          'Define multi-objective JSSP problem instances, constraints, time windows, and resource limitations.',
        ctaLabel: 'View Problems',
      },
      {
        title: 'Solutions',
        badge: 'Problem + Strategy',
        badgeVariant: 'dependency',
        description:
          'Inspect computed manufacturing schedules, sequence graphs, and strongly connected operation flows.',
        ctaLabel: 'View Solutions',
      },
    ],
  },
  {
    heading: '3. Monitoring & Analytics',
    cards: [
      {
        title: 'Dashboards',
        badge: 'Coming Soon',
        badgeVariant: 'coming-soon',
        description:
          'Real-time analytics, performance metrics, convergence charts, and manufactory throughput stats.',
        ctaLabel: 'Open Dashboards',
      },
    ],
  },
]

const BADGE_STYLES: Record<ModuleCardConfig['badgeVariant'], object> = {
  active: { bgcolor: '#e8f5e9', color: '#2e7d32', fontSize: '12px' },
  'coming-soon': {
    background: '#f1f3f4',
    color: '#5f6368',
    fontSize: '11px',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  dependency: {
    background: '#e8f0fe',
    color: '#1a73e8',
    fontSize: '11px',
    letterSpacing: '0.3px',
  },
}

function ModuleCard({ card }: { card: ModuleCardConfig }) {
  const isActive = Boolean(card.to)

  return (
    <Box
      sx={{
        background: isActive ? '#f8f9fa' : '#ffffff',
        border: isActive ? '1px solid #2e7d32' : '1px solid #dadce0',
        borderRadius: '8px',
        padding: '24px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxShadow: isActive ? '0 2px 8px rgba(46, 125, 50, 0.1)' : 'none',
      }}
    >
      <Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: '18px', color: '#202124', fontWeight: 600, margin: 0 }}>
            {card.title}
          </Typography>
          <Chip
            label={card.badge}
            size="small"
            sx={{ fontWeight: 500, borderRadius: '4px', ...BADGE_STYLES[card.badgeVariant] }}
          />
        </Box>
        <Typography variant="body2" sx={{ mb: '20px', color: '#5f6368', lineHeight: '1.4', fontSize: '14px' }}>
          {card.description}
        </Typography>
      </Box>

      {card.to ? (
        <Button
          component={Link}
          to={card.to}
          variant="contained"
          sx={{
            backgroundColor: '#2e7d32',
            '&:hover': { backgroundColor: '#1b5e20' },
            textTransform: 'none',
            textAlign: 'center',
            display: 'block',
            width: '100%',
            borderRadius: '6px',
            padding: '10px 20px',
            fontSize: '14px',
            fontWeight: 500,
            boxShadow: 'none',
          }}
        >
          {card.ctaLabel}
        </Button>
      ) : (
        <Button
          variant="contained"
          disabled
          sx={{
            width: '100%',
            textTransform: 'none',
            cursor: 'not-allowed',
            backgroundColor: '#f1f3f4',
            color: '#80868b',
            boxShadow: 'none',
            borderRadius: '6px',
            padding: '10px 20px',
            fontSize: '14px',
            fontWeight: 500,
            '&.Mui-disabled': {
              backgroundColor: '#f1f3f4',
              color: '#80868b',
            },
          }}
        >
          {card.ctaLabel}
        </Button>
      )}
    </Box>
  )
}

export function HomePage() {
  return (
    <PageCard>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontSize: '32px', fontWeight: '500', color: '#202124', margin: 0 }}>
            JobShop Control Center
          </Typography>
          <Typography variant="body2" sx={{ mt: '4px', color: '#5f6368', fontSize: '14px' }}>
            Advanced JSSP Optimization &amp; Factory Configuration Management System
          </Typography>
        </Box>
      </Box>

      <Divider sx={{ borderTop: '1px solid #e0e0e0', m: 0 }} />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {SECTIONS.map((section) => (
          <Box key={section.heading}>
            <Typography
              variant="subtitle2"
              sx={{
                mb: '12px',
                fontSize: '13px',
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
                color: '#5f6368',
                fontWeight: 600,
              }}
            >
              {section.heading}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: '20px' }}>
              {section.cards.map((card) => (
                <ModuleCard key={card.title} card={card} />
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </PageCard>
  )
}
