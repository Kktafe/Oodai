import { describe, expect, it } from 'vitest';
import { b64, isPushHost, lock, newSender, sign, unb64 } from '../src/push';

describe('push messages', () => {
  it('matches the worked example in RFC 8291, appendix A', async () => {
    const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', raw = unb64(pub), alg = { name: 'ECDH', namedCurve: 'P-256' };
    const jwk = { kty: 'EC', crv: 'P-256', x: b64(raw.slice(1, 33)), y: b64(raw.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
    const own = { privateKey: await crypto.subtle.importKey('jwk', jwk, alg, false, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', raw, alg, true, []) } as CryptoKeyPair;
    const out = await lock('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, own, unb64('DGv6ra1nlYgDCS1FRnbzlw'));
    expect(b64(out)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });
  it('signs so that the push service can check the sender', async () => {
    const s = await newSender(), h = await sign(s, 'https://fcm.googleapis.com/fcm/send/x', 'https://example.org', 1_800_000_000_000), [, head, body, sig] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=/.exec(h)!;
    const key = await crypto.subtle.importKey('raw', unb64(s.public), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(sig!), new TextEncoder().encode(`${head}.${body}`))).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(unb64(body!)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_800_043_200, sub: 'https://example.org' });
  });
  it.each(['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com', 'https://127.0.0.1/x', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'x'])('refuses %s', (u) => { expect(isPushHost(u)).toBe(false); });
  it('accepts real push services', () => { for (const u of ['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-by3p.notify.windows.com/w/?token=a']) expect(isPushHost(u)).toBe(true); });
});
