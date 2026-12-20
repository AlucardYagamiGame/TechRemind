import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSpringDrag } from './useSpringDrag.ts';

export type CartoonKind = 'save' | 'review' | 'topics' | 'history';

interface Look {
  body: ReactNode;
  eyes: [number, number][];
  glow: string;
  delay: string;
}

const looks: Record<CartoonKind, Look> = {
  save: {
    body: (
      <g className="fill-accent/15 stroke-accent" strokeWidth="3">
        <rect x="20" y="22" width="80" height="80" rx="14" />
        <rect x="38" y="22" width="44" height="24" rx="4" />
        <rect
          x="64"
          y="28"
          width="9"
          height="12"
          rx="2"
          className="fill-accent"
        />
      </g>
    ),
    eyes: [
      [45, 68],
      [75, 68],
    ],
    glow: 'text-accent',
    delay: '0s',
  },
  review: {
    body: (
      <g className="fill-warning/15 stroke-warning" strokeWidth="3">
        <rect
          x="16"
          y="30"
          width="86"
          height="68"
          rx="12"
          transform="rotate(-6 59 64)"
        />
        <circle cx="96" cy="30" r="13" className="fill-canvas" />
        <path
          d="M102 28a7 7 0 0 0-12-3m-1-3v4h4m10 6a7 7 0 0 1-12 3m13 3v-4h-4"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    ),
    eyes: [
      [44, 62],
      [74, 60],
    ],
    glow: 'text-warning',
    delay: '1.1s',
  },
  topics: {
    body: (
      <g className="fill-success/15 stroke-success" strokeWidth="3">
        <path d="M16 42a8 8 0 0 1 8-8h22l8 9h42a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8z" />
        <circle cx="98" cy="34" r="12" className="fill-canvas" />
        <path d="M98 28v12m-6-6h12" strokeLinecap="round" />
      </g>
    ),
    eyes: [
      [47, 67],
      [77, 67],
    ],
    glow: 'text-success',
    delay: '0.6s',
  },
  history: {
    body: (
      <g className="fill-brand/15 stroke-brand" strokeWidth="3">
        <circle cx="60" cy="62" r="38" />
        <circle
          cx="60"
          cy="62"
          r="48"
          fill="none"
          strokeWidth="2"
          strokeDasharray="6 10"
          className="
            origin-center [transform-box:fill-box]
            motion-safe:animate-[spin_14s_linear_infinite_reverse]
          "
        />
      </g>
    ),
    eyes: [
      [45, 58],
      [75, 58],
    ],
    glow: 'text-brand',
    delay: '1.7s',
  },
};

const pupilReach = 3.5;

interface CartoonProps {
  kind: CartoonKind;
  size?: string;
}

export function Cartoon({ kind, size = 'size-28' }: CartoonProps) {
  const look = looks[kind];
  const [hops, setHops] = useState(0);
  const dragRef = useSpringDrag<HTMLDivElement>(() => setHops((n) => n + 1));
  const svgRef = useRef<SVGSVGElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);

  useEffect(() => {
    function follow(event: PointerEvent) {
      const svg = svgRef.current;
      const pupils = pupilsRef.current;
      if (!svg || !pupils) return;
      const box = svg.getBoundingClientRect();
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      const reach = Math.min(pupilReach, distance / 40);
      pupils.setAttribute(
        'transform',
        `translate(${(dx / distance) * reach} ${(dy / distance) * reach})`,
      );
    }
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, []);

  const [left, right] = look.eyes;
  const top = Math.min(left[1], right[1]) - 12;
  const bottom = Math.max(left[1], right[1]) + 12;

  return (
    <div
      ref={dragRef}
      className="
        cursor-grab touch-none select-none
        active:cursor-grabbing
      "
    >
      <div
        className="motion-safe:animate-bob"
        style={{ animationDelay: look.delay }}
      >
        <div key={hops} className={hops ? 'motion-safe:animate-hop' : ''}>
          <svg
            ref={svgRef}
            viewBox="0 0 120 120"
            aria-hidden="true"
            className={`
              ${size}
              overflow-visible drop-shadow-[0_0_18px_rgb(63_216_255/0.25)]
            `}
          >
            {look.body}
            <rect
              x={left[0] - 15}
              y={top}
              width={right[0] - left[0] + 30}
              height={bottom - top}
              rx="11"
              className="fill-canvas/85"
            />
            <g ref={pupilsRef} className={look.glow}>
              <g
                className="
                  origin-center [transform-box:fill-box]
                  motion-safe:animate-blink
                  [filter:drop-shadow(0_0_3px_currentColor)]
                "
                style={{ animationDelay: look.delay }}
              >
                {look.eyes.map(([x, y]) => (
                  <rect
                    key={x}
                    x={x - 4}
                    y={y - 7}
                    width="8"
                    height="14"
                    rx="4"
                    className="fill-current"
                  />
                ))}
              </g>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
