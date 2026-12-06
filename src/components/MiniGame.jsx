import { useState, useEffect, useRef, useCallback } from 'react';
import { X, RotateCcw } from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';

const LOGICAL_WIDTH = 600;
const LOGICAL_HEIGHT = 200;
const GROUND_Y = 164;

const DINO_X = 52;
const DINO_STAND_W = 28;
const DINO_STAND_H = 34;
const DINO_DUCK_W = 38;
const DINO_DUCK_H = 20;

const GRAVITY = 0.65;
const JUMP_VELOCITY = -11.5;
const INITIAL_SPEED = 5.2;
const MAX_SPEED = 11.5;
const SPEED_INCREMENT = 0.0018;

const HIGH_SCORE_KEY = 'dinoHighScore';

function readThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  const get = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
  return {
    bgPrimary: get('--color-bg-primary', '#0f0f1a'),
    bgCard: get('--color-bg-card', '#1a1a2e'),
    accent: get('--color-accent', '#facc15'),
    textPrimary: get('--color-text-primary', '#f8fafc'),
    textSecondary: get('--color-text-secondary', '#94a3b8'),
  };
}

function getStoredHighScore() {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(value) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(value));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export default function MiniGame() {
  const [isOpen, setIsOpen] = useState(false);
  const [gameState, setGameState] = useState('idle'); // 'idle' | 'playing' | 'gameover'
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => getStoredHighScore());

  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const gameStateRef = useRef('idle');
  const highScoreRef = useRef(highScore);
  const colorsRef = useRef(readThemeColors());

  // Mutable simulation state kept in a ref for 60fps loop without React re-renders
  const simRef = useRef(null);

  const initSim = useCallback(() => {
    const pebbles = Array.from({ length: 18 }, (_, i) => ({
      x: i * 36 + Math.random() * 20,
      y: GROUND_Y + 6 + Math.random() * 14,
      w: 2 + Math.floor(Math.random() * 4),
    }));

    simRef.current = {
      dinoY: GROUND_Y - DINO_STAND_H,
      dinoVy: 0,
      isJumping: false,
      isDucking: false,
      legFrame: 0,
      legTimer: 0,
      speed: INITIAL_SPEED,
      distance: 0,
      score: 0,
      obstacles: [],
      spawnTimer: 45,
      pebbles,
      lastTime: 0,
    };
  }, []);

  const setSyncedGameState = useCallback((next) => {
    gameStateRef.current = next;
    setGameState(next);
  }, []);

  const closeGame = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsOpen(false);
    setSyncedGameState('idle');
  }, [setSyncedGameState]);

  const startOrRestart = useCallback(() => {
    colorsRef.current = readThemeColors();
    initSim();
    setScore(0);
    setSyncedGameState('playing');
  }, [initSim, setSyncedGameState]);

  const triggerJump = useCallback(() => {
    if (gameStateRef.current === 'idle') {
      startOrRestart();
      if (simRef.current) {
        simRef.current.dinoVy = JUMP_VELOCITY;
        simRef.current.isJumping = true;
      }
      return;
    }

    if (gameStateRef.current === 'gameover') {
      startOrRestart();
      return;
    }

    const sim = simRef.current;
    if (sim && !sim.isJumping) {
      sim.dinoVy = JUMP_VELOCITY;
      sim.isJumping = true;
      sim.isDucking = false;
    }
  }, [startOrRestart]);

  // Listen for global 'open-minigame' event
  useEffect(() => {
    const handleOpen = () => {
      colorsRef.current = readThemeColors();
      initSim();
      setScore(0);
      setHighScore(getStoredHighScore());
      highScoreRef.current = getStoredHighScore();
      setSyncedGameState('idle');
      setIsOpen(true);
    };

    window.addEventListener('open-minigame', handleOpen);
    return () => window.removeEventListener('open-minigame', handleOpen);
  }, [initSim, setSyncedGameState]);

  // Keyboard controls (only active while modal is open)
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeGame();
        return;
      }

      if (e.code === 'Space' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat) {
          triggerJump();
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const sim = simRef.current;
        if (sim && gameStateRef.current === 'playing') {
          sim.isDucking = true;
          if (sim.isJumping && sim.dinoVy < 4) {
            // Fast-fall when pressing down mid-air
            sim.dinoVy = 4;
          }
        }
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (simRef.current) {
          simRef.current.isDucking = false;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isOpen, closeGame, triggerJump]);

  // Canvas setup, resize DPR scaling, and main game loop
  useEffect(() => {
    if (!isOpen) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const setupCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = LOGICAL_WIDTH * dpr;
      canvas.height = LOGICAL_HEIGHT * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    setupCanvasSize();
    window.addEventListener('resize', setupCanvasSize);

    const drawDino = (sim, colors) => {
      const isDuck = sim.isDucking && !sim.isJumping;
      const w = isDuck ? DINO_DUCK_W : DINO_STAND_W;
      const h = isDuck ? DINO_DUCK_H : DINO_STAND_H;
      const x = DINO_X;
      const y = isDuck ? GROUND_Y - DINO_DUCK_H : sim.dinoY;

      ctx.fillStyle = colors.accent;

      if (isDuck) {
        // Low-profile ducking body
        ctx.fillRect(x, y + 4, w - 6, h - 8);
        // Head
        ctx.fillRect(x + w - 14, y, 14, 12);
        // Eye
        ctx.fillStyle = colors.bgPrimary;
        ctx.fillRect(x + w - 6, y + 3, 3, 3);
        // Legs
        ctx.fillStyle = colors.accent;
        if (sim.legFrame === 0) {
          ctx.fillRect(x + 6, y + h - 5, 5, 5);
          ctx.fillRect(x + 18, y + h - 3, 5, 3);
        } else {
          ctx.fillRect(x + 6, y + h - 3, 5, 3);
          ctx.fillRect(x + 18, y + h - 5, 5, 5);
        }
        return;
      }

      // Standing / running / jumping dino
      // Tail
      ctx.fillRect(x, y + 14, 6, 8);
      // Torso
      ctx.fillRect(x + 5, y + 10, 16, 16);
      // Head
      ctx.fillRect(x + 12, y, 16, 13);
      // Snout
      ctx.fillRect(x + 24, y + 3, 4, 7);
      // Arm
      ctx.fillRect(x + 21, y + 15, 5, 3);

      // Eye
      ctx.fillStyle = colors.bgPrimary;
      ctx.fillRect(x + 19, y + 3, 3, 3);

      // Legs
      ctx.fillStyle = colors.accent;
      if (sim.isJumping || gameStateRef.current !== 'playing') {
        ctx.fillRect(x + 7, y + 26, 5, 8);
        ctx.fillRect(x + 15, y + 26, 5, 8);
      } else if (sim.legFrame === 0) {
        ctx.fillRect(x + 7, y + 26, 5, 8);
        ctx.fillRect(x + 15, y + 26, 5, 4);
      } else {
        ctx.fillRect(x + 7, y + 26, 5, 4);
        ctx.fillRect(x + 15, y + 26, 5, 8);
      }
    };

    const drawObstacle = (obs, colors) => {
      if (obs.type === 'ptero') {
        ctx.fillStyle = colors.textPrimary;
        // Body
        ctx.fillRect(obs.x + 6, obs.y + 8, 18, 8);
        // Beak
        ctx.fillRect(obs.x, obs.y + 10, 7, 4);
        // Wing flap
        if (obs.wingFrame === 0) {
          ctx.fillRect(obs.x + 10, obs.y, 8, 9);
        } else {
          ctx.fillRect(obs.x + 10, obs.y + 15, 8, 8);
        }
        return;
      }

      // Cactus
      ctx.fillStyle = colors.textPrimary;
      const trunkW = Math.max(8, Math.floor(obs.w * 0.45));
      const trunkX = obs.x + Math.floor((obs.w - trunkW) / 2);
      ctx.fillRect(trunkX, obs.y, trunkW, obs.h);

      // Left & right cactus arms for wider cacti
      if (obs.w >= 16) {
        ctx.fillRect(obs.x, obs.y + 8, 5, Math.floor(obs.h * 0.4));
        ctx.fillRect(obs.x, obs.y + Math.floor(obs.h * 0.4) + 4, Math.floor(obs.w / 2), 4);
        ctx.fillRect(obs.x + obs.w - 5, obs.y + 5, 5, Math.floor(obs.h * 0.35));
        ctx.fillRect(
          obs.x + Math.floor(obs.w / 2),
          obs.y + Math.floor(obs.h * 0.35) + 2,
          Math.floor(obs.w / 2),
          4
        );
      }
    };

    const spawnObstacle = (sim) => {
      const canSpawnPtero = sim.score >= 250 && Math.random() < 0.25;
      if (canSpawnPtero) {
        const heights = [GROUND_Y - 26, GROUND_Y - 46];
        const y = heights[Math.floor(Math.random() * heights.length)];
        sim.obstacles.push({
          type: 'ptero',
          x: LOGICAL_WIDTH + 20,
          y,
          w: 28,
          h: 22,
          wingFrame: 0,
          wingTimer: 0,
        });
        return;
      }

      const variants = [
        { w: 14, h: 28 },
        { w: 20, h: 36 },
        { w: 28, h: 30 },
      ];
      const chosen = variants[Math.floor(Math.random() * variants.length)];
      sim.obstacles.push({
        type: 'cactus',
        x: LOGICAL_WIDTH + 20,
        y: GROUND_Y - chosen.h,
        w: chosen.w,
        h: chosen.h,
      });
    };

    const checkCollision = (sim) => {
      const isDuck = sim.isDucking && !sim.isJumping;
      const dinoW = isDuck ? DINO_DUCK_W : DINO_STAND_W;
      const dinoH = isDuck ? DINO_DUCK_H : DINO_STAND_H;
      const dinoY = isDuck ? GROUND_Y - DINO_DUCK_H : sim.dinoY;

      // Forgiving hitbox padding
      const padX = 5;
      const padY = 4;
      const ax1 = DINO_X + padX;
      const ay1 = dinoY + padY;
      const ax2 = DINO_X + dinoW - padX;
      const ay2 = dinoY + dinoH - padY;

      for (const obs of sim.obstacles) {
        const bx1 = obs.x + 3;
        const by1 = obs.y + 3;
        const bx2 = obs.x + obs.w - 3;
        const by2 = obs.y + obs.h - 3;

        if (ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1) {
          return true;
        }
      }
      return false;
    };

    const renderFrame = (timestamp) => {
      const sim = simRef.current;
      const colors = colorsRef.current;
      if (!sim) return;

      const dt = sim.lastTime ? Math.min((timestamp - sim.lastTime) / 16.6667, 2.5) : 1;
      sim.lastTime = timestamp;

      if (gameStateRef.current === 'playing') {
        // Speed scaling
        sim.speed = Math.min(MAX_SPEED, sim.speed + SPEED_INCREMENT * dt);
        sim.distance += sim.speed * dt;
        const nextScore = Math.floor(sim.distance / 8);
        if (nextScore !== sim.score) {
          sim.score = nextScore;
          setScore(nextScore);
        }

        // Dino physics
        if (sim.isJumping) {
          sim.dinoY += sim.dinoVy * dt;
          sim.dinoVy += GRAVITY * dt;
          if (sim.dinoY >= GROUND_Y - DINO_STAND_H) {
            sim.dinoY = GROUND_Y - DINO_STAND_H;
            sim.dinoVy = 0;
            sim.isJumping = false;
          }
        }

        // Leg animation
        sim.legTimer += dt;
        if (sim.legTimer >= 6) {
          sim.legTimer = 0;
          sim.legFrame = sim.legFrame === 0 ? 1 : 0;
        }

        // Ground pebbles
        for (const p of sim.pebbles) {
          p.x -= sim.speed * dt;
          if (p.x + p.w < 0) {
            p.x = LOGICAL_WIDTH + Math.random() * 25;
            p.y = GROUND_Y + 6 + Math.random() * 14;
          }
        }

        // Obstacles
        sim.spawnTimer -= dt;
        if (sim.spawnTimer <= 0) {
          spawnObstacle(sim);
          const minGap = Math.max(38, 72 - (sim.speed - INITIAL_SPEED) * 4);
          sim.spawnTimer = minGap + Math.random() * 38;
        }

        for (let i = sim.obstacles.length - 1; i >= 0; i -= 1) {
          const obs = sim.obstacles[i];
          obs.x -= sim.speed * dt * (obs.type === 'ptero' ? 1.12 : 1);
          if (obs.type === 'ptero') {
            obs.wingTimer += dt;
            if (obs.wingTimer >= 10) {
              obs.wingTimer = 0;
              obs.wingFrame = obs.wingFrame === 0 ? 1 : 0;
            }
          }
          if (obs.x + obs.w < -20) {
            sim.obstacles.splice(i, 1);
          }
        }

        if (checkCollision(sim)) {
          if (sim.score > highScoreRef.current) {
            highScoreRef.current = sim.score;
            setHighScore(sim.score);
            saveHighScore(sim.score);
          }
          setSyncedGameState('gameover');
        }
      }

      // Clear canvas
      ctx.fillStyle = colors.bgPrimary;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Ground line
      ctx.strokeStyle = colors.textSecondary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(LOGICAL_WIDTH, GROUND_Y);
      ctx.stroke();

      // Pebbles
      ctx.fillStyle = colors.textSecondary;
      for (const p of sim.pebbles) {
        ctx.fillRect(p.x, p.y, p.w, 2);
      }

      // Obstacles & Dino
      for (const obs of sim.obstacles) {
        drawObstacle(obs, colors);
      }
      drawDino(sim, colors);

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);

    return () => {
      window.removeEventListener('resize', setupCanvasSize);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isOpen, setSyncedGameState]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[200] flex items-center justify-center px-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeGame}
          className="absolute inset-0 bg-bg-primary/95 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-2xl bg-bg-card border border-white/10 p-6 sm:p-8 rounded-2xl shadow-2xl flex flex-col items-center overflow-hidden"
        >
          {/* Close Button */}
          <button
            onClick={closeGame}
            aria-label="Close mini-game"
            className="absolute top-4 right-4 text-text-secondary hover:text-text-primary transition-colors focus:outline-none"
          >
            <X size={20} />
          </button>

          {/* Header & Scoreboard */}
          <div className="w-full flex items-center justify-between mb-4 pr-8">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-text-primary tracking-tight">Dino Run</span>
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded bg-accent/15 text-accent border border-accent/20">
                Arcade
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono text-xs sm:text-sm">
              <span className="text-text-secondary">
                HI <span className="text-text-primary font-bold">{String(highScore).padStart(5, '0')}</span>
              </span>
              <span className="text-accent font-bold">{String(score).padStart(5, '0')}</span>
            </div>
          </div>

          {/* Canvas Container */}
          <div className="relative w-full rounded-xl overflow-hidden border border-white/10 bg-bg-primary">
            <canvas
              ref={canvasRef}
              onPointerDown={triggerJump}
              className="block w-full h-auto aspect-[3/1] cursor-pointer touch-none select-none"
            />

            {gameState === 'idle' && (
              <div
                onPointerDown={triggerJump}
                className="absolute inset-0 flex flex-col items-center justify-center bg-bg-primary/40 backdrop-blur-[1px] cursor-pointer select-none"
              >
                <p className="text-sm sm:text-base font-bold text-text-primary tracking-wide">
                  Press <span className="text-accent font-mono">Space</span> or <span className="text-accent">Tap</span> to Jump
                </p>
                <p className="text-xs text-text-secondary mt-1">
                  Use <span className="font-mono">↓</span> to duck
                </p>
              </div>
            )}

            {gameState === 'gameover' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg-primary/75 backdrop-blur-xs">
                <p className="text-base sm:text-lg font-bold text-text-primary tracking-widest uppercase mb-1">
                  Game Over
                </p>
                <p className="text-xs font-mono text-text-secondary mb-4">
                  Score: <span className="text-accent font-bold">{score}</span> · Best:{' '}
                  <span className="text-text-primary font-bold">{highScore}</span>
                </p>
                <button
                  onClick={startOrRestart}
                  className="inline-flex items-center gap-2 bg-accent text-bg-primary font-bold text-xs sm:text-sm px-5 py-2.5 rounded-md hover:-translate-y-0.5 transition-transform shadow-[0_0_15px_rgba(250,204,21,0.25)] uppercase tracking-wider"
                >
                  <RotateCcw size={15} />
                  Restart
                </button>
              </div>
            )}
          </div>

          {/* Controls Hint */}
          <p className="text-[11px] text-text-secondary font-mono mt-4 text-center">
            Space / ↑ / Tap: Jump &nbsp;·&nbsp; ↓: Duck &nbsp;·&nbsp; Esc: Close
          </p>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
