import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { STRNGR_LOGO_PATH } from '../lib/constants';

interface IntroSplashProps {
  readyToExit: boolean;
  onComplete: () => void;
}

const LETTERS = ['S', 'T', 'R', 'N', 'G', 'R'];
const TAGLINE_WORDS = ['Stranger', 'connections,', 'reimagined.'];

// Converging spark shards radiating inward to collide at the logo core
const CONVERGE_SHARDS = [
  { x: -240, y: -150, rotate: -38, color: 'from-violet-500 to-fuchsia-400', len: 54, delay: 0.04 },
  { x: 250, y: -130, rotate: 32, color: 'from-cyan-400 to-blue-500', len: 62, delay: 0.08 },
  { x: -270, y: 80, rotate: 24, color: 'from-indigo-400 to-cyan-300', len: 48, delay: 0.06 },
  { x: 260, y: 120, rotate: -28, color: 'from-fuchsia-500 to-violet-400', len: 58, delay: 0.1 },
  { x: -120, y: -220, rotate: -72, color: 'from-cyan-300 to-violet-400', len: 44, delay: 0.12 },
  { x: 130, y: 215, rotate: 74, color: 'from-violet-400 to-cyan-400', len: 50, delay: 0.09 },
  { x: 0, y: -245, rotate: 90, color: 'from-cyan-400 to-indigo-400', len: 46, delay: 0.05 },
  { x: 0, y: 240, rotate: -90, color: 'from-purple-500 to-cyan-300', len: 46, delay: 0.07 },
];

const ORBIT_PARTICLES = [
  { angle: 18, radius: 112, size: 4, color: '#22d3ee', delay: 0.56 },
  { angle: 82, radius: 126, size: 3.5, color: '#a855f7', delay: 0.6 },
  { angle: 145, radius: 108, size: 4.5, color: '#818cf8', delay: 0.58 },
  { angle: 210, radius: 124, size: 3.5, color: '#22d3ee', delay: 0.62 },
  { angle: 268, radius: 115, size: 4, color: '#c084fc', delay: 0.57 },
  { angle: 328, radius: 130, size: 3.5, color: '#38bdf8', delay: 0.61 },
];

export function IntroSplash({ readyToExit, onComplete }: IntroSplashProps) {
  const [minSequenceDone, setMinSequenceDone] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const fadeStartedRef = useRef(false);
  const doneTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Prevent scrolling while unskippable intro is active
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Short, punchy unskippable sequence timer (~2.55s)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMinSequenceDone(true);
    }, 2550);
    return () => window.clearTimeout(timer);
  }, []);

  // Trigger smooth fade into the home screen once both sequence and app auth are ready
  useEffect(() => {
    if (!minSequenceDone || !readyToExit || fadeStartedRef.current) return;
    fadeStartedRef.current = true;
    setIsFadingOut(true);
    doneTimerRef.current = window.setTimeout(() => {
      onCompleteRef.current();
    }, 580);
  }, [minSequenceDone, readyToExit]);

  // Only cancel the unmount timer if the splash component itself unmounts
  useEffect(() => {
    return () => {
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
      }
    };
  }, []);

  const particles = useMemo(
    () =>
      ORBIT_PARTICLES.map((p) => {
        const rad = (p.angle * Math.PI) / 180;
        return {
          ...p,
          dx: Math.cos(rad) * p.radius,
          dy: Math.sin(rad) * p.radius,
        };
      }),
    []
  );

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading STRNGR"
      initial={{ opacity: 1 }}
      animate={{
        opacity: isFadingOut ? 0 : 1,
        scale: isFadingOut ? 1.045 : 1,
        filter: isFadingOut ? 'blur(8px)' : 'blur(0px)',
      }}
      transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed inset-0 z-[100] bg-[#080812] flex flex-col items-center justify-center overflow-hidden select-none ${
        isFadingOut ? 'pointer-events-none' : 'cursor-wait'
      }`}
    >
      {/* Atmospheric subtle grid */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.5 }}
        transition={{ duration: 0.8 }}
        className="absolute inset-0 ambient-grid pointer-events-none"
      />

      {/* Pulsing radial violet / cyan nebula behind the logo core */}
      <motion.div
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{
          scale: [0.25, 1.3, 1.05],
          opacity: [0, 0.85, 0.58],
        }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        className="absolute w-[520px] h-[520px] sm:w-[680px] sm:h-[680px] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(139,92,246,0.34) 0%, rgba(34,211,238,0.16) 36%, rgba(8,8,18,0) 70%)',
        }}
      />

      {/* Central kinetic stage */}
      <div className="relative flex flex-col items-center justify-center px-6">
        {/* Logo assembly chamber */}
        <div className="relative h-44 w-44 sm:h-52 sm:w-52 flex items-center justify-center">
          {/* Outer rotating orbital ring (violet) */}
          <motion.div
            initial={{ scale: 2.1, opacity: 0, rotate: -140 }}
            animate={{ scale: [2.1, 0.94, 1], opacity: [0, 0.9, 0.45], rotate: 45 }}
            transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border border-dashed border-violet-400/45 pointer-events-none"
          />

          {/* Inner counter-rotating orbital ring (electric cyan) */}
          <motion.div
            initial={{ scale: 0.3, opacity: 0, rotate: 180 }}
            animate={{ scale: [0.3, 1.15, 0.86], opacity: [0, 0.85, 0.55], rotate: -120 }}
            transition={{ duration: 1.1, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-3 rounded-full border border-cyan-400/35 pointer-events-none"
          />

          {/* Converging energy shards snapping inward toward the center */}
          {CONVERGE_SHARDS.map((shard, idx) => (
            <motion.span
              key={idx}
              initial={{ x: shard.x, y: shard.y, opacity: 0, scaleX: 1.4, rotate: shard.rotate }}
              animate={{ x: 0, y: 0, opacity: [0, 1, 0.95, 0], scaleX: [1.4, 0.9, 0.2], rotate: shard.rotate }}
              transition={{
                duration: 0.54,
                delay: shard.delay,
                ease: [0.55, 0.06, 0.68, 0.19],
              }}
              style={{ width: shard.len }}
              className={`absolute h-[2.5px] rounded-full bg-gradient-to-r ${shard.color} shadow-[0_0_12px_rgba(34,211,238,0.65)] pointer-events-none`}
            />
          ))}

          {/* Collision shockwave ring #1 (cyan) */}
          <motion.div
            initial={{ scale: 0.35, opacity: 0 }}
            animate={{ scale: [0.35, 2.35], opacity: [0, 0.9, 0] }}
            transition={{ duration: 0.85, delay: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="absolute h-32 w-32 rounded-full border-2 border-cyan-300/70 shadow-[0_0_28px_rgba(34,211,238,0.5)] pointer-events-none"
          />

          {/* Collision shockwave ring #2 (violet) */}
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: [0.4, 2.8], opacity: [0, 0.7, 0] }}
            transition={{ duration: 1.0, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="absolute h-28 w-28 rounded-full border border-violet-400/70 pointer-events-none"
          />

          {/* Energy burst particles exploding outward on logo lock */}
          {particles.map((p, idx) => (
            <motion.span
              key={idx}
              initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
              animate={{
                x: [0, p.dx],
                y: [0, p.dy],
                scale: [0, 1.4, 0],
                opacity: [0, 1, 0],
              }}
              transition={{ duration: 0.82, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
              style={{
                width: p.size,
                height: p.size,
                backgroundColor: p.color,
                boxShadow: `0 0 12px ${p.color}`,
              }}
              className="absolute rounded-full pointer-events-none"
            />
          ))}

          {/* Real uploaded STRNGR logo assembled from split halves slamming together */}
          <div className="relative h-28 w-28 sm:h-32 sm:w-32">
            {/* Soft aura bloom underneath */}
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.4, 1.25, 1], opacity: [0, 0.9, 0.65] }}
              transition={{ duration: 0.75, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-violet-600/45 via-indigo-500/30 to-cyan-400/45 blur-xl pointer-events-none"
            />

            {!imgFailed ? (
              <>
                {/* Left diagonal half flying in from top-left */}
                <motion.div
                  initial={{ x: -86, y: -42, rotate: -22, opacity: 0, scale: 0.7 }}
                  animate={{ x: [ -86, 6, 0 ], y: [ -42, 2, 0 ], rotate: [ -22, 3, 0 ], opacity: [0, 1, 1], scale: [0.7, 1.06, 1] }}
                  transition={{ duration: 0.62, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded-2xl overflow-hidden bg-[#080812]"
                  style={{ clipPath: 'polygon(0 0, 56% 0, 44% 100%, 0 100%)' }}
                >
                  <img
                    src={STRNGR_LOGO_PATH}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover scale-[1.55] strngr-logo-mask"
                  />
                </motion.div>

                {/* Right diagonal half flying in from bottom-right */}
                <motion.div
                  initial={{ x: 86, y: 42, rotate: 22, opacity: 0, scale: 0.7 }}
                  animate={{ x: [ 86, -6, 0 ], y: [ 42, -2, 0 ], rotate: [ 22, -3, 0 ], opacity: [0, 1, 1], scale: [0.7, 1.06, 1] }}
                  transition={{ duration: 0.62, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded-2xl overflow-hidden bg-[#080812]"
                  style={{ clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)' }}
                >
                  <img
                    src={STRNGR_LOGO_PATH}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover scale-[1.55] strngr-logo-mask"
                  />
                </motion.div>

                {/* Unified seamless logo locking over the seam with subtle sheen sweep */}
                <motion.div
                  initial={{ opacity: 0, scale: 1.14 }}
                  animate={{ opacity: 1, scale: [1.14, 0.96, 1] }}
                  transition={{ duration: 0.45, delay: 0.52, ease: [0.16, 1, 0.3, 1] }}
                  className="relative h-full w-full rounded-2xl overflow-hidden bg-[#080812] shadow-[0_0_52px_rgba(139,92,246,0.45),0_0_24px_rgba(34,211,238,0.28)] ring-1 ring-white/15"
                >
                  <img
                    src={STRNGR_LOGO_PATH}
                    alt="STRNGR logo"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover scale-[1.55] strngr-logo-mask"
                  />

                  {/* Diagonal glass sheen sweep */}
                  <motion.div
                    initial={{ x: '-140%' }}
                    animate={{ x: '220%' }}
                    transition={{ duration: 0.72, delay: 0.82, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none"
                  />
                </motion.div>
              </>
            ) : (
              <motion.div
                initial={{ scale: 0.3, opacity: 0, rotate: -18 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full rounded-2xl bg-[#0e0f20] border border-violet-400/35 flex items-center justify-center shadow-[0_0_40px_rgba(139,92,246,0.4)]"
              >
                <span className="font-display font-extrabold text-5xl strngr-gradient-text">S</span>
              </motion.div>
            )}
          </div>
        </div>

        {/* Kinetic Wordmark */}
        <motion.div
          initial={{ letterSpacing: '0.52em', opacity: 0 }}
          animate={{ letterSpacing: '0.18em', opacity: 1 }}
          transition={{ duration: 0.68, delay: 0.64, ease: [0.16, 1, 0.3, 1] }}
          className="mt-7 flex items-center justify-center"
        >
          {LETTERS.map((letter, idx) => (
            <motion.span
              key={idx}
              initial={{ y: 20, opacity: 0, filter: 'blur(6px)' }}
              animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
              transition={{
                duration: 0.42,
                delay: 0.62 + idx * 0.05,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="font-display text-4xl sm:text-5xl font-extrabold text-white drop-shadow-[0_0_24px_rgba(139,92,246,0.35)]"
            >
              {letter}
            </motion.span>
          ))}
        </motion.div>

        {/* Drawing neon accent line */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.65, delay: 1.02, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4 h-[2px] w-44 sm:w-56 origin-center rounded-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_16px_rgba(34,211,238,0.65)]"
        />

        {/* Animated Tagline */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 overflow-hidden">
          {TAGLINE_WORDS.map((word, idx) => (
            <span key={word} className="inline-block overflow-hidden">
              <motion.span
                initial={{ y: '120%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={{
                  duration: 0.48,
                  delay: 1.12 + idx * 0.14,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`inline-block font-display text-sm sm:text-base font-medium tracking-[0.04em] ${
                  idx === TAGLINE_WORDS.length - 1
                    ? 'strngr-gradient-text font-semibold'
                    : 'text-slate-300'
                }`}
              >
                {word}
              </motion.span>
            </span>
          ))}
        </div>
      </div>

      {/* Minimal sleek progress line at bottom (no text clutter) */}
      <div className="absolute bottom-12 left-1/2 -translate-x-1/2 w-40 sm:w-52 h-[2px] rounded-full bg-white/10 overflow-hidden">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 2.38, ease: [0.22, 1, 0.36, 1] }}
          className="h-full w-full origin-left bg-gradient-to-r from-violet-500 via-indigo-400 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.7)]"
        />
      </div>
    </motion.div>
  );
}
