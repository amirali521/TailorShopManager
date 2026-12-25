import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import {initPWAInstallCapture} from './app/hooks/usePWAInstall.ts';
import App from './App.tsx';
import './index.css';

initPWAInstallCapture();
registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
