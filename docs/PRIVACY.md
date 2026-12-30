# Privacy

- Everything typed is stored in the browser's database on the device. There is no account, tracking or advertising.
- The built page carries a security policy that makes the browser block connections to other sites. A test checks this. The exceptions are GitHub's API, used only for sync, and the owner's own helper, if they set one up.
- The [helper](HELPER.md) is told reminder times, the time zone, the end of a snooze, the last planned and closed days, and the phone's push address. It never gets topics, people or notes for this. Alerts pass through the browser maker's push service (Google's, for Chrome), locked so that only the phone can read them.
- [Sync](SYNC.md) is off by default. When on, the planner, with personal topics and mentor notes, is locked on the device and saved in the owner's private GitHub repository. GitHub sees when it is saved and how large it is, not what it says. The access key stays on the device and is never in a backup or in the synced file.
- Dictation runs on the device. No sound is recorded, stored or sent. Android and Chrome ask before the microphone is used, and it stops when the app is hidden.
- Mail drafts are off by default. When on, the facts shown in Settings → Mail drafts, with the person's name and mail address, go through the helper to the owner's Claude account. The helper neither stores nor logs them. Personal topics, the mentor, notes about people, access details and agent results are never included.
- Text leaves the device only when the user copies, shares, backs up, saves a calendar file or opens an agent. Agent briefs leave out people's names stored in the app, but not names typed inside the text.
- Opening or updating the app contacts GitHub Pages for the app's files, as any website visit does.
- A backup without a password can be read by anyone who has it. With one, it is locked with AES-256-GCM, with a key made by 600,000 rounds of PBKDF2. The database on the phone is protected by the phone's own lock, not by the app.
