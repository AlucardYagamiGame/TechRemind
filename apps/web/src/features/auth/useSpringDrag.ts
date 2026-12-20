import { useEffect, useRef } from 'react';

const tapDistance = 4;

export function useSpringDrag<T extends HTMLElement>(onTap?: () => void) {
  const ref = useRef<T>(null);
  const tapRef = useRef(onTap);

  useEffect(() => {
    tapRef.current = onTap;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    let x = 0;
    let y = 0;
    let speedX = 0;
    let speedY = 0;
    let startX = 0;
    let startY = 0;
    let moved = 0;
    let frame = 0;
    let dragging = false;

    const draw = () => {
      element.style.translate = `${x}px ${y}px`;
    };

    const settle = () => {
      speedX = (speedX - x * 0.08) * 0.8;
      speedY = (speedY - y * 0.08) * 0.8;
      x += speedX;
      y += speedY;
      const rest =
        Math.abs(x) + Math.abs(y) + Math.abs(speedX) + Math.abs(speedY) < 0.2;
      if (rest) {
        x = 0;
        y = 0;
      }
      draw();
      if (!rest) frame = requestAnimationFrame(settle);
    };

    const down = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      dragging = true;
      moved = 0;
      element.setPointerCapture?.(event.pointerId);
      startX = event.clientX - x;
      startY = event.clientY - y;
    };

    const move = (event: PointerEvent) => {
      if (!dragging) return;
      const nextX = event.clientX - startX;
      const nextY = event.clientY - startY;
      moved += Math.abs(nextX - x) + Math.abs(nextY - y);
      x = nextX;
      y = nextY;
      draw();
    };

    const up = () => {
      if (!dragging) return;
      dragging = false;
      speedX = 0;
      speedY = 0;
      if (moved < tapDistance) tapRef.current?.();
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        x = 0;
        y = 0;
        draw();
        return;
      }
      frame = requestAnimationFrame(settle);
    };

    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
    };
  }, []);

  return ref;
}
