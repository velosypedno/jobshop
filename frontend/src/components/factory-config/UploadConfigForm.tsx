import { Box, Button, TextField, Typography } from '@mui/material'

interface UploadConfigFormProps {
  uploading: boolean
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
}

export function UploadConfigForm({ uploading, onSubmit }: UploadConfigFormProps) {
  return (
    <Box
      component="form"
      onSubmit={onSubmit}
      sx={{
        background: '#f8f9fa',
        padding: '24px',
        borderRadius: '8px',
        border: '1px solid #e0e0e0',
        display: 'flex',
        gap: '20px',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
      }}
    >
      <Box sx={{ flex: 1, minWidth: '250px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
          Name (optional):
        </Typography>
        <TextField
          name="name"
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

      <Box sx={{ flex: 1, minWidth: '250px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
          JSON Config File:
        </Typography>
        <Button
          component="label"
          variant="outlined"
          sx={{
            justifyContent: 'flex-start',
            borderColor: '#dadce0',
            color: '#3c4043',
            background: '#fff',
            borderRadius: '6px',
            padding: '8px 12px',
            textTransform: 'none',
            fontSize: '14px',
            '&:hover': {
              borderColor: '#2e7d32',
              background: '#fff',
            },
          }}
        >
          Choose File...
          <input type="file" name="file" accept=".json" required hidden />
        </Button>
      </Box>

      <Button
        type="submit"
        variant="contained"
        disabled={uploading}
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
