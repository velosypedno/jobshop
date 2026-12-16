import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Box, Chip, Typography } from '@mui/material'
import type { OpTemplateError } from '../../api/errors'
import type { GraphOperation } from './graphValidationIndex'

export interface MachineNodeData {
  op: GraphOperation
  machineColor: string
  opError?: OpTemplateError
  isInCycle: boolean
  hasSelfLoop: boolean
  [key: string]: unknown
}

export const MachineNode = memo(({ data }: NodeProps) => {
  const { op, machineColor, opError, isInCycle, hasSelfLoop } = data as MachineNodeData
  const hasIssue = Boolean(opError || isInCycle || hasSelfLoop)
  const borderColor = hasIssue ? '#d93025' : '#dadce0'
  const accentColor = hasIssue ? '#d93025' : machineColor

  const issueTags: string[] = []
  if (hasSelfLoop) issueTags.push('Self-loop')
  else if (isInCycle) issueTags.push('Cycle')
  if (opError?.empty_name) issueTags.push('Empty name')
  if (opError?.invalid_processing_time) issueTags.push('Invalid time')
  if (opError?.missing_machine_type !== undefined) {
    issueTags.push(`Missing machine #${opError.missing_machine_type}`)
  }

  return (
    <Box
      sx={{
        p: '14px 16px',
        borderRadius: '8px',
        backgroundColor: hasIssue ? '#fef7f6' : '#fff',
        border: `1.5px solid ${borderColor}`,
        borderLeft: `5px solid ${accentColor}`,
        boxShadow: hasIssue
          ? '0 4px 12px rgba(217, 48, 37, 0.14)'
          : '0 4px 12px rgba(0, 0, 0, 0.08)',
        width: '240px',
        boxSizing: 'border-box',
        position: 'relative',
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: hasIssue ? '#d93025' : '#9aa0a6',
          width: '8px',
          height: '8px',
          left: '-4px',
          top: '50%',
          transform: 'translateY(-50%)',
          border: '2px solid #fff',
          borderRadius: '50%',
        }}
      />
      <Handle
        type="source"
        position={Position.Right}
        style={{
          background: hasIssue ? '#d93025' : '#9aa0a6',
          width: '8px',
          height: '8px',
          right: '-4px',
          top: '50%',
          transform: 'translateY(-50%)',
          border: '2px solid #fff',
          borderRadius: '50%',
        }}
      />

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: '4px' }}>
        <Typography sx={{ fontSize: '11px', fontWeight: 700, color: '#5f6368' }}>
          Op #{op.id}
        </Typography>
        <Typography
          sx={{
            fontSize: '10px',
            fontWeight: 600,
            color: opError?.missing_machine_type !== undefined ? '#c5221f' : machineColor,
            backgroundColor:
              opError?.missing_machine_type !== undefined ? '#fce8e6' : `${machineColor}15`,
            padding: '2px 6px',
            borderRadius: '4px',
          }}
        >
          Type {op.machine_type}
        </Typography>
      </Box>

      <Typography
        sx={{
          fontSize: '13px',
          fontWeight: 600,
          color: op.name.trim() ? '#202124' : '#c5221f',
          fontStyle: op.name.trim() ? 'normal' : 'italic',
          mb: '6px',
          lineHeight: 1.3,
        }}
      >
        {op.name.trim() ? op.name : '(empty name)'}
      </Typography>

      <Typography
        sx={{
          fontSize: '12px',
          color: opError?.invalid_processing_time ? '#c5221f' : '#2e7d32',
          fontWeight: 500,
        }}
      >
        ⏱ {op.processing_time}
      </Typography>

      {issueTags.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px', mt: '8px' }}>
          {issueTags.map((tag) => (
            <Chip
              key={tag}
              label={tag}
              size="small"
              sx={{
                height: '18px',
                fontSize: '10px',
                fontWeight: 600,
                backgroundColor: '#fce8e6',
                color: '#a50e0e',
                border: '1px solid #f28b82',
                borderRadius: '4px',
                '& .MuiChip-label': { px: '6px' },
              }}
            />
          ))}
        </Box>
      )}
    </Box>
  )
})

MachineNode.displayName = 'MachineNode'

export const customNodeTypes = {
  machineNode: MachineNode,
}
