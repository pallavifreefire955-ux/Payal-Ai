"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface UseSpeechRecognitionOptions {
  wakePhrase: string;
  wakeEnabled: boolean;
  suspended: boolean; // true while Paayal is speaking or thinking
  onWakeDetected: (inlineCommand: string) => void;
  onCommandComplete: (transcript: string) => void;
}

function buildWakePatterns(phrase: string): RegExp[] {
  const escaped = phrase
    .toLowerCase()
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+");

  const patterns: RegExp[] = [];
  if (escaped) patterns.push(new RegExp(`\\b${escaped}\\b[,:]?\\s*(.*)`, "i"));

  // Fuzzy phonetic variants for "Hey Paayal" in Web Speech API transcripts
  patterns.push(
    /\b(?:hey|hay|hi|ok|okay|yo|a)\s+(?:paayal|payal|paial|pie\s*al|pail|pile|pyle|piyal|baayal|bayal)\b[,:]?\s*(.*)/i
  );
  return patterns;
}

const noopSubscribe = () => () => {};
function getSpeechSupportedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions) {
  const { wakePhrase, wakeEnabled, suspended, onWakeDetected, onCommandComplete } = options;

  const supported = useSyncExternalStore(
    noopSubscribe,
    getSpeechSupportedSnapshot,
    () => false
  );
  const [isWakeActive, setIsWakeActive] = useState(false);
  const [isCapturingCommand, setIsCapturingCommand] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [micError, setMicError] = useState<string | null>(null);

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const modeRef = useRef<"off" | "wake" | "command">("off");
  const wakeEnabledRef = useRef(wakeEnabled);
  const suspendedRef = useRef(suspended);
  const wakePhraseRef = useRef(wakePhrase);
  const onWakeRef = useRef(onWakeDetected);
  const onCompleteRef = useRef(onCommandComplete);
  const startSessionRef = useRef<(mode: "wake" | "command") => void>(() => {});
  const capturedBufferRef = useRef("");
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWakeTsRef = useRef(0);
  const manuallyStoppedRef = useRef(false);

  useEffect(() => {
    wakeEnabledRef.current = wakeEnabled;
    suspendedRef.current = suspended;
    wakePhraseRef.current = wakePhrase;
    onWakeRef.current = onWakeDetected;
    onCompleteRef.current = onCommandComplete;
  });

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const flushCommand = useCallback(() => {
    clearTimers();
    const text = capturedBufferRef.current.trim();
    capturedBufferRef.current = "";
    setInterimText("");
    setIsCapturingCommand(false);
    modeRef.current = wakeEnabledRef.current && !suspendedRef.current ? "wake" : "off";

    if (text) {
      onCompleteRef.current(text);
    }
  }, [clearTimers]);

  const stopRecognitionInstance = useCallback(() => {
    clearTimers();
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.onresult = null;
        recRef.current.onerror = null;
        recRef.current.abort();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    setIsWakeActive(false);
  }, [clearTimers]);

  const startSession = useCallback(
    (targetMode: "wake" | "command") => {
      if (typeof window === "undefined") return;
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Ctor) {
        setMicError("Web Speech API isn't supported in this browser. Try Chrome, Edge, or Safari.");
        return;
      }

      stopRecognitionInstance();
      manuallyStoppedRef.current = false;
      modeRef.current = targetMode;
      setMicError(null);

      if (targetMode === "command") {
        capturedBufferRef.current = "";
        setInterimText("");
        setIsCapturingCommand(true);
      } else {
        setIsCapturingCommand(false);
      }

      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";
      rec.maxAlternatives = 2;

      rec.onstart = () => {
        if (targetMode === "wake") {
          setIsWakeActive(true);
        }
      };

      rec.onresult = (event) => {
        let interim = "";
        let finalChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || "";
          if (res.isFinal) {
            finalChunk += ` ${text}`;
          } else {
            interim += ` ${text}`;
          }
        }

        const combined = `${finalChunk} ${interim}`.trim();

        if (modeRef.current === "wake") {
          if (suspendedRef.current) return;
          const patterns = buildWakePatterns(wakePhraseRef.current);
          for (const pat of patterns) {
            const match = combined.match(pat);
            if (match) {
              const now = Date.now();
              if (now - lastWakeTsRef.current < 1800) return;
              lastWakeTsRef.current = now;

              const trailing = (match[1] || "").trim();
              if (trailing && finalChunk.trim()) {
                // Full command spoken in one breath: "Hey Paayal what's my channel stats?"
                modeRef.current = "off";
                setInterimText(trailing);
                onWakeRef.current(trailing);
                return;
              }
              // Switch straight into command capture mode
              capturedBufferRef.current = trailing;
              modeRef.current = "command";
              setIsWakeActive(false);
              setIsCapturingCommand(true);
              setInterimText(trailing);
              onWakeRef.current("");

              if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = setTimeout(flushCommand, trailing ? 1500 : 4200);
              return;
            }
          }
          return;
        }

        if (modeRef.current === "command") {
          if (finalChunk.trim()) {
            capturedBufferRef.current = `${capturedBufferRef.current} ${finalChunk.trim()}`.trim();
          }
          const display = `${capturedBufferRef.current} ${interim.trim()}`.trim();
          setInterimText(display);

          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            if (!capturedBufferRef.current.trim() && interim.trim()) {
              capturedBufferRef.current = interim.trim();
            }
            flushCommand();
          }, 1450);
        }
      };

      rec.onerror = (event) => {
        if (event.error === "no-speech" || event.error === "aborted") return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicError("Microphone permission was denied. Allow mic access in your browser to use voice.");
          manuallyStoppedRef.current = true;
          modeRef.current = "off";
          setIsWakeActive(false);
          setIsCapturingCommand(false);
          return;
        }
        setMicError(`Voice recognition note: ${event.error}`);
      };

      rec.onend = () => {
        recRef.current = null;
        setIsWakeActive(false);
        if (manuallyStoppedRef.current) return;

        if (modeRef.current === "command" && capturedBufferRef.current.trim()) {
          flushCommand();
          return;
        }

        if (wakeEnabledRef.current && !suspendedRef.current) {
          restartTimerRef.current = setTimeout(() => {
            if (wakeEnabledRef.current && !suspendedRef.current && !manuallyStoppedRef.current) {
              startSessionRef.current("wake");
            }
          }, 320);
        }
      };

      recRef.current = rec;
      try {
        rec.start();
      } catch {
        // browsers throw if started rapidly while ending
        restartTimerRef.current = setTimeout(() => {
          try {
            rec.start();
          } catch {
            // ignore
          }
        }, 300);
      }
    },
    [flushCommand, stopRecognitionInstance]
  );

  useEffect(() => {
    startSessionRef.current = startSession;
  }, [startSession]);

  const startPushToTalk = useCallback(() => {
    startSession("command");
  }, [startSession]);

  const stopPushToTalk = useCallback(() => {
    if (modeRef.current !== "command") return;
    const latest = capturedBufferRef.current.trim();
    clearTimers();
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (latest) {
      flushCommand();
    } else {
      // give final interim result a tiny grace window
      silenceTimerRef.current = setTimeout(flushCommand, 450);
    }
  }, [clearTimers, flushCommand]);

  const cancelListening = useCallback(() => {
    manuallyStoppedRef.current = true;
    capturedBufferRef.current = "";
    setInterimText("");
    setIsCapturingCommand(false);
    modeRef.current = "off";
    stopRecognitionInstance();
  }, [stopRecognitionInstance]);

  // Synchronize wake listening lifecycle with wakeEnabled & suspended
  useEffect(() => {
    if (!supported) return;
    if (suspended) {
      if (modeRef.current === "wake") {
        manuallyStoppedRef.current = true;
        stopRecognitionInstance();
      }
      return;
    }

    if (wakeEnabled && modeRef.current !== "command") {
      const t = setTimeout(() => {
        if (wakeEnabledRef.current && !suspendedRef.current && modeRef.current !== "command") {
          startSession("wake");
        }
      }, 260);
      return () => clearTimeout(t);
    }

    if (!wakeEnabled && modeRef.current === "wake") {
      manuallyStoppedRef.current = true;
      stopRecognitionInstance();
    }
  }, [wakeEnabled, suspended, supported, startSession, stopRecognitionInstance]);

  useEffect(() => {
    return () => {
      manuallyStoppedRef.current = true;
      stopRecognitionInstance();
    };
  }, [stopRecognitionInstance]);

  return {
    supported,
    isWakeActive,
    isCapturingCommand,
    interimText,
    micError,
    setMicError,
    startPushToTalk,
    stopPushToTalk,
    cancelListening,
  };
}
