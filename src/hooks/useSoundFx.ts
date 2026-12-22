"use client";

import { useCallback, useRef } from "react";

/**
 * Subtle synthesized acoustic chimes via Web Audio API.
 * Zero external audio assets needed.
 */
export function useSoundFx() {
  const ctxRef = useRef<AudioContext | null>(null);

  const getContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    if (ctxRef.current.state === "suspended") {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, []);

  const playTone = useCallback(
    (freqs: number[], duration = 0.14, gainPeak = 0.045) => {
      const ctx = getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        const start = now + idx * 0.065;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      });
    },
    [getContext]
  );

  const playWake = useCallback(() => playTone([520, 780], 0.16, 0.05), [playTone]);
  const playSend = useCallback(() => playTone([620, 460], 0.11, 0.032), [playTone]);
  const playError = useCallback(() => playTone([280, 210], 0.18, 0.04), [playTone]);

  return { playWake, playSend, playError };
}
