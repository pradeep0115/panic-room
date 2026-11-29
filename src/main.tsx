import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { Boundary } from './ui/screens/Meta';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>);

// Offline support (only over HTTPS or localhost). Failure is harmless.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
