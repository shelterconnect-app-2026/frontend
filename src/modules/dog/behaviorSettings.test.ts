import { normalizeBehavior } from './behaviorSettings';
import type { DogBehavior } from './types';

const base = {
  basis: 'DEFAULT',
  settings: { ballPlay: { chaseEnabled: false, returnEnabled: false, reactionDelayMs: 1000 } },
} as unknown as DogBehavior;

describe('normalizeBehavior', () => {
  it('leaves old responses without interactions untouched', () => {
    expect(normalizeBehavior(base)).toBe(base);
  });
  it('lets BALL_CHASE decide ball play', () => {
    const next = normalizeBehavior({ ...base, interactions: { BALL_CHASE: { enabled: true, returnEnabled: true, reactionDelayMs: 300 } } });
    expect(next.settings.ballPlay).toEqual({ chaseEnabled: true, returnEnabled: true, reactionDelayMs: 300 });
  });
});

describe('normalizeBehavior demoBallPlay', () => {
  it('turns ball fetch on for unconfirmed (DEFAULT) dogs', () => {
    const next = normalizeBehavior(base, { demoBallPlay: true });
    expect(next.settings.ballPlay).toEqual({ chaseEnabled: true, returnEnabled: true, reactionDelayMs: 1000 });
  });
  it('never overrides a confirmed dog or an enabled BALL_CHASE', () => {
    const confirmed = { ...base, basis: 'CONFIRMED' } as DogBehavior;
    expect(normalizeBehavior(confirmed, { demoBallPlay: true })).toBe(confirmed);
    const enabled = { ...base, interactions: { BALL_CHASE: { enabled: true, returnEnabled: false, reactionDelayMs: 200 } } } as DogBehavior;
    expect(normalizeBehavior(enabled, { demoBallPlay: true }).settings.ballPlay.returnEnabled).toBe(false);
  });
  it('preserves an explicitly disabled BALL_CHASE even on DEFAULT dogs', () => {
    const disabled = { ...base, interactions: { BALL_CHASE: { enabled: false, returnEnabled: false, reactionDelayMs: 800 } } } as DogBehavior;
    expect(normalizeBehavior(disabled, { demoBallPlay: true }).settings.ballPlay).toEqual({ chaseEnabled: false, returnEnabled: false, reactionDelayMs: 800 });
  });
  it('does not enable demo fetch for a dog with a warning recipe', () => {
    const warning = { ...base, interactions: { PERSON_WARNING: { enabled: true } } } as DogBehavior;
    expect(normalizeBehavior(warning, { demoBallPlay: true }).settings.ballPlay.chaseEnabled).toBe(false);
  });
});
