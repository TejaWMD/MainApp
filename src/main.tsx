import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles/global.css';

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onNeedReload() {
      // Never force-reload active sessions; updates apply on next natural navigation.
    },
  });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
