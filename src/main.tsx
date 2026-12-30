import { render } from 'preact';
import { App, applyTheme } from './App';
import { autoBackup } from './data/backup';
import { flush, getSettings, load } from './data/store';
import { startPwa } from './pwa';
import { startHelper } from './remote/helper';
import { startMail } from './remote/mail';
import { onSyncProblem, startSync } from './remote/sync';
import { go } from './ui/router';
import { onSpeechProblem, refreshSpeech } from './speech/dictate';
import { toast } from './ui/components';
import './styles/app.css';

const root = document.getElementById('app')!;
// Hidden is the last moment a phone reliably gives an app, so save then.
document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
addEventListener('pagehide', () => void flush());
startPwa();
// The helper's start only reads this device; it never waits for the network.
load().then(() => startHelper().catch(() => undefined)).then(() => { applyTheme(getSettings()); root.textContent = ''; render(<App />, root); void autoBackup(); startMail(); onSpeechProblem((t) => toast(t)); void refreshSpeech(); onSyncProblem((t) => toast(t, 'Open', () => go('settings/sync'))); return startSync().catch(() => undefined); })
  .catch(() => { root.textContent = 'Your planner could not be opened. Close other tabs of this app and try again. If you use a private tab, open a normal one.'; });
