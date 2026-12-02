import type { DogAssetManifest, DogBehavior } from '../../../dog/types';
import { cancelBallPlay, isBallPlayActive, tickBallPlay, type BallPlayOptions, type BallPlayState } from './ballPlay';
import { shouldPrioritizeWarning, tickDog, type DogAgent, type DogState } from './dogStateMachine';

export const DOG_STATE_LABELS: Record<DogState, string> = {
  IDLE: '쉬는 중', WALK: '산책 중', RUN: '신나게 뛰는 중', SNIFF: '냄새 맡는 중',
  TAIL_WAG: '꼬리 흔드는 중', BACK_OFF: '뒷걸음질 치는 중', SIT: '앉아있음', LIE_DOWN: '누워있음',
  GROWL: '으르렁거리는 중', WARNING_BARK: '경고하며 짖는 중',
};

/** One owner per dog per tick: warning > existing interaction > ball > normal behavior. */
export function tickDogMotion(
  agent: DogAgent,
  ball: BallPlayState,
  behavior: DogBehavior,
  manifest: DogAssetManifest,
  player: Parameters<typeof tickDog>[3],
  hand: Parameters<typeof tickBallPlay>[5],
  facing: Parameters<typeof tickBallPlay>[2],
  dt: number,
  bounds: Parameters<typeof tickDog>[4],
  obstacles: Parameters<typeof tickDog>[5],
  dogScale = 1,
  allowBallStart = true,
  rng: () => number = Math.random,
): { dog: DogAgent; ball: BallPlayState } {
  const { settings, interactions } = behavior;
  const warning = interactions?.PERSON_WARNING ?? null;
  const preempt = shouldPrioritizeWarning({ ...agent, clockMs: agent.clockMs + dt * 1000 }, warning, settings, manifest, player);
  const options: BallPlayOptions = {
    manifest, interaction: interactions?.BALL_CHASE,
    allowStart: allowBallStart && !agent.greeting && agent.greetingPendingMs === null && agent.subPhase === null && agent.state !== 'BACK_OFF',
  };
  const result = preempt
    ? { state: cancelBallPlay(agent), dogPos: agent }
    : tickBallPlay(ball, agent, facing, settings, player, hand, dt, bounds, obstacles, dogScale, options);
  if (isBallPlayActive(result.state)) {
    // Keep cooldown time moving while ball play owns position/pose. Starting from standing
    // IDLE prevents a previously wandering target from pulling the dog away on release.
    return {
      dog: { ...agent, ...result.dogPos, state: 'IDLE', target: null, stateRemainingMs: 500,
        subPhase: null, clipElapsedMs: agent.clipElapsedMs + dt * 1000, clockMs: agent.clockMs + dt * 1000,
        reactionTarget: null, reactionPendingMs: null, greetingPendingMs: null },
      ball: result.state,
    };
  }
  const released = isBallPlayActive(ball)
    ? { ...agent, state: 'IDLE' as const, target: null, stateRemainingMs: 500, clipElapsedMs: 0 }
    : agent;
  return {
    dog: tickDog(released, settings, dt, player, bounds, obstacles, rng, manifest, interactions?.PERSON_GREETING ?? null, warning),
    ball: result.state,
  };
}
