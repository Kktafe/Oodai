import { DurableObject } from 'cloudflare:workers';
import type { DayState, Moment, Paired, PushAddress } from '../../shared/api';
import { dueAt, nextRing, zonedDay, type Rung } from '../../shared/clock';
import { digest, same, secret } from './auth';
import type { Env } from './index';
import { newSender, send, type Sender } from './push';

interface Device { key: string; /** Fingerprint of the code it was connected with. */ code: string; address: PushAddress | null; addedAt: number }
interface Saved { sender: Sender; devices: Record<string, Device>; day: DayState | null; rung: Rung | null }
const MAX_DEVICES = 5;

/** The only thing that remembers. It holds push addresses and reminder times, and wakes itself when it is time to ring. */
export class ReminderClock extends DurableObject<Env> {
  private async saved(): Promise<Saved> { return (await this.ctx.storage.get<Saved>('saved')) ?? { sender: await newSender(), devices: {}, day: null, rung: null }; }
  private async save(s: Saved): Promise<void> {
    await this.ctx.storage.put('saved', s);
    const at = s.day && Object.values(s.devices).some((d) => d.address) ? nextRing(s.day, Date.now(), s.rung) : null;
    if (at === null) await this.ctx.storage.deleteAlarm(); else await this.ctx.storage.setAlarm(at);
  }
  /** Runs one change at a time, so two devices never overwrite each other. */
  private change<T>(f: (s: Saved) => T | Promise<T>): Promise<T> {
    return this.ctx.blockConcurrencyWhile(async () => { const s = await this.saved(), r = await f(s); await this.save(s); return r; });
  }
  async pair(): Promise<Paired> {
    const id = secret(9), key = secret(32), print = await digest(key), code = await digest(this.env.HELPER_CODE);
    return this.change((s) => {
      s.devices[id] = { key: print, code, address: null, addedAt: Date.now() };
      const old = Object.entries(s.devices).sort(([, a], [, b]) => b.addedAt - a.addedAt).slice(MAX_DEVICES);
      for (const [x] of old) delete s.devices[x];
      return { id, key, push: s.sender.public };
    });
  }
  /** A changed code disconnects every device, so a lost phone can be shut out. */
  async knows(id: string, key: string): Promise<boolean> {
    const s = await this.saved(), d = Object.hasOwn(s.devices, id) ? s.devices[id] : undefined;
    return !!d && d.code === (await digest(this.env.HELPER_CODE)) && (await same(d.key, await digest(key)));
  }
  unpair(id: string): Promise<void> { return this.change((s) => { delete s.devices[id]; if (!Object.keys(s.devices).length) { s.day = null; s.rung = null; } }); }
  setAddress(id: string, address: PushAddress): Promise<void> {
    return this.change((s) => { for (const d of Object.values(s.devices)) if (d.address?.endpoint === address.endpoint) d.address = null; if (s.devices[id]) s.devices[id].address = address; });
  }
  /** Joins the news of several devices. A planned or closed day stays so, and ends any snooze. */
  setDay(next: DayState): Promise<DayState> {
    return this.change((s) => {
      const old = s.day, planned = old && old.planned > next.planned ? old.planned : next.planned, closed = old && old.closed > next.closed ? old.closed : next.closed;
      const moved = !!old && (planned > old.planned || closed > old.closed);
      s.day = { times: next.times, planned, closed, until: moved || !old ? next.until : Math.max(old.until, next.until) };
      return s.day;
    });
  }
  snooze(minutes: number): Promise<number> {
    return this.change((s) => { const until = Date.now() + minutes * 60_000; if (s.day) s.day.until = until; return until; });
  }
  async test(id: string): Promise<boolean> {
    const s = await this.saved(), d = s.devices[id];
    if (!d) return false;
    const r = await this.tell(s.sender, 'test', { [id]: d });
    if (r.gone.length) await this.change((x) => this.forget(x, r.gone));
    return r.sent > 0;
  }
  /** Drops addresses the push service no longer knows, unless the device has sent a new one meanwhile. */
  private forget(s: Saved, gone: string[]): void { for (const d of Object.values(s.devices)) if (d.address && gone.includes(d.address.endpoint)) d.address = null; }
  private async tell(sender: Sender, what: Moment | 'test', to: Record<string, Device>): Promise<{ sent: number; gone: string[] }> {
    const gone: string[] = []; let sent = 0;
    await Promise.all(Object.values(to).map(async ({ address }) => {
      if (!address) return;
      try { if (await send(address, JSON.stringify({ what }), sender, this.env.APP_ORIGIN)) sent++; else gone.push(address.endpoint); }
      catch (e) { console.error('push failed', e instanceof Error ? e.message : ''); }
    }));
    return { sent, gone };
  }
  override async alarm(): Promise<void> {
    const s = await this.saved(), now = Date.now(), code = await digest(this.env.HELPER_CODE), what = s.day && dueAt(s.day, now);
    if (!s.day || !what) { await this.change(() => undefined); return; }
    const day = zonedDay(now, s.day.times.zone), { gone } = await this.tell(s.sender, what, Object.fromEntries(Object.entries(s.devices).filter(([, d]) => d.code === code)));
    // Read again: a device may have written while the messages were on their way.
    await this.change((x) => { x.rung = { day, moment: what, at: now }; this.forget(x, gone); });
  }
}
