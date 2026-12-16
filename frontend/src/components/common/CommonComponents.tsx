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

interface PageCardProps {
  children: React.ReactNode
  borderColor?: string
}

export function PageCard({ children, borderColor = '#2e7d32' }: PageCardProps) {
  return (
    <Box
      sx={{
        width: '100%',
        background: '#ffffff',
        border: '1px solid #dadce0',
        borderRadius: '12px',
        borderTop: `8px solid ${borderColor}`,
        padding: { xs: '24px', md: '32px 40px' },
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '28px',
      }}
    >
      {children}
    </Box>
  )
}

interface PageHeaderProps {
  title: string
  onBack?: () => void
  backLabel?: string
  action?: React.ReactNode
}

export function PageHeader({ title, onBack, backLabel = '← Back', action }: PageHeaderProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        marginBottom: '4px',
        borderBottom: '1px solid #e0e0e0',
        paddingBottom: '16px',
      }}
    >
      {onBack && (
        <Button
          onClick={onBack}
          sx={{
            background: 'transparent',
            color: '#2e7d32',
            padding: 0,
            fontSize: '15px',
            fontWeight: 500,
            textTransform: 'none',
            '&:hover': {
              background: 'transparent',
              textDecoration: 'underline',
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
          fontSize: '28px',
          fontWeight: 500,
          color: '#202124',
        }}
      >
        {title}
      </Typography>

      {action ?? (onBack ? <Box /> : null)}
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
        background: '#f8f9fa',
        padding: '16px 20px',
        borderRadius: '8px',
        border: '1px solid #e0e0e0',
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
            <strong>{item.label}:</strong> {item.value}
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
