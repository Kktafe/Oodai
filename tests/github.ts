/** A stand-in for the few GitHub calls that sync makes. It follows GitHub's documented answers. */
export interface FakeRepo { file: { text: string; sha: string } | null; saves: string[]; private: boolean; pages: boolean; status: number; big: boolean; before?: () => void }
export const fakeRepo = (): FakeRepo => ({ file: null, saves: [], private: true, pages: false, status: 0, big: false });
export function answer(r: FakeRepo, method: string, url: string, auth: string | undefined, body: string | null): { status: number; json: object } {
  const path = new URL(url).pathname, b64 = (s: string) => Buffer.from(s).toString('base64').replace(/(.{60})/g, '$1\n');
  if (r.status) return { status: r.status, json: { message: 'no' } };
  if (!auth?.startsWith('Bearer github_pat_')) return { status: 401, json: { message: 'Bad credentials' } };
  if (!path.startsWith('/repos/me/data')) return { status: 404, json: { message: 'Not Found' } };
  if (path === '/repos/me/data') return { status: 200, json: { private: r.private, has_pages: r.pages } };
  if (path.startsWith('/repos/me/data/git/blobs/')) return { status: 200, json: { content: b64(r.file!.text) } };
  if (method === 'GET') return r.file ? { status: 200, json: { sha: r.file.sha, size: r.file.text.length, content: r.big ? '' : b64(r.file.text) } } : { status: 404, json: { message: 'This repository is empty.' } };
  const first = r.before; r.before = undefined; first?.();
  const p = JSON.parse(body!) as { content: string; sha?: string };
  if (r.file && !p.sha) return { status: 422, json: {} };
  if (r.file && p.sha !== r.file.sha) return { status: 409, json: {} };
  r.file = { text: Buffer.from(p.content, 'base64').toString(), sha: (r.saves.length + 1).toString(16).padStart(40, '0') }; r.saves.push(r.file.text);
  return { status: 200, json: { content: { sha: r.file.sha } } };
}
export const KEY = `github_pat_${'a1B2'.repeat(10)}`;
