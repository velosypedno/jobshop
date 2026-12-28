import { useMemo } from 'react'
import {
  Alert,
  Box,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import TimerIcon from '@mui/icons-material/Timer'
import type { JobTemplateError, OpModeError } from '../../api/errors'
import {
  buildGraphValidationIndex,
  getOpProcessingOptions,
  isEdgeInCycle,
  type GraphEdge,
  type GraphOperation,
  type GraphValidationIndex,
} from '../graph/graphValidationIndex'

interface OperationsListViewProps {
  operations: GraphOperation[]
  edges: GraphEdge[]
  machineColorMap: Record<number, string>
  machineNameMap: Record<number, string>
  templateError?: JobTemplateError | null
}

const HEADER_CELL_SX = {
  color: '#5f6368',
  fontWeight: 600,
  fontSize: '12px',
  backgroundColor: '#f8f9fa',
  borderBottom: '1px solid #e0e0e0',
  py: '10px',
  px: '14px',
  whiteSpace: 'nowrap',
}

function ListWarningsBanner({
  index,
  templateError,
}: {
  index: GraphValidationIndex
  templateError?: JobTemplateError | null
}) {
  const hasCycles = index.cycles.length > 0
  const hasUnknownEdges = index.unknownEdges.length > 0
  const hasDuplicateEdges = index.duplicateEdges.length > 0
  const hasOpErrors = index.opErrorsById.size > 0
  const hasEmptyName = Boolean(templateError?.empty_name)
  const hasEmptyOps = Boolean(templateError?.empty_ops)

  if (
    !hasCycles &&
    !hasUnknownEdges &&
    !hasDuplicateEdges &&
    !hasOpErrors &&
    !hasEmptyName &&
    !hasEmptyOps
  ) {
    return null
  }

  return (
    <Alert
      severity="warning"
      sx={{
        borderRadius: '8px',
        border: '1px solid #fdd663',
        backgroundColor: '#fef7e0',
        color: '#5f4300',
        '& .MuiAlert-message': { width: '100%' },
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography sx={{ fontSize: '13px', fontWeight: 600 }}>
          Validation warnings for this job template:
        </Typography>

        {hasEmptyName && (
          <Typography sx={{ fontSize: '12px' }}>• Job template name is empty.</Typography>
        )}

        {hasEmptyOps && (
          <Typography sx={{ fontSize: '12px' }}>
            • Job template has no operations defined.
          </Typography>
        )}

        {hasCycles && (
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
            <Typography sx={{ fontSize: '12px' }}>• Cyclic SCCs:</Typography>
            {index.cycles.map((scc, idx) => (
              <Chip
                key={`${idx}-${scc.join('-')}`}
                label={scc.length === 1 ? `Self-loop [${scc[0]}]` : `{${scc.join(', ')}}`}
                size="small"
                sx={{
                  height: '20px',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  backgroundColor: '#fce8e6',
                  color: '#a50e0e',
                  borderRadius: '4px',
                }}
              />
            ))}
          </Box>
        )}

        {hasUnknownEdges && (
          <Typography sx={{ fontSize: '12px' }}>
            • {index.unknownEdges.length} edge(s) reference unknown operations:{' '}
            {index.unknownEdges.map((e) => `#${e.edge_index} (${e.from}→${e.to})`).join(', ')}
          </Typography>
        )}

        {hasDuplicateEdges && (
          <Typography sx={{ fontSize: '12px' }}>
            • {index.duplicateEdges.length} duplicate edge group(s):{' '}
            {index.duplicateEdges
              .map((d) => `${d.from}→${d.to} [${d.edge_indices.join(', ')}]`)
              .join('; ')}
          </Typography>
        )}

        {hasOpErrors && (
          <Typography sx={{ fontSize: '12px' }}>
            • {index.opErrorsById.size} operation(s) have configuration errors (highlighted below).
          </Typography>
        )}
      </Box>
    </Alert>
  )
}

export function OperationsListView({
  operations,
  edges,
  machineColorMap,
  machineNameMap,
  templateError,
}: OperationsListViewProps) {
  const validationIndex = useMemo(
    () => buildGraphValidationIndex(templateError),
    [templateError],
  )

  const { incomingMap, outgoingMap } = useMemo(() => {
    const incoming = new Map<number, number[]>()
    const outgoing = new Map<number, number[]>()

    for (const op of operations) {
      incoming.set(op.id, [])
      outgoing.set(op.id, [])
    }

    edges.forEach((edge, idx) => {
      if (validationIndex.unknownEdgeIndices.has(idx)) return
      if (validationIndex.duplicateExtraEdgeIndices.has(idx)) return

      const outList = outgoing.get(edge.from_op_id)
      const inList = incoming.get(edge.to_op_id)
      if (outList && inList) {
        outList.push(edge.to_op_id)
        inList.push(edge.from_op_id)
      }
    })

    return { incomingMap: incoming, outgoingMap: outgoing }
  }, [operations, edges, validationIndex])

  const unknownEdgeByIndex = useMemo(() => {
    const map = new Map<number, (typeof validationIndex.unknownEdges)[number]>()
    for (const ue of validationIndex.unknownEdges) {
      map.set(ue.edge_index, ue)
    }
    return map
  }, [validationIndex])

  const duplicateEdgeIndicesAll = useMemo(() => {
    const set = new Set<number>()
    for (const dup of validationIndex.duplicateEdges) {
      for (const idx of dup.edge_indices) {
        set.add(idx)
      }
    }
    return set
  }, [validationIndex])

  const cyclicEdgeCount = useMemo(
    () =>
      edges.filter(
        (e, idx) =>
          !validationIndex.unknownEdgeIndices.has(idx) &&
          isEdgeInCycle(e.from_op_id, e.to_op_id, validationIndex),
      ).length,
    [edges, validationIndex],
  )

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <ListWarningsBanner index={validationIndex} templateError={templateError} />

      {/* Operations Table */}
      {operations.length === 0 ? (
        <Box
          sx={{
            p: '24px',
            borderRadius: '8px',
            border: '1px dashed #dadce0',
            backgroundColor: '#f8f9fa',
            textAlign: 'center',
            color: '#5f6368',
            fontSize: '13px',
          }}
        >
          No operations defined in this template.
        </Box>
      ) : (
        <TableContainer
          sx={{
            border: '1px solid #e0e0e0',
            borderRadius: '8px',
            overflowX: 'auto',
          }}
        >
          <Table size="small" sx={{ width: '100%' }}>
            <TableHead>
              <TableRow>
                <TableCell sx={HEADER_CELL_SX}>ID</TableCell>
                <TableCell sx={HEADER_CELL_SX}>Operation</TableCell>
                <TableCell sx={HEADER_CELL_SX}>Processing Options</TableCell>
                <TableCell sx={HEADER_CELL_SX}>Flow (In / Out)</TableCell>
                <TableCell sx={HEADER_CELL_SX}>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {operations.map((op, idx) => {
                const options = getOpProcessingOptions(op)
                const opError = validationIndex.opErrorsById.get(op.id)
                const isInCycle = validationIndex.cyclicNodeIds.has(op.id)
                const hasSelfLoop = validationIndex.selfLoopNodeIds.has(op.id)
                const hasIssue = Boolean(opError || isInCycle || hasSelfLoop)

                const primaryType = options[0]?.machine_type
                const machineColor =
                  primaryType !== undefined ? machineColorMap[primaryType] || '#5f6368' : '#5f6368'

                const modeErrorByIndex = new Map<number, OpModeError>()
                for (const me of opError?.mode_errors ?? []) {
                  modeErrorByIndex.set(me.index, me)
                }
                const duplicateTypes = new Set<number>(
                  (opError?.duplicate_machine_types ?? []).map((d) => d.machine_type),
                )

                const preds = incomingMap.get(op.id) ?? []
                const succs = outgoingMap.get(op.id) ?? []

                const issueTags: string[] = []
                if (hasSelfLoop) issueTags.push('Self-loop')
                else if (isInCycle) issueTags.push('Cycle')
                if (opError?.empty_name) issueTags.push('Empty name')
                if (opError?.empty_modes) issueTags.push('No options')
                if (opError?.duplicate_machine_types?.length) {
                  issueTags.push('Duplicate machine type')
                }
                const hasInvalidTime =
                  Boolean(opError?.invalid_processing_time) ||
                  Boolean(opError?.mode_errors?.some((m) => m.invalid_processing_time))
                const hasMissingMachine =
                  opError?.missing_machine_type !== undefined ||
                  Boolean(opError?.mode_errors?.some((m) => m.missing_machine_type))
                if (hasInvalidTime) issueTags.push('Invalid time')
                if (hasMissingMachine) issueTags.push('Missing machine')

                return (
                  <TableRow
                    key={`${op.id}-${idx}`}
                    sx={{
                      backgroundColor: hasIssue ? '#fef7f6' : '#ffffff',
                      '&:last-child td': { borderBottom: 'none' },
                    }}
                  >
                    <TableCell
                      sx={{
                        borderBottom: '1px solid #f1f3f4',
                        borderLeft: `4px solid ${hasIssue ? '#d93025' : machineColor}`,
                        py: '10px',
                        px: '14px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Chip
                        label={`#${op.id}`}
                        size="small"
                        sx={{
                          height: '22px',
                          fontSize: '11px',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          backgroundColor: hasIssue ? '#fce8e6' : '#f1f3f4',
                          color: hasIssue ? '#a50e0e' : '#3c4043',
                          borderRadius: '4px',
                        }}
                      />
                    </TableCell>

                    <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                      <Typography
                        sx={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: op.name.trim() ? '#202124' : '#c5221f',
                          fontStyle: op.name.trim() ? 'normal' : 'italic',
                        }}
                      >
                        {op.name.trim() ? op.name : '(empty name)'}
                      </Typography>
                    </TableCell>

                    <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                      {options.length === 0 ? (
                        <Typography sx={{ fontSize: '12px', color: '#c5221f', fontStyle: 'italic' }}>
                          No options
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          {options.map((opt, optIdx) => {
                            const mColor = machineColorMap[opt.machine_type] || '#5f6368'
                            const mName = machineNameMap[opt.machine_type]
                            const mErr = modeErrorByIndex.get(optIdx)
                            const isMissing =
                              Boolean(mErr?.missing_machine_type) ||
                              (options.length === 1 && opError?.missing_machine_type !== undefined)
                            const isDup = duplicateTypes.has(opt.machine_type)
                            const isTimeBad =
                              Boolean(mErr?.invalid_processing_time) ||
                              (options.length === 1 && Boolean(opError?.invalid_processing_time))

                            return (
                              <Box
                                key={`${opt.machine_type}-${optIdx}`}
                                sx={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <Chip
                                  label={
                                    isMissing
                                      ? `Type ${opt.machine_type} (missing)`
                                      : mName
                                        ? `Type ${opt.machine_type} · ${mName}`
                                        : `Type ${opt.machine_type}`
                                  }
                                  size="small"
                                  sx={{
                                    height: '22px',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    borderRadius: '4px',
                                    backgroundColor:
                                      isMissing || isDup ? '#fce8e6' : `${mColor}15`,
                                    color: isMissing || isDup ? '#c5221f' : mColor,
                                    border: `1px solid ${isMissing || isDup ? '#f28b82' : `${mColor}40`}`,
                                  }}
                                />
                                <Chip
                                  icon={
                                    <TimerIcon
                                      style={{
                                        fontSize: '14px',
                                        color: isTimeBad ? '#c5221f' : '#2e7d32',
                                      }}
                                    />
                                  }
                                  label={opt.processing_time}
                                  size="small"
                                  sx={{
                                    height: '22px',
                                    fontSize: '12px',
                                    fontWeight: 500,
                                    borderRadius: '4px',
                                    backgroundColor: isTimeBad ? '#fce8e6' : '#e8f5e9',
                                    color: isTimeBad ? '#c5221f' : '#2e7d32',
                                  }}
                                />
                              </Box>
                            )
                          })}
                        </Box>
                      )}
                    </TableCell>

                    <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                      {preds.length === 0 && succs.length === 0 ? (
                        <Typography sx={{ fontSize: '12px', color: '#80868b', fontStyle: 'italic' }}>
                          Isolated
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {preds.length > 0 ? (
                            <Chip
                              label={`In: ${preds.map((p) => `#${p}`).join(', ')}`}
                              size="small"
                              sx={{
                                height: '20px',
                                fontSize: '11px',
                                fontFamily: 'monospace',
                                backgroundColor: '#f1f3f4',
                                color: '#3c4043',
                                borderRadius: '4px',
                              }}
                            />
                          ) : (
                            <Chip
                              label="Start"
                              size="small"
                              sx={{
                                height: '20px',
                                fontSize: '10px',
                                fontWeight: 600,
                                backgroundColor: '#e8f0fe',
                                color: '#1a73e8',
                                borderRadius: '4px',
                              }}
                            />
                          )}
                          {succs.length > 0 ? (
                            <Chip
                              label={`Out: ${succs.map((s) => `#${s}`).join(', ')}`}
                              size="small"
                              sx={{
                                height: '20px',
                                fontSize: '11px',
                                fontFamily: 'monospace',
                                backgroundColor: '#f1f3f4',
                                color: '#3c4043',
                                borderRadius: '4px',
                              }}
                            />
                          ) : (
                            <Chip
                              label="End"
                              size="small"
                              sx={{
                                height: '20px',
                                fontSize: '10px',
                                fontWeight: 600,
                                backgroundColor: '#e8f5e9',
                                color: '#2e7d32',
                                borderRadius: '4px',
                              }}
                            />
                          )}
                        </Box>
                      )}
                    </TableCell>

                    <TableCell sx={{ borderBottom: '1px solid #f1f3f4', py: '10px', px: '14px' }}>
                      {issueTags.length === 0 ? (
                        <Chip
                          label="OK"
                          size="small"
                          sx={{
                            height: '20px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: '#e8f5e9',
                            color: '#2e7d32',
                            borderRadius: '4px',
                          }}
                        />
                      ) : (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {issueTags.map((tag) => (
                            <Chip
                              key={tag}
                              label={tag}
                              size="small"
                              sx={{
                                height: '20px',
                                fontSize: '11px',
                                fontWeight: 600,
                                backgroundColor: '#fce8e6',
                                color: '#a50e0e',
                                border: '1px solid #f28b82',
                                borderRadius: '4px',
                              }}
                            />
                          ))}
                        </Box>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Annotated Dependencies (Edges) */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Typography
            sx={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#5f6368',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Dependencies ({edges.length})
          </Typography>
          {cyclicEdgeCount > 0 && (
            <Chip
              label={`${cyclicEdgeCount} cyclic`}
              size="small"
              sx={{
                height: '18px',
                fontSize: '10px',
                fontWeight: 600,
                backgroundColor: '#fce8e6',
                color: '#a50e0e',
                borderRadius: '4px',
              }}
            />
          )}
          {validationIndex.unknownEdges.length > 0 && (
            <Chip
              label={`${validationIndex.unknownEdges.length} unknown`}
              size="small"
              sx={{
                height: '18px',
                fontSize: '10px',
                fontWeight: 600,
                backgroundColor: '#fce8e6',
                color: '#a50e0e',
                borderRadius: '4px',
              }}
            />
          )}
          {validationIndex.duplicateEdges.length > 0 && (
            <Chip
              label={`${validationIndex.duplicateEdges.length} duplicated`}
              size="small"
              sx={{
                height: '18px',
                fontSize: '10px',
                fontWeight: 600,
                backgroundColor: '#fef7e0',
                color: '#b06000',
                borderRadius: '4px',
              }}
            />
          )}
        </Box>

        {edges.length === 0 ? (
          <Typography sx={{ fontSize: '12px', color: '#80868b', fontStyle: 'italic' }}>
            No dependency edges defined (all operations can run in parallel).
          </Typography>
        ) : (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {edges.map((edge, idx) => {
              const unknownErr = unknownEdgeByIndex.get(idx)
              const isDup = duplicateEdgeIndicesAll.has(idx)
              const isSelfLoop = edge.from_op_id === edge.to_op_id
              const isCyclic =
                !unknownErr && isEdgeInCycle(edge.from_op_id, edge.to_op_id, validationIndex)

              let suffix = ''
              let bg = '#f1f3f4'
              let color = '#3c4043'
              let border = '1px solid #e0e0e0'

              if (unknownErr) {
                const parts: string[] = []
                if (unknownErr.missing_from) parts.push('unknown from')
                if (unknownErr.missing_to) parts.push('unknown to')
                suffix = ` (${parts.join(', ')})`
                bg = '#fce8e6'
                color = '#a50e0e'
                border = '1px dashed #d93025'
              } else if (isSelfLoop) {
                suffix = ' (self-loop)'
                bg = '#fce8e6'
                color = '#a50e0e'
                border = '1px solid #f28b82'
              } else if (isCyclic) {
                suffix = ' (cycle)'
                bg = '#fce8e6'
                color = '#a50e0e'
                border = '1px solid #f28b82'
              } else if (isDup) {
                suffix = ' (duplicate)'
                bg = '#fef7e0'
                color = '#b06000'
                border = '1px solid #fdd663'
              }

              return (
                <Chip
                  key={`${idx}-${edge.from_op_id}-${edge.to_op_id}`}
                  label={`#${idx}: Op #${edge.from_op_id} → Op #${edge.to_op_id}${suffix}`}
                  size="small"
                  sx={{
                    backgroundColor: bg,
                    color,
                    border,
                    fontSize: '11px',
                    fontFamily: 'monospace',
                    fontWeight: unknownErr || isCyclic || isSelfLoop || isDup ? 600 : 500,
                    borderRadius: '4px',
                  }}
                />
              )
            })}
          </Box>
        )}
      </Box>
    </Box>
  )
}
