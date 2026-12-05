export type LiveSession = {
  id: string;
  startedAt: number | null;
  painBefore: number | null;
  painAfter: number | null;
  angleSum: number;
  angleSamples: number;
  peakAngle: number | null;
};

export function createLiveSession(): LiveSession {
  return {
    id: crypto.randomUUID(),
    startedAt: null,
    painBefore: null,
    painAfter: null,
    angleSum: 0,
    angleSamples: 0,
    peakAngle: null,
  };
}

export const live = createLiveSession();

export function resetLiveSession(): void {
  const next = createLiveSession();
  live.id = next.id;
  live.startedAt = null;
  live.painBefore = null;
  live.painAfter = null;
  live.angleSum = 0;
  live.angleSamples = 0;
  live.peakAngle = null;
}
