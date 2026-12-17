import React, { useState } from 'react'
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import CheckIcon from '@mui/icons-material/Check'
import { useToast } from './ToastContext'

interface CopyButtonProps {
  text: string
  label?: string
  toastMessage?: string
  size?: 'small' | 'medium'
}

export function CopyButton({
  text,
  label = 'Copy',
  toastMessage = 'Copied to clipboard',
  size = 'small',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const { showToast } = useToast()

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      showToast(toastMessage, 'success')
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      showToast('Failed to copy to clipboard', 'error')
    }
  }

  return (
    <Tooltip title={copied ? 'Copied!' : label}>
      <IconButton
        size={size}
        onClick={handleCopy}
        aria-label={label}
        sx={{
          color: copied ? '#2e7d32' : '#5f6368',
          padding: '4px',
          '&:hover': { backgroundColor: '#e8eaed', color: '#202124' },
        }}
      >
        {copied ? (
          <CheckIcon sx={{ fontSize: '15px' }} />
        ) : (
          <ContentCopyIcon sx={{ fontSize: '15px' }} />
        )}
      </IconButton>
    </Tooltip>
  )
}

interface ConfirmModalProps {
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Dialog
      open
      onClose={onCancel}
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: '12px',
            p: '8px',
          },
        },
      }}
    >
      <DialogTitle sx={{ fontSize: '20px', fontWeight: 600, color: '#202124', pb: '8px' }}>
        {title}
      </DialogTitle>
      <DialogContent sx={{ pb: '16px' }}>
        <DialogContentText sx={{ fontSize: '14px', color: '#5f6368', lineHeight: 1.5 }}>
          {message}
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: '24px', pb: '16px', gap: '8px' }}>
        <Button
          variant="outlined"
          onClick={onCancel}
          sx={{
            textTransform: 'none',
            borderColor: '#dadce0',
            color: '#3c4043',
            borderRadius: '6px',
            '&:hover': { borderColor: '#b0b3b8', background: '#f8f9fa' },
          }}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={onConfirm}
          autoFocus
          sx={{
            textTransform: 'none',
            backgroundColor: '#d93025',
            boxShadow: 'none',
            borderRadius: '6px',
            '&:hover': { backgroundColor: '#c5221f', boxShadow: 'none' },
          }}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

interface PageShellProps {
  children: React.ReactNode
}

export function PageShell({ children }: PageShellProps) {
  return (
    <Box
      sx={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
      }}
    >
      {children}
    </Box>
  )
}

interface SectionCardProps {
  children: React.ReactNode
  title?: string
  subtitle?: string
  action?: React.ReactNode
  padding?: string | Record<string, string>
}

export function SectionCard({
  children,
  title,
  subtitle,
  action,
  padding,
}: SectionCardProps) {
  return (
    <Box
      sx={{
        width: '100%',
        backgroundColor: '#ffffff',
        border: '1px solid #e0e0e0',
        borderRadius: '14px',
        padding: padding ?? { xs: '18px', md: '22px 24px' },
        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      {(title || subtitle || action) && (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <Box>
            {title && (
              <Typography sx={{ fontSize: '15px', fontWeight: 600, color: '#202124' }}>
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography sx={{ fontSize: '12px', color: '#5f6368', mt: '2px' }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          {action}
        </Box>
      )}
      {children}
    </Box>
  )
}

interface PageHeaderProps {
  title: string
  subtitle?: string
  onBack?: () => void
  backLabel?: string
  action?: React.ReactNode
}

export function PageHeader({ title, subtitle, onBack, backLabel = '← Back', action }: PageHeaderProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: { xs: 'flex-start', sm: 'center' },
        flexWrap: 'wrap',
        gap: '14px',
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
        {onBack && (
          <Button
            onClick={onBack}
            sx={{
              alignSelf: 'flex-start',
              background: 'transparent',
              color: '#5f6368',
              padding: 0,
              minWidth: 0,
              fontSize: '13px',
              fontWeight: 500,
              textTransform: 'none',
              '&:hover': {
                background: 'transparent',
                color: '#2e7d32',
              },
            }}
          >
            {backLabel}
          </Button>
        )}

        <Typography
          variant="h4"
          sx={{
            margin: 0,
            fontSize: '26px',
            fontWeight: 700,
            color: '#202124',
            letterSpacing: '-0.3px',
            lineHeight: 1.2,
          }}
        >
          {title}
        </Typography>

        {subtitle && (
          <Typography sx={{ fontSize: '13px', color: '#5f6368' }}>
            {subtitle}
          </Typography>
        )}
      </Box>

      {action}
    </Box>
  )
}

interface MetaItem {
  label: string
  value: React.ReactNode
  copyValue?: string
}

interface MetaInfoBoxProps {
  items: MetaItem[]
}

export function MetaInfoBox({ items }: MetaInfoBoxProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        fontSize: '14px',
        color: '#5f6368',
        backgroundColor: '#ffffff',
        padding: '18px 22px',
        borderRadius: '14px',
        border: '1px solid #e0e0e0',
        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
      }}
    >
      {items.map((item, index) => (
        <Box
          key={index}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexWrap: 'wrap',
            fontSize: '14px',
            color: '#5f6368',
          }}
        >
          <Typography component="span" sx={{ fontSize: '14px', color: '#5f6368' }}>
            <strong style={{ color: '#202124' }}>{item.label}:</strong> {item.value}
          </Typography>
          {item.copyValue && (
            <CopyButton
              text={item.copyValue}
              label={`Copy ${item.label}`}
              toastMessage={`${item.label} copied`}
            />
          )}
        </Box>
      ))}
    </Box>
  )
}
