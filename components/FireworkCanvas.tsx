
import React, { useEffect, useRef, useCallback } from 'react';
import { Particle } from '../types.ts';

interface FireworkCanvasProps {
  launchRequest: { wish: string; id: number } | null;
}

interface SubtleSpark {
  id: string;
  x: number;
  y: number;
  color: string;
  alpha: number;
  fadeSpeed: number;
  size: number;
  isFadingOut: boolean;
}

const DEFAULT_FONT_SIZE = 10;
const GRAVITY = 0.2; 
const FRICTION = 0.99; 
const GROUND_MARGIN = 5;
const BOUNCE_RESTITUTION = 0.3; // Energy kept after bounce
const SETTLE_THRESHOLD = 0.8;   // Velocity below which it settles

// Helper: Get corners of an oriented rectangle
const getCorners = (p: Particle) => {
  const w = p.width || 20;
  const h = p.height || 10;
  const cos = Math.cos(p.rotation);
  const sin = Math.sin(p.rotation);
  const hw = w / 2;
  const hh = h / 2;

  return [
    { x: p.x - hw * cos + hh * sin, y: p.y - hw * sin - hh * cos },
    { x: p.x + hw * cos + hh * sin, y: p.y + hw * sin - hh * cos },
    { x: p.x + hw * cos - hh * sin, y: p.y + hw * sin + hh * cos },
    { x: p.x - hw * cos - hh * sin, y: p.y - hw * sin + hh * cos },
  ];
};

// Helper: SAT Collision Detection for OBB
const checkCollision = (p1: Particle, p2: Particle): boolean => {
  const corners1 = getCorners(p1);
  const corners2 = getCorners(p2);

  const getAxes = (corners: { x: number; y: number }[]) => {
    const axes = [];
    for (let i = 0; i < 4; i++) {
      const pt1 = corners[i];
      const pt2 = corners[(i + 1) % 4];
      const edge = { x: pt2.x - pt1.x, y: pt2.y - pt1.y };
      axes.push({ x: -edge.y, y: edge.x }); // Normal
    }
    return axes;
  };

  const axes = [...getAxes(corners1), ...getAxes(corners2)];

  for (const axis of axes) {
    const project = (corners: { x: number; y: number }[]) => {
      let min = Infinity, max = -Infinity;
      for (const c of corners) {
        const dot = c.x * axis.x + c.y * axis.y;
        if (dot < min) min = dot;
        if (dot > max) max = dot;
      }
      return { min, max };
    };

    const proj1 = project(corners1);
    const proj2 = project(corners2);

    if (proj1.max < proj2.min || proj2.max < proj1.min) return false;
  }
  return true;
};

const FireworkCanvas: React.FC<FireworkCanvasProps> = ({ launchRequest }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const settledRef = useRef<Particle[]>([]);
  const sparksRef = useRef<Particle[]>([]);
  const subtleSparksRef = useRef<SubtleSpark[]>([]);
  const requestRef = useRef<number>();
  
  // Audio Refs
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Sound Synthesizers
  const playLaunchSound = useCallback(() => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 1.2);
    
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.2);
    
    const bufferSize = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.05, ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

    osc.connect(gain);
    gain.connect(ctx.destination);
    noise.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    
    osc.start();
    noise.start();
    osc.stop(ctx.currentTime + 1.2);
    noise.stop(ctx.currentTime + 1.2);
  }, []);

  const playExplosionSound = useCallback(() => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    
    const bufferSize = ctx.sampleRate * 0.5;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.2, ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.3);
    oscGain.gain.setValueAtTime(0.3, ctx.currentTime);
    oscGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

    noise.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    noise.start();
    osc.start();
    noise.stop(ctx.currentTime + 0.5);
    osc.stop(ctx.currentTime + 0.5);
  }, []);

  const playSettlingSound = useCallback((volume = 0.05) => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.05);
    
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  }, []);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.scale(dpr, dpr);

    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }, []);

  useEffect(() => {
    setupCanvas();
    window.addEventListener('resize', setupCanvas);
    return () => window.removeEventListener('resize', setupCanvas);
  }, [setupCanvas]);

  useEffect(() => {
    if (launchRequest) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);

      playLaunchSound();

      particlesRef.current.push({
        id: Math.random().toString(36).substr(2, 9),
        x: width / 2,
        y: height,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -14 - Math.random() * 4,
        text: launchRequest.wish,
        type: 'rocket',
        alpha: 1,
        rotation: 0,
        rotationSpeed: 0,
        isSettled: false,
      });
    }
  }, [launchRequest, playLaunchSound]);

  const update = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.width / (window.devicePixelRatio || 1);
    const height = canvas.height / (window.devicePixelRatio || 1);

    const activeParticles = particlesRef.current;
    const settled = settledRef.current;
    const sparks = sparksRef.current;
    const subtleSparks = subtleSparksRef.current;

    if (settled.length > 0 && Math.random() < 0.2) {
      const randomWord = settled[Math.floor(Math.random() * settled.length)];
      const w = randomWord.width || 20;
      const h = randomWord.height || 10;
      const rx = (Math.random() - 0.5) * w;
      const ry = (Math.random() - 0.5) * h;
      const cos = Math.cos(randomWord.rotation);
      const sin = Math.sin(randomWord.rotation);
      
      const px = randomWord.x + (rx * cos - ry * sin);
      const py = randomWord.y + (rx * sin + ry * cos);

      const hue = Math.floor(Math.random() * 360);
      subtleSparks.push({
        id: Math.random().toString(36).substr(2, 9),
        x: px,
        y: py,
        color: `hsl(${hue}, 100%, 85%)`,
        alpha: 0,
        fadeSpeed: 0.01 + Math.random() * 0.02,
        size: 0.5 + Math.random() * 1.5,
        isFadingOut: false
      });
    }

    for (let i = subtleSparks.length - 1; i >= 0; i--) {
      const ss = subtleSparks[i];
      if (!ss.isFadingOut) {
        ss.alpha += ss.fadeSpeed;
        if (ss.alpha >= 0.8) ss.isFadingOut = true;
      } else {
        ss.alpha -= ss.fadeSpeed;
      }
      if (ss.alpha <= 0 && ss.isFadingOut) {
        subtleSparks.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += GRAVITY * 0.4; 
      s.vx *= 0.98;
      s.vy *= 0.98;
      s.alpha -= 0.008; 
      s.rotation += s.rotationSpeed;
      if (s.alpha <= 0) {
        sparks.splice(i, 1);
      }
    }

    for (let i = activeParticles.length - 1; i >= 0; i--) {
      const p = activeParticles[i];
      if (p.isSettled) continue;

      if (p.type === 'rocket') {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += GRAVITY * 0.5;

        if (p.vy >= -0.5 || p.y < height * 0.2) {
          const words = p.text.split(' ');
          activeParticles.splice(i, 1);

          playExplosionSound();

          for (let j = 0; j < 80; j++) {
            const angle = Math.random() * Math.PI * 2;
            const radialForce = 2 + Math.random() * 12;
            const biasX = (Math.random() - 0.5) * 8; 
            const biasY = (Math.random() - 1) * 8;

            const hue = Math.floor(Math.random() * 360);
            const color = `hsl(${hue}, 90%, 65%)`;
            
            sparks.push({
              id: `confetti-${Date.now()}-${j}`,
              x: p.x,
              y: p.y,
              vx: Math.cos(angle) * radialForce + biasX,
              vy: Math.sin(angle) * radialForce + biasY,
              text: '',
              type: 'spark',
              alpha: 1,
              rotation: Math.random() * Math.PI * 2,
              rotationSpeed: (Math.random() - 0.5) * 0.4,
              isSettled: false,
              color: color,
              width: 3 + Math.random() * 4,
              height: 2 + Math.random() * 5
            });
          }

          words.forEach((word) => {
            const randomFontSize = 8 + Math.floor(Math.random() * 12);
            ctx.font = `${randomFontSize}px "Times New Roman"`;
            const m = ctx.measureText(word);
            const rando = Math.random();
            const targetRot = rando < 0.2 ? 0 : rando < 0.4 ? Math.PI / 2 : Math.random() * Math.PI * 2;
            
            const hue = Math.floor(Math.random() * 360);
            const color = `hsl(${hue}, 85%, 75%)`;

            activeParticles.push({
              id: Math.random().toString(36).substr(2, 9),
              x: p.x,
              y: p.y,
              vx: (Math.random() - 0.5) * 10,
              vy: (Math.random() - 1) * 10,
              text: word,
              type: 'word',
              alpha: 1,
              rotation: targetRot,
              rotationSpeed: (Math.random() - 0.5) * 0.2,
              isSettled: false,
              width: m.width + 4,
              height: randomFontSize + 2,
              color: color,
              fontSize: randomFontSize,
              gravityMult: 0.8 + Math.random() * 0.4,
              frictionMult: 0.985 + Math.random() * 0.015,
              bounceCount: 0
            });
          });
        }
      } else {
        const g = GRAVITY * (p.gravityMult || 1);
        const f = FRICTION * (p.frictionMult || 1);
        
        p.x += p.vx;
        p.y += p.vy;
        p.vy += g;
        p.vx *= f;
        p.vy *= f;
        p.rotation += p.rotationSpeed;

        if (p.x < 15 || p.x > width - 15) {
          p.vx *= -0.6;
          p.x = Math.max(15, Math.min(width - 15, p.x));
        }

        let hasCollided = false;
        const corners = getCorners(p);
        const lowestY = Math.max(...corners.map(c => c.y));
        
        if (lowestY >= height - GROUND_MARGIN) {
          const velocitySq = p.vx * p.vx + p.vy * p.vy;
          if (velocitySq > SETTLE_THRESHOLD && (p.bounceCount || 0) < 3) {
            p.vy = -Math.abs(p.vy) * BOUNCE_RESTITUTION;
            p.vx *= 0.8;
            p.rotationSpeed *= 0.5;
            p.y = height - GROUND_MARGIN - (lowestY - p.y);
            p.bounceCount = (p.bounceCount || 0) + 1;
            playSettlingSound(0.02);
          } else {
            p.y -= (lowestY - (height - GROUND_MARGIN));
            hasCollided = true;
          }
        } else {
          for (const s of settled) {
            const dx = Math.abs(p.x - s.x);
            const dy = Math.abs(p.y - s.y);
            if (dx < 60 && dy < 40) {
              if (checkCollision(p, s)) {
                const velocitySq = p.vx * p.vx + p.vy * p.vy;
                if (velocitySq > SETTLE_THRESHOLD && (p.bounceCount || 0) < 3) {
                  p.vx = (p.x - s.x) * 0.1;
                  p.vy = -Math.abs(p.vy) * BOUNCE_RESTITUTION;
                  p.rotationSpeed += (Math.random() - 0.5) * 0.1;
                  p.bounceCount = (p.bounceCount || 0) + 1;
                  playSettlingSound(0.02);
                } else {
                  hasCollided = true;
                  p.x -= p.vx;
                  p.y -= p.vy;
                }
                break;
              }
            }
          }
        }

        if (hasCollided) {
          p.isSettled = true;
          p.vx = 0;
          p.vy = 0;
          p.rotationSpeed = 0;
          settled.push(p);
          activeParticles.splice(i, 1);
          playSettlingSound(0.05);
        }
      }
    }
  }, [playExplosionSound, playSettlingSound]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    sparksRef.current.forEach((s) => {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rotation);
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.color || 'white';
      if (Math.random() < 0.05) {
          ctx.shadowBlur = 5;
          ctx.shadowColor = s.color || 'white';
      }
      ctx.fillRect(-s.width! / 2, -s.height! / 2, s.width!, s.height!);
      ctx.restore();
    });

    subtleSparksRef.current.forEach((ss) => {
      ctx.save();
      ctx.translate(ss.x, ss.y);
      ctx.globalAlpha = ss.alpha;
      ctx.fillStyle = ss.color;
      ctx.shadowBlur = 4;
      ctx.shadowColor = ss.color;
      ctx.beginPath();
      ctx.arc(0, 0, ss.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    const all = [...settledRef.current, ...particlesRef.current];
    all.forEach((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      
      if (p.type === 'rocket') {
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'white';
      } else {
        ctx.font = `${p.fontSize || DEFAULT_FONT_SIZE}px "Times New Roman"`;
        ctx.fillStyle = p.color || 'white';
        if (p.isSettled) {
          ctx.globalAlpha = 0.85;
        }
        ctx.fillText(p.text, 0, 0);
      }
      ctx.restore();
    });
  }, []);

  const animate = useCallback(() => {
    update();
    draw();
    requestRef.current = requestAnimationFrame(animate);
  }, [update, draw]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [animate]);

  return <canvas ref={canvasRef} className="block" />;
};

export default FireworkCanvas;
