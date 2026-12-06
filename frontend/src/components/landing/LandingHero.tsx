import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { landingContent } from '../../content/landingContent';
import HeroBackground from './HeroBackground';

const ROUTE = 'M50 310C130 310 110 230 190 230S250 150 290 140S340 80 360 60';
const BALL_IN = `M-50 310H50${ROUTE.slice(ROUTE.indexOf('C'))}`;

function RoadmapGraphic({ label }: { label: string }) {
  const nodeClass = 'fill-[#f6f8f7] stroke-brand dark:fill-ink-950';
  return (
    <svg viewBox="0 0 400 360" role="img" aria-label={label} className="h-auto w-full overflow-visible">
      <defs>
        <filter id="hero-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <path d={ROUTE} fill="none" stroke="#ff5a2a" strokeWidth="10" opacity=".22" />
      <path
        d={ROUTE}
        pathLength="1"
        fill="none"
        stroke="#ff5a2a"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="animate-hero-draw [stroke-dasharray:1] [stroke-dashoffset:0] motion-reduce:animate-none"
      />
      <g strokeWidth="2">
        <circle cx="50" cy="310" r="7" className={nodeClass} />
        <circle cx="190" cy="230" r="7" className={nodeClass} />
        <circle cx="290" cy="140" r="7" className={nodeClass} />
        <circle cx="360" cy="60" r="7" className={nodeClass} />
      </g>
      <circle cx="360" cy="60" r="7" fill="#ff5a2a" className="origin-center animate-hero-pulse [transform-box:fill-box] motion-reduce:animate-none" />

      {/* Đường dẫn vào (trái, dưới) và ra (phải, trên) */}
      <g fill="none" stroke="#ffb199" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="6 9" opacity=".45">
        <path d="M-50 310H38" />
        <path d="M372 60H452" />
      </g>

      {/* Viên bi 1: đi từ ngoài vào, chạy theo đường cong tới chặng 04 */}
      <g className="motion-reduce:hidden">
        <circle r="9" fill="#ff5a2a" opacity=".6" filter="url(#hero-glow)" />
        <circle r="5" fill="#ff5a2a" />
        <animateMotion dur="7s" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;0.6;1" path={BALL_IN} />
        <animate attributeName="opacity" dur="7s" repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.05;0.58;0.6;1" />
      </g>

      {/* Viên bi 2: khi bi 1 tới nơi, bi này đi từ chặng 04 ra ngoài */}
      <g className="motion-reduce:hidden">
        <circle r="9" fill="#ff5a2a" opacity=".6" filter="url(#hero-glow)" />
        <circle r="5" fill="#ff5a2a" />
        <animateMotion dur="7s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0;1;1" keyTimes="0;0.6;0.9;1" path="M360 60H460" />
        <animate attributeName="opacity" dur="7s" repeatCount="indefinite" values="0;0;1;1;0;0" keyTimes="0;0.6;0.62;0.86;0.9;1" />
      </g>

      <g className="fill-current font-mono text-[11px] tracking-[0.06em]">
        <text x="50" y="336">01 BẮT ĐẦU</text>
        <text x="190" y="256" textAnchor="middle">02 FRONTEND</text>
        <text x="290" y="166" textAnchor="middle">03 BACKEND</text>
        <text x="372" y="40" textAnchor="end">04 UI/UX</text>
      </g>
    </svg>
  );
}

export default function LandingHero() {
  const { hero } = landingContent;
  return (
    <section
      id="learning-paths"
      className="relative flex min-h-screen items-center overflow-hidden bg-[#f6f8f7] px-[clamp(22px,5vw,64px)] pb-14 pt-[104px] font-display text-base text-[#111a18] max-md:pb-9 max-md:pt-24 dark:bg-ink-950 dark:text-[#eef3f0]"
      aria-labelledby="landing-title"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_55%,rgba(255,90,42,0.2),transparent_45%)] dark:bg-[radial-gradient(circle_at_78%_55%,rgba(255,90,42,0.28),transparent_45%)]" aria-hidden="true" />
      <HeroBackground />

      <div className="relative z-10 mx-auto grid w-full max-w-[1160px] items-center gap-6 md:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 id="landing-title" aria-label="Khóa học về công nghệ" className="m-0 scroll-mt-24 text-[clamp(40px,7.5vw,84px)] font-bold leading-none tracking-[-0.04em]">
            <span data-testid="landing-title-line-1" className="inline">Khóa học về{' '}</span>
            <br className="landing-title-break" />
            <span data-testid="landing-title-line-2" className="inline bg-gradient-to-r from-[#e0431a] to-[#ff7a4d] bg-clip-text text-transparent dark:from-brand dark:to-brand-soft">công nghệ</span>
          </h1>
          <p className="mb-0 ml-0 mr-0 mt-[22px] max-w-[46ch] font-body text-lg leading-relaxed opacity-70">{hero.description}</p>
          <div className="mt-7 flex flex-wrap items-center gap-[22px]">
            <Link
              to={hero.primaryCta.href}
              className="group relative isolate inline-flex items-center gap-2.5 overflow-hidden rounded-[10px] bg-brand px-6 py-[15px] font-bold text-[#17201f] no-underline transition-transform duration-200 before:absolute before:inset-0 before:-z-10 before:-translate-x-[110%] before:skew-x-[-14deg] before:bg-white before:transition-transform before:duration-[350ms] before:content-[''] hover:-translate-y-0.5 hover:before:translate-x-0 hover:before:skew-x-0 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-brand motion-reduce:transition-none"
            >
              {hero.primaryCta.label}
              <ArrowRight aria-hidden="true" size={19} className="transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <Link
              to={hero.secondaryCta.href}
              className="font-semibold text-inherit underline decoration-current/45 underline-offset-[6px] transition-colors hover:decoration-current focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-brand"
            >
              {hero.secondaryCta.label}
            </Link>
          </div>
        </div>
        <RoadmapGraphic label="Lộ trình học qua bốn chặng" />
      </div>
    </section>
  );
}
