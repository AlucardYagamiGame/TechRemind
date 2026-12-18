import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { backgroundLevel, type Level } from '../lib/backgroundLevel.ts';

interface Star {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
}

const levels = {
  full: { speed: 1, glow: 1, interactive: true },
  calm: { speed: 0.45, glow: 0.6, interactive: true },
  quiet: { speed: 0.08, glow: 0.3, interactive: false },
};

const cursorReach = 160;
const linkReach = 95;
const rippleLife = 1.8;
const rippleReach = 260;
const idleAfter = 2.5;

function makeStars(width: number, height: number): Star[] {
  const count = Math.round(Math.min(240, (width * height) / 6500));
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    z: 0.2 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
  }));
}

export function NightBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { pathname } = useLocation();
  const levelRef = useRef<Level>(backgroundLevel(pathname));

  useEffect(() => {
    levelRef.current = backgroundLevel(pathname);
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const still =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let ripples: Ripple[] = [];
    let frame = 0;
    let last = performance.now();
    let travel = 0;
    let clock = 0;
    const cursor = { x: -1000, y: -1000, movedAt: -100, strength: 0 };
    const tilt = { x: 0, y: 0, targetX: 0, targetY: 0 };

    function resize() {
      if (!canvas || !context) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = makeStars(width, height);
      ripples = [];
    }

    function place(star: Star, time: number) {
      let x = star.x + tilt.x * 14 * star.z;
      let y = star.y + tilt.y * 10 * star.z - window.scrollY * 0.04 * star.z;
      for (const ripple of ripples) {
        const age = (time - ripple.born) / rippleLife;
        const front = age * rippleReach;
        const dx = x - ripple.x;
        const dy = (y - ripple.y) / 0.45;
        const distance = Math.hypot(dx, dy) || 1;
        const wave = 1 - Math.min(Math.abs(distance - front) / 40, 1);
        const push = wave * (1 - age) * 7 * star.z;
        x += (dx / distance) * push;
        y += (dy / distance) * push * 0.45;
      }
      return { x, y };
    }

    function drawNebula(glow: number) {
      if (!context) return;
      const left = context.createRadialGradient(
        width * 0.12,
        -height * 0.1,
        0,
        width * 0.12,
        -height * 0.1,
        Math.max(width, height) * 0.7,
      );
      left.addColorStop(0, `rgba(47, 107, 255, ${0.16 * glow})`);
      left.addColorStop(1, 'rgba(47, 107, 255, 0)');
      context.fillStyle = left;
      context.fillRect(0, 0, width, height);
      const right = context.createRadialGradient(
        width * 0.92,
        height * 0.18,
        0,
        width * 0.92,
        height * 0.18,
        Math.max(width, height) * 0.4,
      );
      right.addColorStop(0, `rgba(63, 216, 255, ${0.08 * glow})`);
      right.addColorStop(1, 'rgba(63, 216, 255, 0)');
      context.fillStyle = right;
      context.fillRect(0, 0, width, height);
    }

    function drawGrid(glow: number) {
      if (!context) return;
      const horizon = height * 0.68;
      const centerX = width / 2;
      const depth = height - horizon;
      const fade = context.createLinearGradient(0, horizon, 0, height);
      fade.addColorStop(0, 'rgba(63, 216, 255, 0)');
      fade.addColorStop(1, `rgba(63, 216, 255, ${0.16 * glow})`);
      context.strokeStyle = fade;
      context.lineWidth = 1;
      context.beginPath();
      const rows = 14;
      for (let row = 0; row < rows; row += 1) {
        const share = (row + (travel % 1)) / rows;
        const y = horizon + depth * share ** 2.4;
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      for (let column = -14; column <= 14; column += 1) {
        context.moveTo(centerX + column * width * 0.018, horizon);
        context.lineTo(centerX + column * width * 0.11, height);
      }
      context.stroke();
    }

    function drawHorizon(time: number, glow: number) {
      if (!context) return;
      const centerX = width / 2;
      const centerY = height * 1.02;
      const haze = context.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        Math.max(width, height) * 0.62,
      );
      haze.addColorStop(0, `rgba(63, 216, 255, ${0.13 * glow})`);
      haze.addColorStop(0.45, `rgba(30, 80, 140, ${0.07 * glow})`);
      haze.addColorStop(1, 'rgba(11, 17, 32, 0)');
      context.fillStyle = haze;
      context.fillRect(0, 0, width, height);

      context.save();
      context.setLineDash([1.5, 9]);
      context.lineCap = 'round';
      for (let ring = 0; ring < 3; ring += 1) {
        const breath = 1 + 0.025 * Math.sin(time * 0.35 + ring * 1.7);
        const radiusX = width * (0.22 + ring * 0.13) * breath;
        context.beginPath();
        context.ellipse(
          centerX,
          height * 0.97,
          radiusX,
          radiusX * 0.14,
          0,
          0,
          Math.PI * 2,
        );
        context.lineDashOffset = -time * (6 - ring * 1.5);
        context.strokeStyle = `rgba(160, 230, 255, ${(0.28 - ring * 0.07) * glow})`;
        context.lineWidth = 1.4;
        context.stroke();
      }
      context.restore();
    }

    function drawRipples(time: number, glow: number) {
      if (!context) return;
      context.lineWidth = 1;
      for (const ripple of ripples) {
        const age = (time - ripple.born) / rippleLife;
        for (let echo = 0; echo < 2; echo += 1) {
          const spread = Math.max(age - echo * 0.18, 0);
          if (spread === 0) continue;
          const radius = 8 + spread * rippleReach;
          const alpha = (1 - age) ** 2 * (0.32 - echo * 0.14) * glow;
          context.strokeStyle = `rgba(120, 220, 255, ${alpha})`;
          context.beginPath();
          context.ellipse(
            ripple.x,
            ripple.y,
            radius,
            radius * 0.45,
            0,
            0,
            Math.PI * 2,
          );
          context.stroke();
        }
      }
    }

    function drawStars(time: number, glow: number) {
      if (!context) return;
      const near: { x: number; y: number; closeness: number }[] = [];
      for (const star of stars) {
        const { x, y } = place(star, time);
        const twinkle = 0.55 + 0.45 * Math.sin(time * 0.6 + star.phase);
        const closeness =
          cursor.strength *
          Math.max(0, 1 - Math.hypot(x - cursor.x, y - cursor.y) / cursorReach);
        const alpha =
          star.z * twinkle * 0.6 * (0.5 + glow / 2) + closeness * 0.5;
        context.fillStyle = `rgba(210, 235, 255, ${Math.min(alpha, 0.95)})`;
        context.beginPath();
        context.arc(
          x,
          y,
          0.35 + star.z * 0.9 + closeness * 0.6,
          0,
          Math.PI * 2,
        );
        context.fill();
        if (closeness > 0) near.push({ x, y, closeness });
      }

      context.lineWidth = 1;
      for (let first = 0; first < near.length; first += 1) {
        for (let second = first + 1; second < near.length; second += 1) {
          const a = near[first];
          const b = near[second];
          if (!a || !b) continue;
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          if (distance > linkReach) continue;
          const alpha =
            (1 - distance / linkReach) *
            Math.min(a.closeness, b.closeness) *
            0.45 *
            glow;
          context.strokeStyle = `rgba(63, 216, 255, ${alpha})`;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }
      }
    }

    function step(delta: number) {
      const level = levels[levelRef.current];
      clock += delta;
      travel += delta * 0.18 * level.speed;
      for (const star of stars) {
        star.x -= 5 * star.z * level.speed * delta;
        star.y -= 1.6 * star.z * level.speed * delta;
        if (star.x < -20) star.x += width + 40;
        if (star.y < -20) star.y += height + 40;
      }
      tilt.x += (tilt.targetX - tilt.x) * Math.min(delta * 2, 1);
      tilt.y += (tilt.targetY - tilt.y) * Math.min(delta * 2, 1);
      const awake = level.interactive && clock - cursor.movedAt < idleAfter;
      cursor.strength +=
        ((awake ? 1 : 0) - cursor.strength) * Math.min(delta * 3, 1);
      ripples = level.interactive
        ? ripples.filter((ripple) => clock - ripple.born < rippleLife)
        : [];
    }

    function draw() {
      if (!context) return;
      const { glow } = levels[levelRef.current];
      context.clearRect(0, 0, width, height);
      drawNebula(glow);
      drawGrid(glow);
      drawHorizon(clock, glow);
      drawRipples(clock, glow);
      drawStars(clock, glow);
    }

    function loop(now: number) {
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      step(delta);
      draw();
      frame = requestAnimationFrame(loop);
    }

    function start() {
      cancelAnimationFrame(frame);
      if (still || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }

    function onResize() {
      resize();
      draw();
    }

    function onMove(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return;
      tilt.targetX = event.clientX / width - 0.5;
      tilt.targetY = event.clientY / height - 0.5;
      cursor.x = event.clientX;
      cursor.y = event.clientY;
      cursor.movedAt = clock;
    }

    function onPress(event: PointerEvent) {
      if (!levels[levelRef.current].interactive) return;
      ripples = [
        ...ripples.slice(-3),
        { x: event.clientX, y: event.clientY, born: clock },
      ];
    }

    function onLeave() {
      cursor.movedAt = -100;
    }

    resize();
    draw();
    start();
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onPress);
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', start);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onPress);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', start);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 size-full"
    />
  );
}
