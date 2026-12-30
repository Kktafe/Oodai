import { useEffect, useState } from 'preact/hooks';

export interface Route { page: string; id: string }
/** Addresses look like #/topic/abc. The app is one page, so no server rules are needed. */
export const parseRoute = (hash: string): Route => {
  const [, page = '', id = ''] = /^#\/([a-z]+)(?:\/([\w-]+))?$/.exec(hash) ?? [];
  return { page: page || 'today', id };
};
export const go = (path: string, swap = false): void => { if (swap) location.replace(`#/${path}`); else location.hash = `#/${path}`; };
export const back = (to: string): void => { if (history.length > 1) history.back(); else go(to, true); };
export function useRoute(): Route {
  const [r, set] = useState(() => parseRoute(location.hash));
  useEffect(() => { const f = () => { const n = parseRoute(location.hash); set((o) => (o.page === n.page && o.id === n.id ? o : n)); }; addEventListener('hashchange', f);
    f(); // the address may have changed between the first drawing and now
    return () => removeEventListener('hashchange', f); }, []);
  return r;
}
