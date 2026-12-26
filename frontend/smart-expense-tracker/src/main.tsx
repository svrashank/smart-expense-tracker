import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GlobalStyles } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.tsx'
import { queryClient } from './lib/queryClient'
import { colorSchemeStyles, MODE_STORAGE_KEY, muiTheme } from './theme'
import ToastProvider from './components/ToastProvider'

// The ThemeProvider sets <html data-color-scheme> from the stored mode (default:
// follow the OS) and keeps it in sync; colorSchemeStyles maps it to our tokens.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={muiTheme} defaultMode="system" modeStorageKey={MODE_STORAGE_KEY} disableTransitionOnChange>
      <GlobalStyles styles={colorSchemeStyles} />
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
