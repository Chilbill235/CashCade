'use client';

import { useEffect, useRef, useState } from 'react';
import { GameObjective, RoundBar, scaledTarget, useRoundTimer, type GameComponentProps } from './shared';

const SIZE = 12;
type Point = { x: number; y: number };

function startSnake(): Point[] {
  return [
    { x: 6, y: 6 },
    { x: 5, y: 6 },
    { x: 4, y: 6 },
  ];
}

function placeFood(snake: Point[]): Point {
  const taken = new Set(snake.map((part) => `${part.x}:${part.y}`));
  const free: Point[] = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (!taken.has(`${x}:${y}`)) free.push({ x, y });
    }
  }
  return free[Math.floor(Math.random() * free.length)] ?? { x: 0, y: 0 };
}

/** Neon Snake — collect energy cells on a 12×12 grid. */
export default function NeonSnake({ level, duration, active, onFinish }: GameComponentProps) {
  const target = scaledTarget(8, level, 2, 30);
  const speed = Math.max(110, 230 - level * 10);

  const [snake, setSnake] = useState<Point[]>(() => startSnake());
  const [food, setFood] = useState<Point>(() => placeFood(startSnake()));
  const [score, setScore] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const snakeRef = useRef(snake);
  snakeRef.current = snake;
  const foodRef = useRef(food);
  foodRef.current = food;
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirRef = useRef<Point>({ x: 1, y: 0 });
  const scoreRef = useRef(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const targetRef = useRef(target);
  targetRef.current = target;

  const { secondsLeft, fraction } = useRoundTimer(duration, active, () =>
    onFinishRef.current(scoreRef.current >= targetRef.current),
  );

  function turn(x: number, y: number) {
    const current = dirRef.current;
    if (current.x === -x && current.y === -y) return;
    if (current.x === x && current.y === y) return;
    nextDirRef.current = { x, y };
  }

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        event.preventDefault();
        turn(0, -1);
      } else if (key === 'arrowdown' || key === 's') {
        event.preventDefault();
        turn(0, 1);
      } else if (key === 'arrowleft' || key === 'a') {
        event.preventDefault();
        turn(-1, 0);
      } else if (key === 'arrowright' || key === 'd') {
        event.preventDefault();
        turn(1, 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const dir = dirRef.current;
      const body = snakeRef.current;
      const head = body[0];
      const next = { x: head.x + dir.x, y: head.y + dir.y };

      const hitWall = next.x < 0 || next.y < 0 || next.x >= SIZE || next.y >= SIZE;
      const hitSelf = body.some((part, index) => index < body.length - 1 && part.x === next.x && part.y === next.y);
      if (hitWall || hitSelf) {
        const fresh = startSnake();
        snakeRef.current = fresh;
        dirRef.current = { x: 1, y: 0 };
        nextDirRef.current = { x: 1, y: 0 };
        setSnake(fresh);
        setNotice('Bumped! Back to the start.');
        window.setTimeout(() => setNotice((value) => (value ? null : value)), 900);
        return;
      }

      const eating = next.x === foodRef.current.x && next.y === foodRef.current.y;
      const updated = eating ? [next, ...body] : [next, ...body.slice(0, -1)];
      snakeRef.current = updated;
      setSnake(updated);
      if (eating) {
        scoreRef.current += 1;
        setScore(scoreRef.current);
        const nextFood = placeFood(updated);
        foodRef.current = nextFood;
        setFood(nextFood);
        setNotice('+1 cell');
        window.setTimeout(() => setNotice((value) => (value === '+1 cell' ? null : value)), 500);
      }
    }, speed);
    return () => window.clearInterval(timer);
  }, [active, speed]);

  const bodyMap = new Map<string, number>();
  snake.forEach((part, index) => bodyMap.set(`${part.x}:${part.y}`, index));

  return (
    <div className="space-y-2.5">
      <RoundBar fraction={fraction} tone="mint" />
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="num font-semibold text-slate-300">{secondsLeft}s left</span>
        <div className="flex-1 px-2">
          <GameObjective label="Cells" value={score} target={target} />
        </div>
        {notice && (
          <span className="rounded-full border border-mint-400/35 bg-mint-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-mint-200">
            {notice}
          </span>
        )}
      </div>

      <div className="mx-auto max-w-[22rem] rounded-2xl border border-white/[0.09] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(78,242,192,0.12),transparent_60%)] p-2">
        <div
          className="grid aspect-square w-full gap-[2px] rounded-xl bg-ink-950/70 p-1"
          style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: SIZE * SIZE }).map((_, index) => {
            const x = index % SIZE;
            const y = Math.floor(index / SIZE);
            const key = `${x}:${y}`;
            const snakeIndex = bodyMap.get(key);
            const isFood = food.x === x && food.y === y;
            return (
              <span
                key={key}
                className={`rounded-[3px] ${
                  snakeIndex === 0
                    ? 'bg-mint-300 shadow-[0_0_8px_rgba(78,242,192,0.9)]'
                    : snakeIndex !== undefined
                      ? 'bg-mint-400/50'
                      : isFood
                        ? 'bg-gold shadow-[0_0_10px_rgba(247,201,72,0.9)]'
                        : 'bg-white/[0.025]'
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="mx-auto grid w-40 grid-cols-3 gap-1.5">
        <span />
        <button
          type="button"
          onClick={() => turn(0, -1)}
          disabled={!active}
          aria-label="Move up"
          className="btn-ghost btn-sm min-h-11 justify-center text-lg"
        >
          ↑
        </button>
        <span />
        <button
          type="button"
          onClick={() => turn(-1, 0)}
          disabled={!active}
          aria-label="Move left"
          className="btn-ghost btn-sm min-h-11 justify-center text-lg"
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => turn(0, 1)}
          disabled={!active}
          aria-label="Move down"
          className="btn-ghost btn-sm min-h-11 justify-center text-lg"
        >
          ↓
        </button>
        <button
          type="button"
          onClick={() => turn(1, 0)}
          disabled={!active}
          aria-label="Move right"
          className="btn-ghost btn-sm min-h-11 justify-center text-lg"
        >
          →
        </button>
      </div>
      <p className="text-center text-[10px] text-slate-600">Arrow keys, WASD or the pad · collect the gold cell</p>
    </div>
  );
}
