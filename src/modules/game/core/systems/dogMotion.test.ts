import type { DogActionKey, DogAssetManifest, DogBehavior, PersonGreetingInteraction, PersonWarningInteraction } from '../../../dog/types';
import { animationFrameIndex } from '../../../../shared/lib/animationFrame';
import { createBallPlayState, ballDogPose, tickBallPlay, type BallPlayState } from './ballPlay';
import { DOG_STATE_LABELS, tickDogMotion } from './dogMotion';
import { createDogAgent, tickDog, type DogAgent } from './dogStateMachine';
import { actionClip, dogFrameIndex, selectDirectionalClip } from './spritePlayback';

const actions: DogActionKey[] = ['IDLE', 'WALK', 'RUN', 'SNIFF', 'TAIL_WAG', 'BACK_OFF', 'SIT', 'LIE_DOWN', 'GROWL', 'WARNING_BARK'];
const bounds = { left: 0, top: 0, right: 1000, bottom: 1000 };
const near = { x: 110, y: 100 };
const far = { x: -1000, y: -1000 };
const rng = () => 0;

function fixture() {
  const settings = {
    actions: Object.fromEntries(actions.map(key => [key, { weight: key === 'IDLE' ? 100 : key === 'GROWL' || key === 'WARNING_BARK' ? 30 : 0,
      speedTilesPerSecond: key === 'WALK' ? 1 : key === 'RUN' ? 2 : key === 'BACK_OFF' ? 0.6 : 0,
      minDurationMs: 2000, maxDurationMs: 2000, cooldownMs: 2000 }])) as DogBehavior['settings']['actions'],
    approachDistanceTiles: 4, personalSpaceTiles: 1.5, reactionDelayMs: 100,
    ballPlay: { chaseEnabled: false, returnEnabled: true, reactionDelayMs: 200 },
  };
  const manifest: DogAssetManifest = {
    id: 'test', availableActions: [...actions], fallbackAction: 'IDLE',
    frameSize: { width: 40, height: 40 }, anchorPixels: { x: 20, y: 38 }, baseUrl: 'test:atlas', expiresAt: '2099-01-01',
    animations: Object.fromEntries(actions.map(key => [key, {
      spritesheetUrl: 'test:atlas', frameCount: 9, loop: key !== 'SIT' && key !== 'LIE_DOWN', holdLastFrame: key === 'SIT' || key === 'LIE_DOWN',
      returnToIdle: key === 'SIT' || key === 'LIE_DOWN' ? 'REVERSE_FRAMES' : 'DIRECT',
      frames: Array.from({ length: 9 }, (_, index) => ({ x: index * 40, y: 0, width: 40, height: 40, durationMs: 100 })),
    }])),
  };
  const warning: PersonWarningInteraction = {
    enabled: true, triggerDistanceTiles: 2, reactionDelayMs: 1500, growlDurationMs: 1200, barkDurationMs: 1000,
    maxDurationMs: 3000, cooldownMs: 15000,
    phases: [{ phase: 'GROWL', preferredActions: ['GROWL'], until: 'GROWL_DURATION_ELAPSED' },
      { phase: 'WARNING_BARK', preferredActions: ['WARNING_BARK'], until: 'BARK_DURATION_ELAPSED' },
      { phase: 'FINISH', preferredActions: ['IDLE'], until: 'IMMEDIATE' }],
  };
  const behavior: DogBehavior = { dogId: 'dog', basis: 'CONFIRMED', schemaVersion: 1, revision: 1, settings, interactions: { PERSON_WARNING: warning } };
  return { behavior, settings, manifest, warning };
}

function simulate(ms: number, dog = createDogAgent(100, 100), f = fixture(), player = near) {
  const seen = new Set<DogActionKey>();
  for (let time = 0; time < ms; time += 50) {
    dog = tickDog(dog, f.settings, 0.05, player, bounds, [], rng, f.manifest, null, f.warning);
    seen.add(dog.state);
    expect(Number.isFinite(dog.x + dog.y + dog.clipElapsedMs)).toBe(true);
  }
  return { dog, seen };
}

describe('proximity warning contract', () => {
  test('never randomly growls/barks, even with positive weights; all ten actions have labels', () => {
    expect([...simulate(20000, undefined, undefined, far).seen]).toEqual(['IDLE']);
    actions.forEach(action => expect(DOG_STATE_LABELS[action]).toBeTruthy());
  });
  test('waits, growls, barks, stops, and respects the cooldown while the player remains nearby', () => {
    let { dog } = simulate(1450);
    expect(dog.state).toBe('IDLE');
    ({ dog } = simulate(50, dog));
    expect(dog.state).toBe('GROWL');
    ({ dog } = simulate(1200, dog));
    expect(dog.state).toBe('WARNING_BARK');
    ({ dog } = simulate(1000, dog));
    expect(dog.warning).toBeNull();
    expect(dog.state).toBe('IDLE');
    expect(dog.x).toBe(100);
    expect(dog.y).toBe(100);
    expect([...simulate(14000, dog).seen]).toEqual(['IDLE']);
    expect(simulate(17000, dog).seen.has('GROWL')).toBe(true);
  });
  test('leaving cancels both delayed and active warnings', () => {
    const pending = simulate(1000).dog;
    const cancelled = simulate(50, pending, fixture(), far).dog;
    expect(cancelled.warningPendingMs).toBeNull();
    const active = simulate(1600).dog;
    expect(simulate(50, active, fixture(), far).dog).toMatchObject({ state: 'IDLE', warning: null });
  });
  test('leaving and coming back growls again even inside the cooldown', () => {
    for (const leaveAt of [1600, 3800]) { // mid-warning, and after it finished
      const left = simulate(50, simulate(leaveAt).dog, fixture(), far).dog;
      expect(simulate(1600, left).seen.has('GROWL')).toBe(true);
    }
  });
  test('a warning dog never wanders toward the player', () => {
    const f = fixture();
    f.settings.actions.WALK.weight = 100;
    f.settings.actions.IDLE.weight = 0;
    let dog = createDogAgent(100, 100);
    const player = { x: 300, y: 300 };
    let seed = 1;
    const seeded = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let closest = Infinity;
    for (let t = 0; t < 60000; t += 50) {
      dog = tickDog(dog, f.settings, 0.05, player, bounds, [], seeded, f.manifest, null, f.warning);
      closest = Math.min(closest, Math.hypot(dog.x - player.x, dog.y - player.y));
    }
    expect(closest).toBeGreaterThanOrEqual(f.warning.triggerDistanceTiles * 24);
  });
  test('skips missing bark art, and never substitutes friendly greeting for missing warning art', () => {
    const f = fixture();
    delete f.manifest.animations.WARNING_BARK;
    expect(simulate(5000, undefined, f).seen).toEqual(new Set(['IDLE', 'GROWL']));
    delete f.manifest.animations.GROWL;
    const greeting: PersonGreetingInteraction = { enabled: true, triggerDistanceTiles: 5, arrivalDistanceTiles: 1, reactionDelayMs: 0, wagDurationMs: 1000, sniffDurationMs: 1000, cooldownMs: 5000, maxDurationMs: 10000 };
    let dog = createDogAgent(100, 100);
    for (let i = 0; i < 200; i++) dog = tickDog(dog, f.settings, 0.05, near, bounds, [], rng, f.manifest, greeting, f.warning);
    expect(dog.greeting).toBeNull();
    expect(dog.state).toBe('IDLE');
  });
  test.each(['SIT', 'LIE_DOWN'] as const)('finishes standing up from %s before warning, and never moves during a warning', posture => {
    const f = fixture();
    f.warning.reactionDelayMs = 0;
    let dog: DogAgent = { ...createDogAgent(100, 100), state: posture, subPhase: 'ENTER', clipElapsedMs: 150, stateRemainingMs: 750 };
    dog = tickDog(dog, f.settings, 0.05, near, bounds, [], rng, f.manifest, null, f.warning);
    expect(dog.state).toBe(posture);
    expect(dog.subPhase).toBe('REVERSE');
    dog = simulate(500, dog, f).dog;
    expect(dog.state).toBe('GROWL');
    expect(dog.x).toBe(100);
  });
  test('warning preempts an active ball game and a stale player gesture', () => {
    const f = fixture();
    f.settings.ballPlay.chaseEnabled = true;
    const dog = createDogAgent(100, 100);
    const ball: BallPlayState = { ...createBallPlayState(100, 100), phase: 'RECEIVING', playerAction: 'pull' };
    const result = tickDogMotion(dog, ball, f.behavior, f.manifest, near, near, 'RIGHT', 0.05, bounds, []);
    expect(result.ball).toMatchObject({ phase: 'REST', playerAction: null });
    expect(result.dog.warningPendingMs).toBe(1450);
    expect(result.dog.clockMs).toBe(50);
  });
});

describe('movement boundaries and available poses', () => {
  test('a sustained nearby player cannot keep BACK_OFF running past its duration', () => {
    const f = fixture();
    f.settings.actions.BACK_OFF = { ...f.settings.actions.BACK_OFF, weight: 30, speedTilesPerSecond: 0, minDurationMs: 300, maxDurationMs: 300, cooldownMs: 5000 };
    let dog = createDogAgent(100, 100);
    let sawBackOff = false;
    for (let i = 0; i < 30; i++) {
      dog = tickDog(dog, f.settings, 0.05, near, bounds, [], rng, f.manifest);
      sawBackOff ||= dog.state === 'BACK_OFF';
    }
    expect(sawBackOff).toBe(true);
    expect(dog.state).toBe('IDLE');
    expect(dog.cooldownUntilMs.BACK_OFF).toBeGreaterThan(dog.clockMs);
  });
  test('backing off keeps increasing distance instead of oscillating around its initial target', () => {
    const f = fixture();
    f.settings.personalSpaceTiles = 10;
    f.settings.actions.BACK_OFF = { ...f.settings.actions.BACK_OFF, weight: 30, minDurationMs: 5000, maxDurationMs: 5000 };
    let dog = createDogAgent(500, 500);
    for (let i = 0; i < 40; i++) {
      const before = dog.x;
      dog = tickDog(dog, f.settings, 0.05, { x: 501, y: 500 }, bounds, [], rng, f.manifest);
      expect(dog.x).toBeLessThanOrEqual(before);
    }
    expect(dog.x).toBeLessThan(480);
  });
  test('no SNIFF clip means greeting finishes at IDLE, with no invented pose', () => {
    const f = fixture();
    delete f.manifest.animations.SNIFF;
    const greeting = { enabled: true, triggerDistanceTiles: 4, arrivalDistanceTiles: 1, reactionDelayMs: 0, wagDurationMs: 0, sniffDurationMs: 1000, maxDurationMs: 10000, cooldownMs: 10000 };
    let dog = createDogAgent(100, 100);
    for (let i = 0; i < 10; i++) dog = tickDog(dog, f.settings, 0.05, near, bounds, [], rng, f.manifest, greeting);
    expect(dog.greeting).toBeNull();
    expect(dog.state).toBe('IDLE');
  });
  test('direction-only clips are eligible and invalid clips fall back safely', () => {
    const f = fixture();
    const walk = f.manifest.animations.WALK!;
    delete f.manifest.animations.WALK;
    f.manifest.mapDirections = { DOWN: { WALK: walk }, UP: { WALK: { ...walk, frames: [] } } };
    expect(actionClip(f.manifest, 'WALK')).toBe(walk);
    expect(selectDirectionalClip(f.manifest, 'WALK', 'DOWN')?.action).toBe('WALK');
    expect(selectDirectionalClip(f.manifest, 'WALK', 'UP')?.action).toBe('IDLE');
  });
});

describe('frame timing', () => {
  test('plays all nine frames in each direction independently of an eight-step environment clock', () => {
    const clip = fixture().manifest.animations.WALK!;
    const indices = Array.from({ length: 18 }, (_, i) => dogFrameIndex(clip, i * 100, null));
    expect(indices).toEqual([...Array(9).keys(), ...Array(9).keys()]);
  });
  test('honors variable frame lengths, a nonlooping final frame, and interrupted reverse playback', () => {
    const clip = fixture().manifest.animations.SIT!;
    clip.frames = clip.frames.slice(0, 3).map((frame, i) => ({ ...frame, durationMs: [50, 200, 100][i] }));
    expect([0, 49, 50, 249, 250, 9999].map(t => animationFrameIndex(clip, t))).toEqual([0, 0, 1, 1, 2, 2]);
    expect([0, 199, 200, 249].map(t => dogFrameIndex(clip, t, 'REVERSE', 1))).toEqual([1, 1, 0, 0]);
    expect(dogFrameIndex(clip, 9000, 'HOLD')).toBe(2);
  });
});

describe('ball play recovery', () => {
  test('proximity delay resets when the player leaves; only one ball may start', () => {
    const f = fixture();
    f.settings.ballPlay.chaseEnabled = true;
    let ball = createBallPlayState(100, 100);
    const tick = (who = near, allowStart = true) => {
      ball = tickBallPlay(ball, { x: 100, y: 100 }, 'DOWN', f.settings, who, who, 0.05, bounds, [], 1, { manifest: f.manifest, allowStart }).state;
    };
    tick(); tick(); tick();
    expect(ball.phase).toBe('REST');
    tick(far); tick();
    expect(ball.nearbyMs).toBe(50);
    for (let i = 0; i < 10; i++) tick(near, false);
    expect(ball.phase).toBe('REST');
  });
  test('missing RUN/SNIFF art uses WALK speed and IDLE pickup without fabricating a sheet', () => {
    const f = fixture();
    f.settings.actions.RUN.weight = 100;
    f.settings.ballPlay.chaseEnabled = true;
    delete f.manifest.animations.RUN;
    delete f.manifest.animations.SNIFF;
    const ball = { ...createBallPlayState(100, 100), phase: 'FETCH' as const };
    expect(ballDogPose(ball, f.settings, f.manifest)).toBe('WALK');
    expect(ballDogPose({ ...ball, phase: 'PICK' }, f.settings, f.manifest)).toBe('IDLE');
    const result = tickBallPlay(ball, { x: 100, y: 100 }, 'RIGHT', f.settings, near, near, 0.05, bounds, [], 1, { manifest: f.manifest });
    expect(Math.hypot(result.dogPos.x - 100, result.dogPos.y - 100)).toBeCloseTo(1.2);
  });
  test('a blocked dog releases the ball game instead of chasing forever', () => {
    const f = fixture();
    f.settings.ballPlay.chaseEnabled = true;
    let ball: BallPlayState = { ...createBallPlayState(100, 100), phase: 'FETCH', ballX: 250, ballY: 100 };
    const dog = { x: 100, y: 100 };
    const corner = [{ x: 108, y: 0, w: 20, h: 1000 }, { x: 0, y: 108, w: 1000, h: 20 }];
    for (let i = 0; i < 40; i++) ball = tickBallPlay(ball, dog, 'RIGHT', f.settings, near, near, 0.05, bounds, corner, 1, { manifest: f.manifest }).state;
    expect(ball).toMatchObject({ phase: 'REST', waitForLeave: true });
  });
  test('disabling play cancels an active game and player gesture', () => {
    const f = fixture();
    const ball: BallPlayState = { ...createBallPlayState(100, 100), phase: 'WINDUP', playerAction: 'push' };
    const result = tickBallPlay(ball, { x: 100, y: 100 }, 'DOWN', f.settings, near, near, 0.05, bounds, []);
    expect(result.state).toMatchObject({ phase: 'REST', playerAction: null });
  });
  test('ball play advances cooldown time without leaving a stale wandering target', () => {
    const f = fixture();
    f.settings.ballPlay.chaseEnabled = true;
    f.behavior.interactions = {};
    const dog = { ...createDogAgent(100, 100), state: 'WALK' as const, clockMs: 300, target: { x: 900, y: 900 } };
    const ball: BallPlayState = { ...createBallPlayState(100, 100), phase: 'OFFER' };
    const result = tickDogMotion(dog, ball, f.behavior, f.manifest, near, near, 'DOWN', 0.05, bounds, []);
    expect(result.dog).toMatchObject({ clockMs: 350, target: null, state: 'IDLE' });
  });
});
