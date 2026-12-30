# Oodai

A private planner for topics, promises and people. It is an installable web app (PWA) for one-handed use. It works offline, and what you type stays on your devices.

- **Topics that show how far they are:** write down every task a topic needs. Whatever you finish, a plain task, a commit, a deploy or any other pleat, raises the topic's completion %.
- **Seven pleats:** Commit, Meet, Deploy, Support, Redirect, Prompt and Template. Each has its own fields, status steps and coaching. Switch any of them off in Settings.
- **Seven personas:** boss, PMO, peer, colleague, virtual team, partner and mentor, with wording to suit each.
- **Saves as you type:** no save button, and a half-typed line survives a closed app.
- **Two themes:** Kanchi (kasavu cream and Kanchipuram silk colours) and Standard (black and white).
- **My day:** give each hour a focus, close the day in the evening, and replan around leave.
- **Alerts when closed (optional):** through [your own free helper](docs/HELPER.md), which never sees your topics.
- **Mail drafts (optional):** Claude writes a draft in your Gmail when you hand over or finish work. You check and send.
- **Dictation (optional):** speak in English or Tamil. Your voice is turned into text on the phone and never leaves it.
- **Agents:** copies a brief for a Claude Project and opens it. You paste and send.
- **Sync (optional):** keep phone and laptop the same through [your own private GitHub repository](docs/SYNC.md). It holds only a file locked with your password.
- **Backup:** one file, with an optional password, to a folder you choose.

## Install on Android

1. Open the app's address in Chrome: `https://kktafe.github.io/Oodai/`
2. Tap **Install on this phone** in Settings, or Chrome menu → **Add to Home screen** → **Install**.
3. In **Settings → Storage and privacy**, tap **Protect my data**. In **Settings → Backup and restore**, choose a folder.

## First-time repository setup

1. **Settings → Pages → Source:** choose **GitHub Actions**.
2. **Actions → Release → Run workflow** if the first release started before step 1.
3. **Settings → Advanced Security:** turn on secret scanning with push protection, and private vulnerability reporting.
4. **Settings → Rules:** protect `main`; require a pull request and the CI and Security checks.

## Develop

Needs Node 22 or later.

```sh
npm ci
npm run dev      # local server
npm run check    # lint, types, unit tests, build
npx playwright install chromium
npm run e2e      # browser tests on the built app
npm run audit    # known vulnerabilities
```

## Folders

| Folder | Holds |
| --- | --- |
| `src/domain` | Types, metadata, wording and rules. No screen or storage code. |
| `src/data` | Database, auto-save, backup, encryption, checking of imported files |
| `src/ui` | Shared parts: icons, fan, buttons, addresses |
| `src/features` | One file per screen |
| `src/remote` | The only code that uses the network: the helper, sync and the dictation download |
| `helper`, `shared` | The optional helper on Cloudflare, and what both sides agree on |
| `src/styles` | Themes and layout |
| `src/speech`, `public/speech` | Dictation, and the [tinyasr](https://github.com/dkaraush/tinyasr) engine and models it uses (Apache License 2.0) |
| `public` | Manifest and icons |
| `tests/unit`, `tests/e2e` | Fast logic tests, and tests in a real browser |
| `.github` | Test, security and release workflows, and templates |
| `docs` | [Architecture](docs/ARCHITECTURE.md), [testing](docs/TESTING.md), [releasing](docs/RELEASING.md), [privacy](docs/PRIVACY.md), [helper](docs/HELPER.md), [sync](docs/SYNC.md) |

Released under the [MIT License](LICENSE), except `public/speech`, which has [its own notice](public/speech/NOTICE.txt). Changes are in the [changelog](CHANGELOG.md).
