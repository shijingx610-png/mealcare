import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { DesignShell } from './components/DesignShell.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DesignShell />
  </StrictMode>,
)
