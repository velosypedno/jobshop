import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Box, Chip, Typography } from '@mui/material'
import type { OpModeError, OpTemplateError } from '../../api/errors'
import { getOpProcessingOptions, type GraphOperation } from './graphValidationIndex'

export interface MachineNodeData {
  op: GraphOperation
  machineColor: string
  machineColorMap: Record<number, string>
  opError?: OpTemplateError
  isInCycle: boolean
  hasSelfLoop: boolean
  [key: string]: unknown
}

export const MachineNode = memo(({ data }: NodeProps) => {
  const { op, machineColor, machineColorMap, opError, isInCycle, hasSelfLoop } =
    data as MachineNodeData
  const options = getOpProcessingOptions(op)
  const hasIssue = Boolean(opError || isInCycle || hasSelfLoop)
  const borderColor = hasIssue ? '#d93025' : '#dadce0'
  const accentColor = hasIssue ? '#d93025' : machineColor

  const modeErrorByIndex = new Map<number, OpModeError>()
  for (const me of opError?.mode_errors ?? []) {
    modeErrorByIndex.set(me.index, me)
  }
  const duplicateTypes = new Set<number>(
    (opError?.duplicate_machine_types ?? []).map((d) => d.machine_type),
  )

  const issueTags: string[] = []
  if (hasSelfLoop) issueTags.push('Self-loop')
  else if (isInCycle) issueTags.push('Cycle')
  if (opError?.empty_name) issueTags.push('Empty name')
  if (opError?.empty_modes) issueTags.push('No options')
  if (opError?.duplicate_machine_types?.length) issueTags.push('Duplicate machine type')
  const hasInvalidTime =
    Boolean(opError?.invalid_processing_time) ||
    Boolean(opError?.mode_errors?.some((m) => m.invalid_processing_time))
  const hasMissingMachine =
    opError?.missing_machine_type !== undefined ||
    Boolean(opError?.mode_errors?.some((m) => m.missing_machine_type))
  if (hasInvalidTime) issueTags.push('Invalid time')
  if (hasMissingMachine) issueTags.push('Missing machine')

  const isSingleMode = options.length === 1
  const singleOpt = isSingleMode ? options[0] : null
  const singleModeErr = isSingleMode ? modeErrorByIndex.get(0) : undefined
  const singleMissing =
    Boolean(singleModeErr?.missing_machine_type) || opError?.missing_machine_type !== undefined
  const singleInvalidTime =
    Boolean(singleModeErr?.invalid_processing_time) || Boolean(opError?.invalid_processing_time)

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
        {singleOpt ? (
          <Typography
            sx={{
              fontSize: '10px',
              fontWeight: 600,
              color: singleMissing ? '#c5221f' : machineColor,
              backgroundColor: singleMissing ? '#fce8e6' : `${machineColor}15`,
              padding: '2px 6px',
              borderRadius: '4px',
            }}
          >
            Type {singleOpt.machine_type}
          </Typography>
        ) : (
          <Typography
            sx={{
              fontSize: '10px',
              fontWeight: 600,
              color: options.length === 0 ? '#c5221f' : '#3c4043',
              backgroundColor: options.length === 0 ? '#fce8e6' : '#f1f3f4',
              padding: '2px 6px',
              borderRadius: '4px',
            }}
          >
            {options.length === 0 ? '0 modes' : `${options.length} modes`}
          </Typography>
        )}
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

      {singleOpt ? (
        <Typography
          sx={{
            fontSize: '12px',
            color: singleInvalidTime ? '#c5221f' : '#2e7d32',
            fontWeight: 500,
          }}
        >
          ⏱ {singleOpt.processing_time}
        </Typography>
      ) : options.length > 1 ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {options.map((opt, idx) => {
            const mColor = machineColorMap[opt.machine_type] || '#5f6368'
            const mErr = modeErrorByIndex.get(idx)
            const isDup = duplicateTypes.has(opt.machine_type)
            const typeErr = Boolean(mErr?.missing_machine_type) || isDup
            const timeErr = Boolean(mErr?.invalid_processing_time)

            return (
              <Box
                key={`${opt.machine_type}-${idx}`}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  px: '6px',
                  py: '2px',
                  borderRadius: '4px',
                  backgroundColor: typeErr ? '#fce8e6' : `${mColor}12`,
                  border: `1px solid ${typeErr ? '#f28b82' : `${mColor}35`}`,
                }}
              >
                <Typography
                  sx={{
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: typeErr ? '#c5221f' : mColor,
                    whiteSpace: 'nowrap',
                  }}
                >
                  Type {opt.machine_type}
                </Typography>
                <Typography
                  sx={{
                    fontSize: '11px',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                    color: timeErr ? '#c5221f' : '#2e7d32',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ⏱ {opt.processing_time}
                </Typography>
              </Box>
            )
          })}
        </Box>
      ) : (
        <Typography sx={{ fontSize: '11.5px', color: '#c5221f', fontStyle: 'italic' }}>
          No processing options
        </Typography>
      )}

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
