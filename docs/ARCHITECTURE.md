# Architecture

TypeScript, Preact for drawing, Vite for building. Preact is the only code from others that ships in the app.

```
features → ui → domain
    ↘ data ↗
```

`domain` imports nothing from the other folders, so its rules can be tested alone.

## Saving

1. Every keystroke updates memory and writes the change to a small journal in `localStorage`, at once.
2. After 300 ms, or when the app is hidden, the change goes to IndexedDB and leaves the journal.
3. On start, whatever is left in the journal is replayed. A failed write is tried again every 3 seconds and the header says so.

## Adding things

- **A field on a pleat:** add it to `src/domain/metadata.json`. Keys look like `commit.my-field`, must be unique, and must never be renamed, since saved text hangs on them.
- **A new stored value:** add it to `types.ts`, `defaults.ts` and the reader in `validate.ts`. Data is read through `validate.ts` on every start, so a value missing there is dropped.
- **A new table:** also raise `VERSION` in `db.ts`.
- **A theme:** add a block of variables in `app.css` and its name in `types.ts`, `validate.ts` and Appearance.

## Offline and updates

The build writes `sw.js` with a list of all files and a version made from their contents. A new version downloads in the background and waits until the user taps **Update**.

## Limits by design

- With no server, the app cannot send notifications while closed. Items can be added to the calendar instead.
- It cannot start an agent by itself; it hands over a brief.
- Remembering a backup folder depends on the Chrome version. Where it is missing, the app offers Share and Downloads.
