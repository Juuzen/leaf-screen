import '@fontsource-variable/inter'
import '@fontsource/cinzel/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/index.css'

import { PhoneApp } from './PhoneApp'

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')
createRoot(root).render(
  <StrictMode>
    <PhoneApp />
  </StrictMode>,
)
