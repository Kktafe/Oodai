# Architecture

TypeScript, Preact for drawing, Vite for building. Preact is the only code from others that ships in the app.

```
features → ui → domain
    ↘ data ↗
```

`remote` reads from `data` and `domain`. `domain` imports nothing from the other folders, so its rules can be tested alone.

## Saving

1. Every keystroke updates memory and writes the change to a small journal in `localStorage`, at once.
2. After 300 ms, or when the app is hidden, the change goes to IndexedDB and leaves the journal.
3. On start, whatever is left in the journal is replayed. A failed write is tried again every 3 seconds and the header says so.

## Topic progress

A topic is finished through its entries, so this is the app's main rule. `progressOf` in `rules.ts` counts finished entries out of all, whatever their kind, each the same. The result is never stored. Every way of finishing goes through `src/features/finish.ts`; use it for any new one. `tests/e2e/progress.spec.ts` guards the rule.

An item with no pleat is a plain task when it is in a topic, and a loose capture still to be sorted when it is not.

## Adding things

- **A field on a pleat:** add it to `src/domain/metadata.json`. Keys look like `commit.my-field`, must be unique, and must never be renamed, since saved text hangs on them.
- **A new stored value:** add it to `types.ts`, `defaults.ts` and the reader in `validate.ts`. Data is read through `validate.ts` on every start, so a value missing there is dropped.
- **A new table:** also raise `VERSION` in `db.ts`.
- **A theme:** add a block of variables in `app.css` and its name in `types.ts`, `validate.ts` and Appearance.

## Offline and updates

The build writes `sw.js` with a list of all files and a version made from their contents. A new version downloads in the background and waits until the user taps **Update**.

## The helper

`src/remote` is the only folder that may use the network; a lint rule and the page's security policy enforce it. `shared` holds what the app and helper say to each other, and when to ring. In `helper/src`, `index.ts` checks each request, `reminder-clock.ts` is one Durable Object that remembers and wakes itself, and `push.ts` locks and signs messages with Web Crypto. `claude.ts` passes a mail brief to the owner's Claude routine. The timing rules are plain functions, so another server could run them.

## Sync

`src/data/merge.ts` compares three things: this device, the copy on GitHub, and what both held when this device last synced. That tells a deletion from something new without markers for deleted records. `src/remote/sync.ts` always reads, unlocks, combines, saves here, locks and sends, in that order. `src/remote/github.ts` replaces the file only if it is still the one that was read; otherwise the round starts again. **When you add a stored field, raise `FORMAT` in `sync.ts`**, so that a device with an older app stops instead of dropping it.

## Dictation

`src/speech/dictate.ts` holds the one microphone and the one engine, which runs in a worker. `src/remote/speech-files.ts` downloads the engine and a language from Oodai's own site, checks each file's fingerprint and keeps it in the cache `speech-1`, which app updates leave alone. The engine is freed after two minutes without use. To update it, replace the files in `public/speech`, their fingerprints and `NOTICE.txt`.

## Limits by design

- Alerts while the app is closed need the owner's own [helper](HELPER.md). Without it, the app has no server of its own.
- It cannot start an agent by itself; it hands over a brief.
- Remembering a backup folder depends on the Chrome version. Where it is missing, the app offers Share and Downloads.
