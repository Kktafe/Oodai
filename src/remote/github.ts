/** Talks to one private GitHub repository and to nothing else. It only ever sees the locked file. */
export const API = 'https://api.github.com', FILE = 'oodai.json';
/** What the owner has to do before sync can go on. Empty means: nothing, it will be tried again. */
export type Need = '' | 'key' | 'repo' | 'password' | 'update' | 'choose';
export class Stop extends Error { constructor(text: string, public need: Need = '', public wait = 0) { super(text); } }
export interface Place { repo: string; key: string }
export interface Found { text: string; sha: string }
const NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/;

/** Takes "owner/name" or the repository's web address. */
export function readRepo(text: string): string {
  const t = text.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/\/+$/, '').replace(/\.git$/, '');
  if (!NAME.test(t)) throw new Stop('Enter the repository as owner/name, as in its web address.', 'repo');
  return t;
}
/** A classic key opens every repository of the account, so only the limited kind is taken. */
export function readKey(text: string): string {
  const t = text.trim();
  if (!/^github_pat_\w{20,300}$/.test(t)) throw new Stop(/^gh[a-z]_/.test(t) ? 'This key opens all your repositories. Create a fine-grained one, limited to this repository.' : 'This is not a fine-grained key. It starts with github_pat_.', 'key');
  return t;
}
async function call(p: Place, path: string, body?: object): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`${API}/repos/${p.repo}${path}`, {
      method: body ? 'PUT' : 'GET', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${p.key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(60_000),
    });
  } catch { throw new Stop('GitHub could not be reached. Your changes are safe here and go up later.'); }
  if (r.status === 401) throw new Stop('GitHub no longer accepts this key. It may have expired. Create a new one and enter it here.', 'key');
  if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0'))) throw new Stop('GitHub asks for a pause. Sync goes on in about 15 minutes.', '', 15 * 60_000);
  if (r.status === 403) throw new Stop('This key is not allowed to do this. It needs Contents: Read and write for this repository.', 'key');
  if (r.status >= 500) throw new Stop('GitHub has a problem at the moment. Sync will try again.');
  return r;
}
/** Refuses any place that others could read. */
export async function checkPlace(p: Place): Promise<void> {
  const r = await call(p, '');
  if (r.status === 404) throw new Stop('GitHub does not show this repository to this key. Check the name, and that the key was made for this repository.', 'repo');
  const about = r.ok ? ((await r.json()) as { private?: unknown; has_pages?: unknown }) : null;
  if (!about) throw new Stop('GitHub gave an unexpected answer. Sync will try again.');
  if (about.private !== true) throw new Stop('This repository is public. Oodai only syncs with a private one. Nothing was sent.', 'repo');
  if (about.has_pages === true) throw new Stop('This repository publishes a website through Pages. Turn Pages off in its settings first. Nothing was sent.', 'repo');
}
export async function getFile(p: Place, fromB64: (s: string) => string): Promise<Found | null> {
  const r = await call(p, `/contents/${FILE}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Stop('GitHub gave an unexpected answer. Sync will try again.');
  const f = (await r.json()) as { sha?: unknown; size?: unknown; content?: unknown };
  if (typeof f.sha !== 'string' || !/^[0-9a-f]{40,64}$/.test(f.sha) || typeof f.size !== 'number') throw new Stop('GitHub gave an unexpected answer. Sync will try again.');
  if (f.size > 40_000_000) throw new Stop('The copy on GitHub is too large.', 'repo');
  let content = f.content;
  // Above 1 MB GitHub leaves the content out here.
  if (!content && f.size) { const b = await call(p, `/git/blobs/${f.sha}`); content = b.ok ? ((await b.json()) as { content?: unknown }).content : undefined; }
  if (typeof content !== 'string') throw new Stop('GitHub gave an unexpected answer. Sync will try again.');
  try { return { text: fromB64(content), sha: f.sha }; } catch { throw new Stop('The copy on GitHub is damaged. Nothing here was changed.', 'repo'); }
}
/** Saves only if nobody saved in between. Returns null if somebody did. */
export async function putFile(p: Place, content: string, sha?: string): Promise<string | null> {
  const r = await call(p, `/contents/${FILE}`, { message: 'Sync', content, ...(sha ? { sha } : {}) });
  if (r.status === 409 || r.status === 422) return null;
  if (r.status === 404) throw new Stop('This key may read but not save. It needs Contents: Read and write.', 'key');
  const made = r.ok ? ((await r.json()) as { content?: { sha?: unknown } }).content?.sha : undefined;
  if (typeof made !== 'string') throw new Stop('GitHub did not save the copy. Sync will try again.');
  return made;
}
