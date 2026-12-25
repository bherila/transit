import { createRoot } from 'react-dom/client';

import { watchInstall } from './transit/install';
import { App } from './transit/ui/App';

watchInstall();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // The app still works; it just cannot open without a connection.
  });
}

const root = document.getElementById('app');
if (root !== null) createRoot(root).render(<App />);
