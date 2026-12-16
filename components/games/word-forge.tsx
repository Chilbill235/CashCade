'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameObjective, RoundBar, useRoundTimer, type GameComponentProps } from './shared';

const WORDS = [
  'PLANET',
  'GARDEN',
  'ROCKET',
  'SILVER',
  'CASTLE',
  'FOREST',
  'MARKET',
  'ORANGE',
  'PUZZLE',
  'STREAM',
  'BRIDGE',
  'CANDLE',
  'DESERT',
  'ENGINE',
  'FALCON',
  'GUITAR',
  'HARBOR',
  'ISLAND',
  'JUNGLE',
  'KITTEN',
  'LANTERN',
  'MAGNET',
  'NECTAR',
  'ORBIT',
  'POCKET',
  'QUARTZ',
  'RIBBON',
  'SADDLE',
  'TEMPLE',
  'VELVET',
  'WIZARD',
  'ZIGZAG',
  'BALLOON',
  'CRYSTAL',
  'DOLPHIN',
  'EMERALD',
  'FIREFLY',
  'GRAVITY',
  'HORIZON',
  'JOURNEY',
  'KINGDOM',
  'LANTERN',
  'MIRROR',
  'PUMPKIN',
  'RAINBOW',
  'SUNFLOWER',
  'THUNDER',
  'VOYAGE',
];

type Tile = { id: number; ch: string; used: boolean };

function shuffleWord(word: string, previous?: string): Tile[] {
  let letters = word.split('');
  for (let attempt = 0; attempt < 8; attempt += 1) {
    for (let i = letters.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    if (letters.join('') !== word) break;
  }
  return letters.map((ch, index) => ({ id: index, ch, used: false }));
}

function nextWord(previous?: string): string {
  const pool = WORDS.filter((word) => word !== previous);
  return pool[Math.floor(Math.random() * pool.length)] ?? 'CASH';
}

/** Word Forge — unscramble words by tapping the letter tiles. */
export default function WordForge({ level, duration, active, onFinish }: GameComponentProps) {
  const target = Math.min(9, 5 + Math.floor((level - 1) / 2));
  const [word, setWord] = useState<string>(() => nextWord());
  const [tiles, setTiles] = useState<Tile[]>(() => shuffleWord(word));
  const [picked, setPicked] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [flash, setFlash] = useState<'solved' | 'wrong' | null>(null);

  const scoreRef = useRef(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const targetRef = useRef(target);
  targetRef.current = target;
  const timersRef = useRef<number[]>([]);
  const wordRef = useRef(word);
  wordRef.current = word;
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;
  const pickedRef = useRef(picked);
  pickedRef.current = picked;

  useEffect(
    () => () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
    },
    [],
  );

  const startWord = useCallback((previous?: string) => {
    const next = nextWord(previous);
    setWord(next);
    setTiles(shuffleWord(next, previous));
    setPicked([]);
    setFlash(null);
  }, []);

  const { secondsLeft, fraction } = useRoundTimer(duration, active, () =>
    onFinishRef.current(scoreRef.current >= targetRef.current),
  );

  const pickTile = useCallback(
    (index: number) => {
      if (!active) return;
      const currentTiles = tilesRef.current;
      const tile = currentTiles[index];
      const currentPicked = pickedRef.current;
      const currentWord = wordRef.current;
      if (!tile || tile.used || currentPicked.length >= currentWord.length) return;

      const nextPicked = [...currentPicked, index];
      const nextTiles = currentTiles.map((item, itemIndex) =>
        itemIndex === index ? { ...item, used: true } : item,
      );
      tilesRef.current = nextTiles;
      pickedRef.current = nextPicked;
      setTiles(nextTiles);
      setPicked(nextPicked);
      setFlash(null);

      if (nextPicked.length === currentWord.length) {
        const formed = nextPicked.map((tileIndex) => nextTiles[tileIndex].ch).join('');
        if (formed === currentWord) {
          scoreRef.current += 1;
          setScore(scoreRef.current);
          setFlash('solved');
          const timer = window.setTimeout(() => startWord(currentWord), 420);
          timersRef.current.push(timer);
        } else {
          setFlash('wrong');
          const timer = window.setTimeout(() => {
            const cleared = nextTiles.map((item) => ({ ...item, used: false }));
            tilesRef.current = cleared;
            pickedRef.current = [];
            setTiles(cleared);
            setPicked([]);
            setFlash(null);
          }, 520);
          timersRef.current.push(timer);
        }
      }
    },
    [active, startWord],
  );

  const erase = useCallback(() => {
    if (!active) return;
    const currentPicked = pickedRef.current;
    if (!currentPicked.length) return;
    const lastIndex = currentPicked[currentPicked.length - 1];
    const nextPicked = currentPicked.slice(0, -1);
    const nextTiles = tilesRef.current.map((item, itemIndex) =>
      itemIndex === lastIndex ? { ...item, used: false } : item,
    );
    pickedRef.current = nextPicked;
    tilesRef.current = nextTiles;
    setPicked(nextPicked);
    setTiles(nextTiles);
    setFlash(null);
  }, [active]);

  const resetLetters = useCallback(() => {
    if (!active) return;
    const cleared = tilesRef.current.map((item) => ({ ...item, used: false }));
    tilesRef.current = cleared;
    pickedRef.current = [];
    setTiles(cleared);
    setPicked([]);
    setFlash(null);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Backspace') {
        event.preventDefault();
        erase();
        return;
      }
      if (event.key === 'Escape') {
        resetLetters();
        return;
      }
      if (/^[a-zA-Z]$/.test(event.key)) {
        const letter = event.key.toUpperCase();
        const index = tilesRef.current.findIndex((tile) => !tile.used && tile.ch === letter);
        if (index >= 0) pickTile(index);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, erase, pickTile, resetLetters]);

  const formedWord = picked.map((index) => tiles[index]?.ch ?? '').join('');

  return (
    <div className="space-y-2.5">
      <RoundBar fraction={fraction} tone="gold" />
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="num font-semibold text-slate-300">{secondsLeft}s left</span>
        <div className="flex-1 px-2">
          <GameObjective label="Words solved" value={score} target={target} />
        </div>
        {flash && (
          <span
            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
              flash === 'solved'
                ? 'border-mint-400/40 bg-mint-400/10 text-mint-200'
                : 'border-coral/40 bg-coral/10 text-coral'
            }`}
          >
            {flash === 'solved' ? 'Solved!' : 'Not quite'}
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(78,242,192,0.12),transparent_60%)] p-4">
        <div className={`flex flex-wrap justify-center gap-1.5 ${flash === 'wrong' ? 'animate-shake' : ''}`}>
          {Array.from({ length: word.length }).map((_, index) => (
            <span
              key={index}
              className={`num grid h-11 w-10 place-items-center rounded-xl border text-lg font-bold uppercase ${
                picked[index] !== undefined
                  ? 'border-mint-400/50 bg-mint-400/15 text-mint-100'
                  : 'border-dashed border-white/15 bg-white/[0.02] text-slate-600'
              }`}
            >
              {formedWord[index] ?? ''}
            </span>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {tiles.map((tile, index) => (
            <button
              key={`${tile.id}-${tile.ch}`}
              type="button"
              onClick={() => pickTile(index)}
              disabled={!active || tile.used}
              className={`num grid h-12 w-11 place-items-center rounded-xl border text-lg font-bold uppercase transition ${
                tile.used
                  ? 'border-white/[0.04] bg-white/[0.015] text-slate-700'
                  : 'border-white/12 bg-white/[0.05] text-white hover:border-mint-400/45 hover:bg-mint-400/10 active:scale-95'
              }`}
            >
              {tile.ch}
            </button>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={erase}
            disabled={!active || picked.length === 0}
            className="btn-ghost btn-sm justify-center"
          >
            Erase letter
          </button>
          <button
            type="button"
            onClick={resetLetters}
            disabled={!active || picked.length === 0}
            className="btn-ghost btn-sm justify-center"
          >
            Clear word
          </button>
        </div>
        <p className="mt-2.5 text-center text-[10px] text-slate-600">
          Tap the letters in order, or type on your keyboard. Backspace erases.
        </p>
      </div>
    </div>
  );
}
