# Sync devices

Keeps your phone and laptop the same through one locked file in a private GitHub repository of yours. Off until you turn it on.

## Set up

1. **Repository:** create an empty **private** one. No collaborators, no Pages, no connected apps.
2. **Back up** in Oodai: Settings → Backup and restore.
3. **Key:** on GitHub, open your photo → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   - Repository access: **Only select repositories**, and choose this one
   - Permissions: **Contents → Read and write**. GitHub adds Metadata by itself. Add nothing else
   - Expiration: 90 days
4. **Oodai:** Settings → Sync devices. Enter the repository, the key and a new sync password of at least 14 characters, then tap **Turn on sync**.
5. **Each further device:** make another key, choose **Another device**, and enter the same password.

Type the key only into Oodai. Keep the password in a password manager: nobody can recover it.

## What happens

- Oodai syncs when it opens, about a minute after a change, and when you leave it. It cannot sync while it is closed.
- Different entries changed on two devices are both kept. If the same entry was changed on both, the later change wins. An entry changed on one device and deleted on the other is kept.
- Topics, items, people, agents, templates, mentor notes, days, your profile and the My day settings are synced. Theme, thumb height, backup folder, dictation, the alerts connection, waiting mail drafts and an unfinished capture stay on each device.
- After a restore, your other devices follow. If most entries would disappear, Oodai asks first.
- **Undo what came in** brings a device back to how it was before the last changes arrived.

## If something goes wrong

| Case | Do this |
| --- | --- |
| Key expired | Create a new one, then Settings → Sync devices → New access key |
| Device lost | Delete its key on GitHub, then change the sync password on another device |
| Old password leaked | Turn off sync, delete the repository, and start with a new one. GitHub keeps old versions, and they open with the old password |
| Copy damaged | On GitHub, open `oodai.json` → History and put an earlier version back. Oodai then adds what is missing and deletes nothing |
| Password forgotten | Turn off sync on every device, delete `oodai.json` on GitHub, and turn sync on again. Your devices still hold your planner |

## How it is protected

The file is locked on the device with AES-256-GCM, with a key made by 600,000 rounds of PBKDF2. GitHub can see when you sync and how large the file is, not what is in it. Oodai refuses a public repository, one with Pages, and any key that is not fine-grained. The access key is kept in the browser's database on the device, protected by the device's own lock. Every site under your `github.io` address shares that database, so do not publish pages you do not trust there.
