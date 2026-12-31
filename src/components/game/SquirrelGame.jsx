'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { TbBrandWhatsapp, TbPlayerPauseFilled, TbVolume, TbVolumeOff } from 'react-icons/tb';

import {
  addEffects,
  createEffects,
  drawGame,
  drawPower,
  moveEffects,
  NIGHT,
} from '@/components/game/drawGame';
import { challengeUrl, newSeed } from '@/lib/squirrel-game/challenge';
import { autopilot, createGame, multiplier, score, STEP, step } from '@/lib/squirrel-game/engine';
import { useLocalStorage } from '@/utils/hooks/useLocalStorage';

const SPRITES = ['squirrel', 'cookie', 'dog', 'cone'];
const POWERS = ['magnet', 'coffee', 'card'];
const KEYS = {
  ArrowLeft: 'left',
  a: 'left',
  ArrowRight: 'right',
  d: 'right',
  ArrowUp: 'jump',
  w: 'jump',
  ' ': 'jump',
};
const SWIPE = 24;
/** Long enough to see the fall, and not to start again with the last jump. */
const FALL_MS = 900;

const loadSprites = () =>
  Promise.all(
    SPRITES.map(async name => {
      const image = new Image();
      image.src = `/images/game/${name}.webp`;
      await image.decode();
      return [name, image];
    })
  ).then(Object.fromEntries);

const playSound = (name, rate = 1) => {
  const audio = new Audio(`/sounds/${name}.mp3`);
  audio.playbackRate = rate;
  audio.preservesPitch = false;
  // A browser may refuse sound; the game goes on without it.
  audio.play().catch(() => {});
};

function PowerIcon({ kind }) {
  const ref = useRef(null);
  useEffect(() => {
    const context = ref.current.getContext('2d');
    context.clearRect(0, 0, 72, 72);
    drawPower(context, kind, 36, 36, 34);
  }, [kind]);
  return <canvas ref={ref} width={72} height={72} aria-hidden='true' className='size-9 shrink-0' />;
}

/** `challenge`: the track and the points of the link that opened the page, if any. */
export default function SquirrelGame({ challenge }) {
  const t = useTranslations('SquirrelGame');
  const [phase, setPhase] = useState('ready');
  const [result, setResult] = useState(null);
  const [record, setRecord] = useLocalStorage('squirrelRecord', 0);
  const [isMuted, setIsMuted] = useLocalStorage('squirrelMuted', false);
  const canvasRef = useRef(null);
  const againRef = useRef(null);
  const run = useRef({ game: null, seed: 0, actions: [], effects: createEffects() });
  const swipe = useRef(null);
  const isPlaying = phase === 'playing';

  // What the loop needs to read, without starting it again when it changes.
  const latest = useRef({});
  useEffect(() => {
    latest.current = { phase, record, isMuted, setRecord };
  });

  const start = () => {
    // A challenge is always its own track; without one, a new track each time.
    const seed = challenge?.seed ?? newSeed();
    run.current = { game: createGame(seed), seed, actions: [], effects: createEffects() };
    setPhase('playing');
    canvasRef.current?.focus({ preventScroll: true });
  };
  const resume = () => {
    setPhase('playing');
    canvasRef.current?.focus({ preventScroll: true });
  };
  const act = useCallback(action => run.current.actions.push(action), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)');
    const font = getComputedStyle(document.body).fontFamily;
    const size = { width: 0, height: 0 };
    let sprites = null;
    let frame = 0;
    let before = 0;
    let owed = 0;
    let isGone = false;
    let fall = 0;

    // Behind the start screen it plays by itself.
    run.current.game ??= createGame(newSeed());

    const react = event => {
      const { game, effects, seed } = run.current;
      const { isMuted, record, setRecord } = latest.current;
      if (event === 'cookie') {
        if (!isMuted) playSound('cookie', 1 + Math.min(game.streak % 10, 9) * 0.05);
        const gained = `+${10 * multiplier(game) * (game.coffee > 0 ? 2 : 1)}`;
        if (!isStill.matches) addEffects(effects, size, game, gained);
      }
      if (event === 'saved' && !isStill.matches) effects.shake = 0.25;
      if (event !== 'crash') return;

      if (!isMuted) playSound('gameover');
      if (!isStill.matches) effects.shake = 0.4;
      const points = score(game);
      const isRecord = points > record;
      if (isRecord) setRecord(points);
      setPhase('falling');
      fall = window.setTimeout(() => {
        setResult({
          points,
          seed,
          isRecord,
          cookies: game.cookies,
          metres: Math.floor(game.distance),
        });
        setPhase('over');
      }, FALL_MS);
    };

    const paint = now => {
      frame = requestAnimationFrame(paint);
      const { phase } = latest.current;
      // After a slow frame it slows down instead of jumping ahead. The first frame can
      // carry a time from before it was asked for.
      const seconds = Math.max(0, Math.min(0.1, (now - before) / 1000));
      before = now;
      if (size.width === 0) return;

      const isDemo = phase === 'ready';
      const isMoving = phase === 'playing' || (isDemo && !isStill.matches);
      if (isMoving) {
        owed += seconds;
        while (owed >= STEP) {
          owed -= STEP;
          const { game } = run.current;
          const events = step(game, isDemo ? autopilot(game) : run.current.actions.splice(0));
          if (!isDemo) events.forEach(react);
        }
      }
      if (isMoving || phase === 'falling' || (phase === 'over' && !isStill.matches)) {
        moveEffects(run.current.effects, seconds);
      }
      drawGame(context, {
        game: run.current.game,
        effects: run.current.effects,
        sprites,
        size,
        firstHour: document.documentElement.dataset.theme === 'dark' ? NIGHT : 0,
        lead: owed,
        font,
        hasNumbers: !isDemo,
      });
    };

    const resize = new ResizeObserver(([{ contentRect }]) => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      size.width = contentRect.width;
      size.height = contentRect.height;
      canvas.width = Math.round(size.width * ratio);
      canvas.height = Math.round(size.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    });
    resize.observe(canvas);

    loadSprites().then(loaded => {
      if (isGone) return;
      sprites = loaded;
      before = performance.now();
      frame = requestAnimationFrame(paint);
    });

    return () => {
      isGone = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(fall);
      resize.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const pause = () => setPhase('paused');
    const onKey = event => {
      if (event.key === 'Escape' || event.key === 'p') {
        pause();
        return;
      }
      const action = KEYS[event.key];
      // Someone on the sound button, with Enter or Space, wants that button.
      if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === ' ' && event.target.closest?.('button, a')) return;
      event.preventDefault();
      if (!event.repeat) act(action);
    };
    const onHide = () => document.hidden && pause();
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [isPlaying, act]);

  useEffect(() => {
    if (phase === 'over' || phase === 'paused') againRef.current?.focus({ preventScroll: true });
  }, [phase]);

  // Touch and mouse: a swipe, or a tap on the side to go to; the middle jumps.
  const onPointerDown = event => {
    if (!isPlaying) return;
    swipe.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = event => {
    if (!swipe.current) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right');
    else if (dy < 0) act('jump');
    swipe.current = null;
  };
  const onPointerUp = event => {
    if (!swipe.current) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const place = (event.clientX - left) / width;
    if (place < 0.34) act('left');
    else if (place > 0.66) act('right');
    else act('jump');
    swipe.current = null;
  };

  const share = () => {
    const url = challengeUrl(window.location.origin, result);
    const text = t('shareText', { points: result.points, url });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const hasWon = challenge && result && result.points > challenge.points;

  return (
    <div className='mx-auto w-full max-w-xl px-3 pb-6 pt-3'>
      <h1 className='mb-3 text-center text-xl font-bold sm:text-2xl text-base-content'>{t('title')}</h1>

      <div className='relative h-[calc(100dvh-10rem)] max-h-[760px] min-h-[420px] overflow-hidden rounded-2xl border border-base-300 bg-base-300 shadow-lg'>
        <canvas
          ref={canvasRef}
          tabIndex={isPlaying ? 0 : -1}
          role='application'
          aria-label={t('canvas')}
          className='absolute inset-0 size-full touch-none select-none outline-none'
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (swipe.current = null)}
        />

        <div className='absolute right-3 top-3 flex gap-2'>
          <button
            type='button'
            className='btn btn-circle btn-sm size-11 border-0 bg-[#1e140e]/70 text-white hover:bg-[#1e140e]'
            aria-label={t('mute')}
            aria-pressed={isMuted}
            onClick={() => setIsMuted(!isMuted)}
          >
            {isMuted ? <TbVolumeOff size={22} /> : <TbVolume size={22} />}
          </button>
          {isPlaying && (
            <button
              type='button'
              className='btn btn-circle btn-sm size-11 border-0 bg-[#1e140e]/70 text-white hover:bg-[#1e140e]'
              aria-label={t('pause')}
              onClick={() => setPhase('paused')}
            >
              <TbPlayerPauseFilled size={20} />
            </button>
          )}
        </div>

        {(phase === 'ready' || phase === 'paused' || phase === 'over') && (
          <div className='absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/40 p-4'>
            <div className='my-auto w-full max-w-sm rounded-2xl bg-base-100 p-5 text-center text-base-content shadow-xl'>
              {phase === 'ready' && (
                <>
                  {challenge && (
                    <p className='mb-3 rounded-xl bg-primary-orange px-3 py-2 font-bold text-[#1a1108]'>
                      {t('challenge', { points: challenge.points })}
                    </p>
                  )}
                  <p>{t('goal')}</p>
                  <ul className='my-4 flex flex-col gap-2 text-left text-sm'>
                    {POWERS.map(kind => (
                      <li key={kind} className='flex items-center gap-3'>
                        <PowerIcon kind={kind} />
                        <span>{t(`powers.${kind}`)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className='text-sm text-secondary'>
                    <span className='[@media(pointer:coarse)]:hidden'>{t('keys')}</span>
                    <span className='hidden [@media(pointer:coarse)]:inline'>{t('touch')}</span>
                  </p>
                </>
              )}

              {phase === 'paused' && <p className='text-xl font-bold'>{t('pauseTitle')}</p>}

              {phase === 'over' && (
                <div role='status'>
                  <p className='font-bold text-secondary'>
                    {hasWon ? t('won') : result.isRecord ? t('newRecord') : t('over')}
                  </p>
                  <p className='text-5xl font-extrabold tabular-nums'>{result.points}</p>
                  <p className='mt-1 text-sm text-secondary'>
                    {t('summary', { cookies: result.cookies, metres: result.metres })}
                  </p>
                  {challenge && !hasWon && (
                    <p className='mt-2 text-sm font-semibold'>
                      {t('missing', { points: challenge.points - result.points + 1 })}
                    </p>
                  )}
                </div>
              )}

              {phase !== 'paused' && record > 0 && (
                <p className='mt-3 text-sm font-semibold'>{t('record', { points: record })}</p>
              )}

              <button
                ref={againRef}
                type='button'
                className='btn mt-4 w-full border-0 bg-primary-orange text-lg text-[#1a1108] hover:bg-orange-600'
                onClick={phase === 'paused' ? resume : start}
              >
                {t(phase === 'ready' ? 'start' : phase === 'paused' ? 'resume' : 'again')}
              </button>
              {phase === 'over' && (
                <button type='button' className='btn btn-outline mt-2 w-full' onClick={share}>
                  <TbBrandWhatsapp size={20} aria-hidden='true' />
                  {t('share')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
