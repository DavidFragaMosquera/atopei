import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import './styles/app.css'
import './styles/map.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><App /><Analytics /></StrictMode>)
