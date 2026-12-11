import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { iniciarMonitoreo } from '@/utils/monitoreo';
import App from './App';
import './index.css';

iniciarMonitoreo();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
