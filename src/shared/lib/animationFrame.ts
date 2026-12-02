/** Pure timing shared by garden and playground; a non-looping clip holds its final frame. */
export function animationFrameIndex(clip: { loop: boolean; frames: readonly { durationMs: number }[] }, elapsedMs: number): number {
  const total = clip.frames.reduce((sum, frame) => sum + frame.durationMs, 0);
  if (!clip.frames.length || !Number.isFinite(total) || clip.frames.some(frame => !Number.isFinite(frame.durationMs) || frame.durationMs <= 0)) {
    throw new Error('Invalid animation clip');
  }
  let remaining = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  if (clip.loop) remaining %= total;
  for (let index = 0; index < clip.frames.length; index++) {
    if (remaining < clip.frames[index].durationMs) return index;
    remaining -= clip.frames[index].durationMs;
  }
  return clip.frames.length - 1;
}
