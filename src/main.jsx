import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './components/design.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <div className="mc-shell">
      <App />
    </div>
  </StrictMode>,
)
