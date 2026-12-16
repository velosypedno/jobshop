import { Box, Button, TextField, Typography } from '@mui/material'

interface JsonConfigEditorProps {
  name: string
  jsonText: string
  validating: boolean
  saving: boolean
  onNameChange: (value: string) => void
  onJsonChange: (value: string) => void
  onFormat: () => void
  onValidate: () => void
  onSave: () => void
}

export function JsonConfigEditor({
  name,
  jsonText,
  validating,
  saving,
  onNameChange,
  onJsonChange,
  onFormat,
  onValidate,
  onSave,
}: JsonConfigEditorProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
          Name (optional):
        </Typography>
        <TextField
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Enter configuration name..."
          size="small"
          variant="outlined"
          sx={{
            background: '#fff',
            '& .MuiOutlinedInput-root': {
              borderRadius: '6px',
              '& fieldset': { borderColor: '#dadce0' },
              '&.Mui-focused fieldset': { borderColor: '#2e7d32' },
            },
          }}
        />
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography component="label" sx={{ fontSize: '13px', fontWeight: 500, color: '#5f6368' }}>
            Factory Config JSON:
          </Typography>
          <Button
            size="small"
            variant="text"
            onClick={onFormat}
            sx={{
              textTransform: 'none',
              fontSize: '12px',
              color: '#1a73e8',
              minWidth: 'auto',
              padding: '2px 8px',
            }}
          >
            Format JSON
          </Button>
        </Box>

        <Box
          component="textarea"
          value={jsonText}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onJsonChange(e.target.value)}
          spellCheck={false}
          sx={{
            width: '100%',
            minHeight: '420px',
            fontFamily: 'monospace',
            fontSize: '13px',
            lineHeight: 1.5,
            padding: '16px',
            borderRadius: '8px',
            border: '1px solid #333',
            backgroundColor: '#1e1e1e',
            color: '#d4d4d4',
            resize: 'vertical',
            boxSizing: 'border-box',
            outline: 'none',
            '&:focus': {
              borderColor: '#2e7d32',
            },
          }}
        />
      </Box>

      <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <Button
          variant="outlined"
          onClick={onValidate}
          disabled={validating || saving}
          sx={{
            borderColor: '#1a73e8',
            color: '#1a73e8',
            textTransform: 'none',
            borderRadius: '6px',
            padding: '8px 20px',
            fontSize: '14px',
            fontWeight: 500,
            '&:hover': {
              borderColor: '#1557b0',
              backgroundColor: '#e8f0fe',
            },
          }}
        >
          {validating ? 'Validating...' : 'Validate'}
        </Button>

        <Button
          variant="contained"
          onClick={onSave}
          disabled={saving || validating}
          sx={{
            backgroundColor: '#2e7d32',
            '&:hover': { backgroundColor: '#1b5e20' },
            textTransform: 'none',
            borderRadius: '6px',
            padding: '8px 22px',
            fontSize: '14px',
            fontWeight: 500,
            boxShadow: 'none',
          }}
        >
          {saving ? 'Saving...' : 'Save Config'}
        </Button>

        <Typography sx={{ fontSize: '12px', color: '#5f6368' }}>
          Invalid configs can also be saved as drafts.
        </Typography>
      </Box>
    </Box>
  )
}
