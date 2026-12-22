"use client";

import { useEffect, useRef } from "react";
import { Loader2, Mic, Square, Volume2 } from "lucide-react";
import type { AssistantState } from "@/lib/types";

interface PaayalCoreProps {
  state: AssistantState;
  audioLevelRef: React.MutableRefObject<number>;
  onActivate: () => void;
}

/**
 * Animated dark-crimson glowing AI core with a 60fps canvas rendering
 * multi-harmonic acoustic rings and orbiting particles synced directly
 * to Web Audio AnalyserNode amplitude (no React re-renders per frame).
 */
export function PaayalCore({ state, audioLevelRef, onActivate }: PaayalCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sphereRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AssistantState>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let time = 0;
    let smoothedLevel = 0;

    const particles = Array.from({ length: 28 }, (_, i) => ({
      angle: (i / 28) * Math.PI * 2,
      radiusOffset: (i % 5) * 0.032,
      speed: 0.002 + (i % 4) * 0.0012,
      size: 1.2 + (i % 3) * 0.75,
      alpha: 0.25 + (i % 4) * 0.16,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.245;
      const st = stateRef.current;

      const rawTarget =
        st === "speaking"
          ? audioLevelRef.current
          : st === "listening"
            ? 0.28 + Math.abs(Math.sin(time * 5.2)) * 0.34
            : st === "thinking"
              ? 0.2 + Math.abs(Math.sin(time * 3.1)) * 0.18
              : st === "wake-listening"
                ? 0.08 + Math.abs(Math.sin(time * 1.4)) * 0.06
                : 0.03;

      smoothedLevel += (rawTarget - smoothedLevel) * (st === "speaking" ? 0.32 : 0.12);
      time += st === "speaking" ? 0.045 : st === "thinking" ? 0.035 : st === "listening" ? 0.032 : 0.014;

      // Imperatively pulse sphere & aura at 60fps
      if (sphereRef.current) {
        const scale = 1 + smoothedLevel * (st === "speaking" ? 0.2 : 0.1);
        sphereRef.current.style.transform = `scale(${scale.toFixed(4)})`;
      }
      if (auraRef.current) {
        const auraScale = 0.96 + smoothedLevel * 0.42;
        const auraOpacity = Math.min(1, 0.56 + smoothedLevel * 0.52);
        auraRef.current.style.transform = `scale(${auraScale.toFixed(4)})`;
        auraRef.current.style.opacity = auraOpacity.toFixed(3);
      }

      ctx.clearRect(0, 0, w, h);

      // 1. Harmonic crimson plasma waves
      const ringCount = st === "speaking" ? 3 : 2;
      for (let r = 0; r < ringCount; r++) {
        ctx.beginPath();
        const segs = 120;
        const ringBase = baseR * (1.28 + r * 0.16 + smoothedLevel * (0.2 + r * 0.08));
        const amp = (st === "speaking" ? 20 : st === "listening" ? 11 : st === "thinking" ? 7 : 3) * (0.35 + smoothedLevel * 1.25);

        for (let i = 0; i <= segs; i++) {
          const theta = (i / segs) * Math.PI * 2;
          const wave =
            Math.sin(theta * (3 + r * 2) + time * (2.4 - r * 0.55)) * 0.55 +
            Math.cos(theta * (6 - r) - time * (1.8 + r * 0.4)) * 0.45;
          const rad = ringBase + wave * amp;
          const x = cx + Math.cos(theta) * rad;
          const y = cy + Math.sin(theta) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        const alpha =
          st === "speaking"
            ? 0.52 - r * 0.14
            : st === "listening"
              ? 0.38 - r * 0.1
              : st === "thinking"
                ? 0.32 - r * 0.1
                : st === "wake-listening"
                  ? 0.22 - r * 0.07
                  : 0.13 - r * 0.04;

        ctx.strokeStyle =
          r === 0
            ? `rgba(255, 76, 104, ${alpha})`
            : `rgba(220, 30, 58, ${Math.max(0.05, alpha)})`;
        ctx.lineWidth = r === 0 ? 1.8 : 1.1;
        ctx.stroke();
      }

      // 2. Rotating telemetry arc segments
      const arcRadius = baseR * (1.68 + smoothedLevel * 0.14);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * (st === "thinking" ? 1.1 : st === "speaking" ? 0.5 : 0.16));
      ctx.strokeStyle =
        st === "wake-listening" || st === "listening" || st === "speaking"
          ? "rgba(255, 118, 138, 0.34)"
          : "rgba(255, 80, 104, 0.14)";
      ctx.lineWidth = 1.15;
      for (let a = 0; a < 3; a++) {
        const start = a * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, arcRadius, start, start + 0.72);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Radial equalizer filaments when speaking or listening
      if (st === "speaking" || st === "listening") {
        const barCount = 48;
        const innerR = baseR * 1.16;
        for (let i = 0; i < barCount; i++) {
          const theta = (i / barCount) * Math.PI * 2;
          const mod = Math.abs(
            Math.sin(theta * 5 + time * 4.2) * 0.6 +
              Math.cos(theta * 9 - time * 3.1) * 0.4
          );
          const len = (st === "speaking" ? 26 : 14) * (0.25 + smoothedLevel * mod * 1.35);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(theta) * innerR, cy + Math.sin(theta) * innerR);
          ctx.lineTo(cx + Math.cos(theta) * (innerR + len), cy + Math.sin(theta) * (innerR + len));
          ctx.strokeStyle = `rgba(255, 130, 148, ${0.22 + smoothedLevel * 0.48})`;
          ctx.lineWidth = 1.6;
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      // 4. Orbiting ember particles
      const orbitBoost = st === "speaking" ? 2.4 : st === "thinking" ? 2.8 : 1;
      for (const p of particles) {
        p.angle += p.speed * orbitBoost;
        const pr = baseR * (1.52 + p.radiusOffset * 8 + smoothedLevel * 0.28);
        const px = cx + Math.cos(p.angle) * pr;
        const py = cy + Math.sin(p.angle) * pr;
        ctx.beginPath();
        ctx.arc(px, py, p.size * (1 + smoothedLevel * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 118, 136, ${Math.min(0.95, p.alpha + smoothedLevel * 0.45)})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [audioLevelRef]);

  const ariaLabel =
    state === "speaking"
      ? "Stop Paayal from speaking"
      : state === "listening"
        ? "Finish speaking to Paayal"
        : "Activate Paayal push-to-talk";

  return (
    <div
      id="paayal-core-button"
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      className="core-wrap"
      data-state={state}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === "Enter") onActivate();
      }}
    >
      <div ref={auraRef} className="core-aura" />
      <canvas ref={canvasRef} className="core-canvas" aria-hidden="true" />
      <div ref={sphereRef} className="core-sphere">
        <div className="core-ring-inner" />
        <div className="core-glyph">
          {state === "thinking" ? (
            <Loader2 size={28} strokeWidth={1.8} style={{ animation: "spinSlow 1.1s linear infinite" }} />
          ) : state === "speaking" ? (
            <Volume2 size={28} strokeWidth={1.8} />
          ) : state === "listening" ? (
            <Square size={20} fill="currentColor" strokeWidth={1.8} />
          ) : (
            <Mic size={26} strokeWidth={1.6} />
          )}
        </div>
      </div>
    </div>
  );
}
