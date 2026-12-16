import { useRef, useState } from 'react'
import { Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import CloudUploadIcon from '@mui/icons-material/CloudUpload'
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile'
import ClearIcon from '@mui/icons-material/Clear'

interface UploadConfigFormProps {
  uploading: boolean
  onUpload: (file: File, name: string) => Promise<boolean>
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function UploadConfigForm({ uploading, onUpload }: UploadConfigFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [name, setName] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleFilePick = (file: File | null) => {
    setSelectedFile(file)
  }

  const handleClearFile = () => {
    setSelectedFile(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const droppedFile = e.dataTransfer.files?.[0]
    if (droppedFile) {
      handleFilePick(droppedFile)
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedFile) return

    const ok = await onUpload(selectedFile, name.trim())
    if (ok) {
      setName('')
      handleClearFile()
    }
  }

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      sx={{
        background: isDragging ? '#e8f5e9' : '#f8f9fa',
        padding: '24px',
        borderRadius: '8px',
        border: isDragging ? '1.5px dashed #2e7d32' : '1px solid #e0e0e0',
        display: 'flex',
        gap: '20px',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
        transition: 'background-color 150ms ease, border-color 150ms ease',
      }}
    >
      <Box sx={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
          Name (optional):
        </Typography>
        <TextField
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter name..."
          size="small"
          variant="outlined"
          sx={{
            background: '#fff',
            '& .MuiOutlinedInput-root': {
              borderRadius: '6px',
              '& fieldset': { borderColor: '#dadce0' },
              '&:hover fieldset': { borderColor: '#dadce0' },
              '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
            },
          }}
        />
      </Box>

      <Box sx={{ flex: 1.3, minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
          JSON Config File (or drop here):
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Button
            component="label"
            variant="outlined"
            startIcon={
              selectedFile ? (
                <InsertDriveFileIcon sx={{ color: '#2e7d32', fontSize: '18px' }} />
              ) : (
                <CloudUploadIcon sx={{ color: '#5f6368', fontSize: '18px' }} />
              )
            }
            sx={{
              flex: 1,
              justifyContent: 'flex-start',
              borderColor: selectedFile ? '#2e7d32' : '#dadce0',
              color: selectedFile ? '#202124' : '#3c4043',
              background: '#fff',
              borderRadius: '6px',
              padding: '7px 12px',
              textTransform: 'none',
              fontSize: '14px',
              height: '40px',
              overflow: 'hidden',
              '&:hover': {
                borderColor: '#2e7d32',
                background: '#fff',
              },
            }}
          >
            <Box
              component="span"
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                minWidth: 0,
              }}
            >
              {selectedFile ? (
                <>
                  <span>{selectedFile.name}</span>
                  <Typography component="span" sx={{ fontSize: '12px', color: '#5f6368', flexShrink: 0 }}>
                    ({formatFileSize(selectedFile.size)})
                  </Typography>
                </>
              ) : (
                'Choose File…'
              )}
            </Box>
            <input
              ref={fileInputRef}
              type="file"
              name="file"
              accept=".json"
              hidden
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
            />
          </Button>

          {selectedFile && (
            <Tooltip title="Clear selected file">
              <IconButton
                size="small"
                onClick={handleClearFile}
                aria-label="Clear selected file"
                sx={{
                  border: '1px solid #dadce0',
                  backgroundColor: '#fff',
                  borderRadius: '6px',
                  height: '40px',
                  width: '40px',
                  color: '#5f6368',
                  '&:hover': { color: '#c5221f', borderColor: '#f28b82', backgroundColor: '#fef7f6' },
                }}
              >
                <ClearIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>

      <Button
        type="submit"
        variant="contained"
        disabled={uploading || !selectedFile}
        sx={{
          backgroundColor: '#2e7d32',
          '&:hover': { backgroundColor: '#1b5e20' },
          textTransform: 'none',
          borderRadius: '6px',
          padding: '10px 20px',
          fontSize: '14px',
          fontWeight: 500,
          boxShadow: 'none',
          height: '40px',
        }}
      >
        {uploading ? 'Uploading...' : 'Upload Config'}
      </Button>
    </Box>
  )
}
