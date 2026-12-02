import type { DogBehavior } from './types';

/**
 * BALL_CHASE in `interactions` is the current contract for ball play (the older
 * `settings.ballPlay` mirrors it) — when it is present, it wins, so the game reads one place.
 *
 * `demoBallPlay` applies only to legacy demo responses without an interaction recipe.
 * An explicit server decision, including disabled play or a warning, always wins.
 */
export function normalizeBehavior(behavior: DogBehavior, options: { demoBallPlay?: boolean } = {}): DogBehavior {
  const chase = behavior.interactions?.BALL_CHASE;
  const demo = options.demoBallPlay === true && behavior.basis === 'DEFAULT' && !chase && !behavior.interactions?.PERSON_WARNING?.enabled;
  if (demo) {
    const reactionDelayMs = behavior.settings.ballPlay.reactionDelayMs;
    return { ...behavior, settings: { ...behavior.settings, ballPlay: { chaseEnabled: true, returnEnabled: true, reactionDelayMs } } };
  }
  if (!chase) return behavior;
  return {
    ...behavior,
    settings: {
      ...behavior.settings,
      ballPlay: { chaseEnabled: chase.enabled, returnEnabled: chase.returnEnabled, reactionDelayMs: chase.reactionDelayMs },
    },
  };
}
