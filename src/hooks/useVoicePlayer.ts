"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type VoicePlaybackProvider = "elevenlabs" | "browser" | "idle";

interface UseVoicePlayerResult {
  isSpeaking: boolean;
  provider: VoicePlaybackProvider;
  audioLevelRef: React.MutableRefObject<number>;
  lastTtsWarning: string | null;
  speak: (text: string, voiceId?: string) => Promise<void>;
  stop: () => void;
}

/**
 * Plays ElevenLabs audio from /api/tts wired through a Web Audio AnalyserNode
 * so the glowing Paayal Core pulses accurately in real time with speech amplitude.
 * Falls back smoothly to Web Speech API synthesis if ElevenLabs fails.
 */
export function useVoicePlayer(): UseVoicePlayerResult {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [provider, setProvider] = useState<VoicePlaybackProvider>("idle");
  const [lastTtsWarning, setLastTtsWarning] = useState<string | null>(null);

  const audioLevelRef = useRef<number>(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeSessionRef = useRef<number>(0);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioLevelRef.current = 0;
  }, []);

  const stop = useCallback(() => {
    activeSessionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;

    stopAnimation();

    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current.src = "";
      audioElRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(false);
    setProvider("idle");
  }, [stopAnimation]);

  const speakWithBrowser = useCallback(
    (text: string, sessionId: number) =>
      new Promise<void>((resolve) => {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          resolve();
          return;
        }
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        utterance.pitch = 1.04;
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /en-IN/i.test(v.lang) && /female|neerja|heera|veena|lekha/i.test(v.name)) ||
          voices.find((v) => /en/i.test(v.lang) && /samantha|aria|jenny|zira|karen|google uk english female/i.test(v.name)) ||
          voices.find((v) => /en/i.test(v.lang));
        if (preferred) utterance.voice = preferred;

        setProvider("browser");
        setIsSpeaking(true);

        let phase = 0;
        const tick = () => {
          if (activeSessionRef.current !== sessionId) return;
          phase += 0.19;
          audioLevelRef.current =
            0.3 +
            Math.abs(Math.sin(phase)) * 0.35 +
            Math.abs(Math.sin(phase * 2.3 + 0.7)) * 0.25;
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        const done = () => {
          if (activeSessionRef.current !== sessionId) return;
          stopAnimation();
          setIsSpeaking(false);
          setProvider("idle");
          resolve();
        };
        utterance.onend = done;
        utterance.onerror = done;

        window.speechSynthesis.speak(utterance);
      }),
    [stopAnimation]
  );

  const speak = useCallback(
    async (text: string, voiceId?: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      stop();
      const sessionId = activeSessionRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleaned, voiceId }),
          signal: controller.signal,
        });

        if (activeSessionRef.current !== sessionId) return;

        if (!res.ok) {
          let errMsg = `ElevenLabs unavailable (HTTP ${res.status})`;
          try {
            const j = (await res.json()) as { error?: string };
            if (j.error) errMsg = j.error;
          } catch {
            // ignore
          }
          setLastTtsWarning(`Using browser voice fallback — ${errMsg}`);
          await speakWithBrowser(cleaned, sessionId);
          return;
        }

        const blob = await res.blob();
        if (activeSessionRef.current !== sessionId) return;

        setLastTtsWarning(null);
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audio.crossOrigin = "anonymous";
        audioElRef.current = audio;

        // Wire through Web Audio AnalyserNode for real-time pulsing
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            if (!ctxRef.current) ctxRef.current = new AudioCtx();
            const ctx = ctxRef.current;
            if (ctx.state === "suspended") await ctx.resume();
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.72;
            const src = ctx.createMediaElementSource(audio);
            src.connect(analyser);
            analyser.connect(ctx.destination);
            analyserRef.current = analyser;
          }
        } catch {
          analyserRef.current = null;
        }

        setProvider("elevenlabs");
        setIsSpeaking(true);

        const data = analyserRef.current
          ? new Uint8Array(analyserRef.current.frequencyBinCount)
          : null;

        let fallbackPhase = 0;
        const pump = () => {
          if (activeSessionRef.current !== sessionId) return;
          if (analyserRef.current && data) {
            analyserRef.current.getByteFrequencyData(data);
            // Focus on voice frequency band (roughly bins 2..40)
            let sum = 0;
            const end = Math.min(data.length, 44);
            for (let i = 2; i < end; i++) {
              sum += data[i];
            }
            const avg = sum / Math.max(1, end - 2) / 255;
            audioLevelRef.current = Math.min(1, Math.pow(avg, 0.78) * 1.65);
          } else {
            fallbackPhase += 0.18;
            audioLevelRef.current = 0.35 + Math.abs(Math.sin(fallbackPhase)) * 0.45;
          }
          rafRef.current = requestAnimationFrame(pump);
        };

        await new Promise<void>((resolve) => {
          const finish = () => {
            if (activeSessionRef.current !== sessionId) {
              resolve();
              return;
            }
            stopAnimation();
            if (objectUrlRef.current) {
              URL.revokeObjectURL(objectUrlRef.current);
              objectUrlRef.current = null;
            }
            audioElRef.current = null;
            setIsSpeaking(false);
            setProvider("idle");
            resolve();
          };
          audio.onended = finish;
          audio.onerror = finish;
          rafRef.current = requestAnimationFrame(pump);
          audio.play().catch(async () => {
            // Autoplay blocked or audio error -> fallback
            stopAnimation();
            await speakWithBrowser(cleaned, sessionId);
            resolve();
          });
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        if (activeSessionRef.current !== sessionId) return;
        setLastTtsWarning("Using browser voice fallback.");
        await speakWithBrowser(cleaned, sessionId);
      }
    },
    [speakWithBrowser, stop, stopAnimation]
  );

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return { isSpeaking, provider, audioLevelRef, lastTtsWarning, speak, stop };
}
