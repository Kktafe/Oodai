# Testing

| Check | Command | Runs in |
| --- | --- | --- |
| Code rules, including no raw HTML and network calls only in `src/remote` | `npm run lint` | CI |
| Types | `npm run typecheck` | CI |
| Logic, saving, encryption, hostile backup files | `npm run coverage` | CI |
| Real browser: capture, killed tab, offline, backup, agents, themes | `npm run e2e` | CI |
| Accessibility (WCAG 2.2 AA rules), 44 px targets, no sideways scroll, at 360, 407 and 1280 px in both themes | `npm run e2e` | CI |
| Helper: timing, message locking against RFC 8291, hostile requests, in Cloudflare's own engine | `npm run check` in `helper` | Helper |
| App and helper together: connect, alert, snooze, helper unreachable | `npm run e2e:helper` | CI |
| Dictation: a real recording from microphone to saved text, offline | `npm run e2e` | CI |
| Sync: two devices, conflicts, damaged or tampered copies, public repository, expired key, against a stand-in for GitHub | `npm run coverage`, `npm run e2e` | CI |
| Known vulnerabilities and package signatures | `npm run audit` | Security |
| Code scan (CodeQL) of the app and the workflows | GitHub only | Security |

Coverage below the limits in `vitest.config.ts` fails the build.

Folder backup is tested in a normal browser profile. Chrome 153 crashes when a private (incognito) window stores a folder, so use the installed app or a normal tab.

## By hand, on a phone, before a release

Automatic tests use desktop Chromium with a phone-sized screen. These need a real phone:

- Install, open in flight mode, type, and swipe the app away. The text is still there.
- Choose a backup folder, back up, and restore the file.
- Share a follow-up to a chat app.
- Hand a brief to an agent and see the project open.
- With the helper: **Send a test**, close the app, and wait for an alert at a time set a few minutes ahead. Try both snoozes.
- Dictate two sentences in English and in Tamil. Check that text keeps up with your voice.
- With a private repository: turn on sync on two devices, change something on each, and open both again.
- Set the thumb height and reach every pleat with one hand.
