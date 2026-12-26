import { render } from 'preact';
import { App, applyTheme } from './App';
import { autoBackup } from './data/backup';
import { flush, getSettings, load } from './data/store';
import { startPwa } from './pwa';
import './styles/app.css';

const root = document.getElementById('app')!;
// Hidden is the last moment a phone reliably gives an app, so save then.
document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
addEventListener('pagehide', () => void flush());
startPwa();
load().then(() => { applyTheme(getSettings()); root.textContent = ''; render(<App />, root); void autoBackup(); })
  .catch(() => { root.textContent = 'Your planner could not be opened. Close other tabs of this app and try again. If you use a private tab, open a normal one.'; });
