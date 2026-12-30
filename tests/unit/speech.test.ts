import { describe, expect, it } from 'vitest';
import { drawn, hear, nothing, written } from '../../src/speech/words';

const w = (s: string) => s.split(' ').map((text) => ({ text }));
describe('dictated words', () => {
  it('replaces guesses, keeps final words, and adds to what was there', () => {
    let h = hear(nothing(), [{ type: 'partial', open: w('send the'), tail: w('pay') }]); expect(written('Note:', h)).toBe('Note: send the pay');
    h = hear(h, [{ type: 'commit', words: w('Send the paper') }, { type: 'eou' }]); h = hear(h, [{ type: 'partial', open: [], tail: w('today') }]); expect(written('Note: ', h)).toBe('Note: Send the paper today');
    h = hear(h, [{ type: 'replace', words: [{ text: 'Done' }, { text: '.', join: true }] }]); expect(written('', h)).toBe('Done.');
  });
  it('knows its own late text from a change made by somebody else', () => {
    expect(drawn(['a', 'a b', 'a b c'], 'a')).toEqual(['a b', 'a b c']); expect(drawn(['a', 'a b', 'a b c'], 'a b c')).toEqual([]); expect(drawn(['a b'], '')).toBeNull();
  });
  it('changes nothing when nothing was said', () => { expect(written('Keep', nothing())).toBe('Keep'); });
});
