import { render } from 'preact';
import { App } from './app.jsx';
import './styles.css';
import './app.css';

if (import.meta.env.DEV && location.search.includes('demo')) import('./demo.js').then((d) => d.run());
render(<App />, document.getElementById('app'));

// Service Worker (nur in der veröffentlichten Fassung): Offline-Start und Update-Banner
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const announce = (w) => dispatchEvent(new CustomEvent('gspusi-update', { detail: w }));
    if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) announce(w);
      });
    });
    // beim Zurückkehren in die App nach Updates schauen
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloaded) { reloaded = true; location.reload(); }
  });
}
