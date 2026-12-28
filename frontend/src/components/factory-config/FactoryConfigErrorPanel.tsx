import { Box, Chip, Divider, IconButton, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined'
import {
  ApiErrorCode,
  getErrorTitle,
  type DuplicateJobTemplateIDError,
  type FactoryConfigErrorDetails,
  type JobTemplateError,
  type MachineConfigError,
  type OpTemplateError,
} from '../../api/errors'
import { formatDurationNs } from '../../utils/durationUtils'

interface FactoryConfigErrorPanelProps {
  details: FactoryConfigErrorDetails
  onClose?: () => void
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Typography
      variant="subtitle2"
      sx={{
        fontSize: '12px',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.6px',
        color: '#a50e0e',
        mb: '8px',
      }}
    >
      {children}
    </Typography>
  )
}

function IssueRow({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '6px',
        fontSize: '13px',
        color: '#202124',
        py: '4px',
      }}
    >
      {children}
    </Box>
  )
}

function IssueTag({ label }: { label: string }) {
  return (
    <Chip
      label={label}
      size="small"
      sx={{
        height: '22px',
        fontSize: '12px',
        backgroundColor: '#fce8e6',
        color: '#c5221f',
        border: '1px solid #f5c2c0',
        borderRadius: '4px',
        fontWeight: 500,
      }}
    />
  )
}

function MachineErrorsSection({ errors }: { errors: MachineConfigError[] }) {
  return (
    <Box>
      <SectionTitle>Machine Configuration Errors</SectionTitle>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {errors.map((mc) => (
          <IssueRow key={`${mc.index}-${mc.machine_type}`}>
            <Typography component="span" sx={{ fontSize: '13px', fontWeight: 600 }}>
              Machine #{mc.index} (type {mc.machine_type}{mc.name ? `, "${mc.name}"` : ''}):
            </Typography>
            {mc.empty_name && <IssueTag label="Empty name" />}
            {mc.invalid_count && <IssueTag label={`Invalid count (${mc.count})`} />}
          </IssueRow>
        ))}
      </Box>
    </Box>
  )
}

function DuplicateTemplatesSection({ duplicates }: { duplicates: DuplicateJobTemplateIDError[] }) {
  return (
    <Box>
      <SectionTitle>Duplicate Job Template IDs</SectionTitle>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {duplicates.map((dup) => (
          <IssueRow key={dup.job_template_id}>
            <Typography component="span" sx={{ fontSize: '13px', fontWeight: 600 }}>
              Template ID {dup.job_template_id}
            </Typography>
            <Typography component="span" sx={{ fontSize: '13px', color: '#5f6368' }}>
              appears multiple times at indices [{dup.indices.join(', ')}]
            </Typography>
          </IssueRow>
        ))}
      </Box>
    </Box>
  )
}

function OpErrorItem({ op }: { op: OpTemplateError }) {
  return (
    <IssueRow>
      <Typography component="span" sx={{ fontSize: '13px', fontWeight: 600 }}>
        Op #{op.op_id}
        {op.name.trim() ? ` "${op.name}"` : ''}:
      </Typography>
      {op.id_mismatch && <IssueTag label={`Map key (${op.map_key}) != Op ID (${op.op_id})`} />}
      {op.empty_name && <IssueTag label="Empty name" />}
      {op.empty_modes && <IssueTag label="No processing options defined" />}
      {op.duplicate_machine_types?.map((dup) => (
        <IssueTag
          key={`dup-mt-${dup.machine_type}`}
          label={`Duplicate machine type ${dup.machine_type} at option indices [${dup.indices.join(', ')}]`}
        />
      ))}
      {op.mode_errors?.map((me) => (
        <Box
          key={`mode-err-${me.index}`}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}
        >
          {me.invalid_processing_time && (
            <IssueTag
              label={`Option #${me.index}: invalid processing time (${formatDurationNs(me.processing_time ?? 0)})`}
            />
          )}
          {me.missing_machine_type && (
            <IssueTag label={`Option #${me.index}: missing machine type ${me.machine_type}`} />
          )}
        </Box>
      ))}
      {!op.mode_errors?.length && op.invalid_processing_time && (
        <IssueTag
          label={`Invalid processing time (${formatDurationNs(op.processing_time ?? 0)})`}
        />
      )}
      {!op.mode_errors?.length && op.missing_machine_type !== undefined && (
        <IssueTag label={`Missing machine type ${op.missing_machine_type}`} />
      )}
    </IssueRow>
  )
}

function JobTemplateErrorCard({ jt }: { jt: JobTemplateError }) {
  return (
    <Box
      sx={{
        backgroundColor: '#ffffff',
        border: '1px solid #f5c2c0',
        borderRadius: '6px',
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#202124' }}>
          Job Template #{jt.index} — ID {jt.job_template_id}
          {jt.name.trim() ? ` ("${jt.name}")` : ''}
        </Typography>
        {jt.empty_name && <IssueTag label="Empty name" />}
        {jt.empty_ops && <IssueTag label="No operations" />}
      </Box>

      {jt.op_errors && jt.op_errors.length > 0 && (
        <Box>
          <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', mb: '4px' }}>
            Operations
          </Typography>
          {jt.op_errors.map((op) => (
            <OpErrorItem key={`${op.map_key}-${op.op_id}`} op={op} />
          ))}
        </Box>
      )}

      {jt.unknown_edge_ops && jt.unknown_edge_ops.length > 0 && (
        <Box>
          <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', mb: '4px' }}>
            Unknown Edge Endpoints
          </Typography>
          {jt.unknown_edge_ops.map((edge) => (
            <IssueRow key={edge.edge_index}>
              <Typography component="span" sx={{ fontSize: '13px', fontWeight: 600 }}>
                Edge #{edge.edge_index} ({edge.from} → {edge.to}):
              </Typography>
              {edge.missing_from && <IssueTag label={`Unknown from_op_id ${edge.from}`} />}
              {edge.missing_to && <IssueTag label={`Unknown to_op_id ${edge.to}`} />}
            </IssueRow>
          ))}
        </Box>
      )}

      {jt.duplicate_edges && jt.duplicate_edges.length > 0 && (
        <Box>
          <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', mb: '4px' }}>
            Duplicate Edges
          </Typography>
          {jt.duplicate_edges.map((dup) => (
            <IssueRow key={`${dup.from}-${dup.to}`}>
              <Typography component="span" sx={{ fontSize: '13px', fontWeight: 600 }}>
                Edge {dup.from} → {dup.to}
              </Typography>
              <Typography component="span" sx={{ fontSize: '13px', color: '#5f6368' }}>
                duplicated at indices [{dup.edge_indices.join(', ')}]
              </Typography>
            </IssueRow>
          ))}
        </Box>
      )}

      {jt.cycles && jt.cycles.length > 0 && (
        <Box>
          <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5f6368', mb: '6px' }}>
            Cyclic Strongly Connected Components (SCC)
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {jt.cycles.map((scc, idx) => {
              const label =
                scc.length === 1
                  ? `Self-loop: [${scc[0]}]`
                  : `Cycle: {${scc.join(', ')}}`
              return (
                <Chip
                  key={`${idx}-${scc.join('-')}`}
                  label={label}
                  size="small"
                  sx={{
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    fontWeight: 600,
                    backgroundColor: '#fce8e6',
                    color: '#a50e0e',
                    border: '1px solid #f28b82',
                    borderRadius: '4px',
                  }}
                />
              )
            })}
          </Box>
        </Box>
      )}
    </Box>
  )
}

export function FactoryConfigErrorPanel({ details, onClose }: FactoryConfigErrorPanelProps) {
  const hasGeneralErrors = Boolean(details.empty_machine_configs || details.empty_job_templates)
  const hasMachineErrors = Boolean(details.machine_config_errors?.length)
  const hasDuplicateTemplateIDs = Boolean(details.duplicate_job_template_ids?.length)
  const hasJobTemplateErrors = Boolean(details.job_template_errors?.length)

  return (
    <Box
      role="alert"
      sx={{
        backgroundColor: '#fef7f6',
        border: '1px solid #f28b82',
        borderRadius: '8px',
        padding: '16px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <ErrorOutlineIcon sx={{ color: '#d93025', fontSize: '20px' }} />
          <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#a50e0e' }}>
            {getErrorTitle(ApiErrorCode.INVALID_FACTORY_CONFIG)}
          </Typography>
          <Chip
            label={ApiErrorCode.INVALID_FACTORY_CONFIG}
            size="small"
            sx={{
              height: '20px',
              fontSize: '11px',
              fontFamily: 'monospace',
              backgroundColor: '#fad2cf',
              color: '#a50e0e',
              fontWeight: 600,
              borderRadius: '4px',
            }}
          />
        </Box>
        {onClose && (
          <IconButton size="small" onClick={onClose} aria-label="Dismiss validation errors">
            <CloseIcon sx={{ fontSize: '18px', color: '#5f6368' }} />
          </IconButton>
        )}
      </Box>

      <Divider sx={{ borderColor: '#f5c2c0' }} />

      {hasGeneralErrors && (
        <Box>
          <SectionTitle>General Configuration Errors</SectionTitle>
          <Box sx={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {details.empty_machine_configs && <IssueTag label="Machine configs list is empty" />}
            {details.empty_job_templates && <IssueTag label="Job templates list is empty" />}
          </Box>
        </Box>
      )}

      {hasMachineErrors && details.machine_config_errors && (
        <MachineErrorsSection errors={details.machine_config_errors} />
      )}

      {hasDuplicateTemplateIDs && details.duplicate_job_template_ids && (
        <DuplicateTemplatesSection duplicates={details.duplicate_job_template_ids} />
      )}

      {hasJobTemplateErrors && details.job_template_errors && (
        <Box>
          <SectionTitle>Job Template Errors</SectionTitle>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {details.job_template_errors.map((jt) => (
              <JobTemplateErrorCard key={`${jt.index}-${jt.job_template_id}`} jt={jt} />
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}
