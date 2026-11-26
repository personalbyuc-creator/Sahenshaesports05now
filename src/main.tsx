import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Show errors thrown outside React (e.g. a failed script) instead of a blank page.
const showFatal = (msg: string) => {
  const root = document.getElementById('root');
  if (root && !root.hasChildNodes()) {
    root.innerHTML =
      '<div style="min-height:100vh;background:#050807;color:#e2e8f0;padding:20px;font-family:sans-serif">' +
      '<h2 style="color:#f87171">Something went wrong</h2>' +
      '<pre style="white-space:pre-wrap;word-break:break-word;font-size:12px"></pre></div>';
    (root.querySelector('pre') as HTMLElement).textContent = msg;
  }
};
window.addEventListener('error', (e) => showFatal(String(e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => showFatal(String((e.reason && (e.reason.message || e.reason)) || 'Unhandled error')));

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
