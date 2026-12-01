import { reconcileById } from './reconcileById';

test('new and reordered dogs retain their own positions and active ball games', () => {
  const positionA = { x: 100, y: 120 }, positionB = { x: 400, y: 250 };
  const ballA = { phase: 'READY' }, ballB = { phase: 'FLIGHT' };
  const positions = reconcileById(['a', 'b'], [positionA, positionB], ['c', 'b', 'a'], () => ({ x: 10, y: 10 }));
  const balls = reconcileById(['a', 'b'], [ballA, ballB], ['c', 'b', 'a'], () => ({ phase: 'REST' }));
  expect(positions[1]).toBe(positionB); expect(positions[2]).toBe(positionA);
  expect(balls[1]).toBe(ballB); expect(balls[2]).toBe(ballA);
  expect(balls[0].phase).toBe('REST');
});

test('removal never assigns the departed dog position to the following dog', () => {
  const a = { x: 1 }, b = { x: 2 };
  const spawn = jest.fn(() => ({ x: 0 }));
  expect(reconcileById(['a', 'b'], [a, b], ['b'], spawn)[0]).toBe(b);
  expect(spawn).not.toHaveBeenCalled();
  expect(reconcileById(['a', 'b'], [a, b], [], spawn)).toEqual([]);
});
