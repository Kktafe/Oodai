import type { AspectMeta } from '../domain/metadata';
import type { AspectId } from '../domain/types';
import { Icon } from './icons';

const W = 390, H = 330, CX = 340, CY = 304, OUT = 300, IN = 126, LABEL = 226;
const at = (r: number, deg: number) => { const t = (deg * Math.PI) / 180; return [CX + r * Math.cos(t), CY - r * Math.sin(t)] as const; };
const p = (r: number, deg: number) => at(r, deg).map((n) => n.toFixed(1)).join(' ');
/** Angles for n pleats, from straight up to flat left. Few pleats stay narrow and near the thumb's easy range. */
export function pleatAngles(n: number): { from: number; to: number }[] {
  const width = Math.min(24, 99.4 / n), start = n * width > 99 ? 83 : 132.7 - (n * width) / 2;
  return Array.from({ length: n }, (_, i) => ({ from: start + i * width, to: start + (i + 1) * width }));
}

/** The saree pleat fan, drawn round the base of the right thumb. */
export function Fan({ list, onPick }: { list: AspectMeta[]; onPick: (a: AspectId) => void }) {
  const slices = pleatAngles(list.length), first = slices[0], last = slices.at(-1);
  if (!first || !last) return null;
  return (
    <div class="fan" role="group" aria-label="File as" style={{ width: `${W}px`, height: `${H}px` }}>
      <svg aria-hidden="true" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {slices.map((s, i) => <path key={i} class="pleat" data-tone={list[i]!.id} d={`M${p(IN, s.from)}L${p(OUT, s.from)}A${OUT} ${OUT} 0 0 0 ${p(OUT, s.to)}L${p(IN, s.to)}A${IN} ${IN} 0 0 1 ${p(IN, s.from)}z`} />)}
        <path class="zari" d={`M${p(OUT - 13, first.from)}A${OUT - 13} ${OUT - 13} 0 0 0 ${p(OUT - 13, last.to)}`} />
      </svg>
      {slices.map((s, i) => {
        const a = list[i]!, [x, y] = at(LABEL, (s.from + s.to) / 2);
        return <button key={a.id} type="button" data-tone={a.id} style={{ left: `${x - 32}px`, top: `${y - 27}px` }} onClick={() => onPick(a.id)}><Icon name={a.id} size={24} /><span>{a.name}</span></button>;
      })}
    </div>
  );
}
