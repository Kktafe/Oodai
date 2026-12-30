/** What the app and its helper say to each other. No topic, person or note is ever part of it. */
export interface Times { on: boolean; morning: string; evening: string; zone: string }
/** `planned` and `closed` are the last days that were planned and closed, as YYYY-MM-DD, or empty. */
export interface DayState { times: Times; until: number; planned: string; closed: string }
export interface PushAddress { endpoint: string; p256dh: string; auth: string }
export interface Paired { id: string; key: string; push: string }
export type Moment = 'morning' | 'evening';
