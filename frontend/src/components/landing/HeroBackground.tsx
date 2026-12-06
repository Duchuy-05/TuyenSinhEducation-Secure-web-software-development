import { useEffect, useRef } from 'react';

// Màu hạt (R,G,B). Chỉ dùng tông cam để nhìn được trên cả nền sáng và tối.
const COLORS = ['255,90,42', '255,140,90', '240,70,30'];

type Particle = { x: number; y: number; r: number; vx: number; vy: number; c: string; a: number; t: number; s: number };

/** Nền hero: 3 quầng sáng trôi chậm + canvas hạt sáng bay lơ lửng. */
export default function HeroBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let parts: Particle[] = [];
    let raf = 0;
    let running = false;
    let visible = true;

    const make = (): Particle => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.6 + 0.5,
      vx: (Math.random() - 0.5) * 0.18,
      vy: (Math.random() - 0.5) * 0.18 - 0.04,
      c: COLORS[(Math.random() * COLORS.length) | 0],
      a: Math.random() * 0.5 + 0.25,
      t: Math.random() * Math.PI * 2,
      s: Math.random() * 0.02 + 0.006,
    });

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        const alpha = p.a * (0.55 + 0.45 * Math.sin(p.t));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.c},${alpha})`;
        ctx.shadowColor = `rgba(${p.c},0.8)`;
        ctx.shadowBlur = p.r * 5;
        ctx.fill();
      }
    };

    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = box.width;
      h = box.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parts = Array.from({ length: Math.min(90, Math.round((w * h) / 16000)) }, make);
      draw();
    };

    const step = () => {
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.t += p.s;
        if (p.x < -5) p.x = w + 5; else if (p.x > w + 5) p.x = -5;
        if (p.y < -5) p.y = h + 5; else if (p.y > h + 5) p.y = -5;
      }
      draw();
      raf = requestAnimationFrame(step);
    };

    // Chỉ chạy khi hero đang hiện trên màn hình và tab đang mở
    const update = () => {
      const should = visible && !document.hidden && !reduce;
      if (should && !running) { running = true; raf = requestAnimationFrame(step); }
      else if (!should && running) { running = false; cancelAnimationFrame(raf); }
    };

    resize();
    const observer = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    observer?.observe(canvas);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('resize', resize);
    update();

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <span className="absolute -left-[12vw] -top-[14vw] size-[46vw] animate-orb-a rounded-full bg-[#ff5a2a]/10 blur-[90px] will-change-transform motion-reduce:animate-none dark:bg-[#ff5a2a]/[0.16]" />
      <span className="absolute -bottom-[16vw] -right-[10vw] size-[40vw] animate-orb-b rounded-full bg-[#ff8c5a]/15 blur-[90px] will-change-transform motion-reduce:animate-none dark:bg-[#ff8c5a]/[0.18]" />
      <span className="absolute left-[38vw] top-[30%] size-[28vw] animate-orb-c rounded-full bg-[#c83214]/10 blur-[90px] will-change-transform motion-reduce:animate-none dark:bg-[#c83214]/[0.14]" />
      <canvas ref={canvasRef} className="absolute inset-0 block size-full" />
    </div>
  );
}
