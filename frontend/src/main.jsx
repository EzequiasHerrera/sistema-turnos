import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from "react-router-dom";
import './styles/main.scss'
import "./i18n/index.js";
import AccountGate from "./components/AccountGate.jsx";
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AccountGate><App /></AccountGate>
  </BrowserRouter>
)
