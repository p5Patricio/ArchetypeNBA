'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react';

export interface MagicBentoItem {
  id?: string | number;
  label?: string;
  title?: string;
  description?: string;
  icon?: ReactNode;
  content?: ReactNode;
  contentClassName?: string;
  href?: string;
  target?: string;
  rel?: string;
  onClick?: (event: ReactMouseEvent<HTMLElement>) => void;
  colSpan?: number;
  rowSpan?: number;
}

export interface MagicBentoProps {
  items?: MagicBentoItem[];
  columns?: number;
  rowHeight?: number;
  gap?: number;
  radius?: number;
  theme?: 'dark' | 'light';
  glowColor?: string;
  textAutoHide?: boolean;
  enableBorderGlow?: boolean;
  enableSpotlight?: boolean;
  spotlightRadius?: number;
  enableStars?: boolean;
  particleCount?: number;
  enableTilt?: boolean;
  enableMagnetism?: boolean;
  clickEffect?: boolean;
  intro?: boolean;
  disableAnimations?: boolean;
  onItemClick?: (item: MagicBentoItem, index: number) => void;
  className?: string;
  style?: CSSProperties;
}

type Palette = 'dark' | 'light';

const THEMES: Record<Palette, Record<string, string | number>> = {
  dark: {
    '--mb-surface': 'linear-gradient(180deg, #1a1820 0%, #121116 100%)',
    '--mb-edge': 'rgba(255, 255, 255, 0.07)',
    '--mb-highlight': 'rgba(255, 255, 255, 0.06)',
    '--mb-shadow': '0 24px 48px -28px rgba(0, 0, 0, 0.85), 0 8px 18px -12px rgba(0, 0, 0, 0.6)',
    '--mb-ink': '#f4f4f5',
    '--mb-muted': 'rgba(244, 244, 245, 0.68)',
    '--mb-line': 'rgba(244, 244, 245, 0.1)',
    '--mb-focus': 'rgba(244, 244, 245, 0.55)',
    '--mb-glow-alpha': 0.38,
    '--mb-spot-alpha': 0.04
  },
  light: {
    '--mb-surface': 'linear-gradient(180deg, #ffffff 0%, #f7f7f9 100%)',
    '--mb-edge': 'rgba(24, 24, 27, 0.08)',
    '--mb-highlight': 'rgba(255, 255, 255, 1)',
    '--mb-shadow': '0 24px 48px -30px rgba(24, 24, 27, 0.28), 0 8px 18px -14px rgba(24, 24, 27, 0.16)',
    '--mb-ink': '#18181b',
    '--mb-muted': 'rgba(24, 24, 27, 0.66)',
    '--mb-line': 'rgba(24, 24, 27, 0.08)',
    '--mb-focus': 'rgba(24, 24, 27, 0.4)',
    '--mb-glow-alpha': 0.08,
    '--mb-spot-alpha': 0.02
  }
};

const INK: Record<Palette, number[]> = { dark: [244, 244, 245], light: [24, 24, 27] };
const MIN_CELL = 150;
const MIN_PAIR = 200;
const STAGGER = 70;
const TILT = 4;
const MAGNET = 4;

const ROOT_CLASS =
  'magic-bento relative box-border grid w-full [grid-auto-flow:row_dense] text-[color:var(--mb-ink)] [-webkit-tap-highlight-color:transparent]';
const CELL_CLASS = 'magic-bento__cell relative min-h-0 min-w-0 [--mb-delay:0ms]';
const CARD_CLASS =
  'magic-bento__card relative box-border isolate flex h-full w-full select-none flex-col overflow-hidden rounded-[var(--mb-radius)] text-[color:var(--mb-ink)] no-underline outline-none [background:var(--mb-surface)] [box-shadow:var(--mb-shadow)] [transform:perspective(900px)_translate3d(var(--mb-tx,0px),var(--mb-ty,0px),0)_rotateX(var(--mb-rx,0deg))_rotateY(var(--mb-ry,0deg))_scale(var(--mb-press,1))] data-[clickable]:cursor-pointer focus-visible:[box-shadow:var(--mb-shadow),0_0_0_2px_var(--mb-focus)]';
const CONTENT_CLASS = 'relative z-[2] box-border flex min-h-0 flex-1 flex-col gap-3 select-text';
const HEADER_CLASS = 'flex min-w-0 items-center gap-2 text-[12px] leading-4 font-medium text-[color:var(--mb-muted)]';
const ICON_CLASS = 'grid h-4 w-4 flex-none place-items-center text-[color:var(--mb-ink)]';
const LABEL_CLASS = 'overflow-hidden text-ellipsis whitespace-nowrap';
const TITLE_CLASS = 'm-0 text-[15px] leading-5 font-semibold tracking-[-0.01em] text-[color:var(--mb-ink)]';
const DESCRIPTION_CLASS = 'm-0 text-[13px] leading-[1.45] text-[color:var(--mb-muted)]';

const STYLE = `
.magic-bento[data-intro] .magic-bento__cell{opacity:0;transform:translate3d(0,12px,0) scale(.985)}
.magic-bento[data-intro] .magic-bento__cell[data-state='in']{opacity:1;transform:none;transition:opacity 380ms cubic-bezier(.22,1,.36,1) var(--mb-delay),transform 620ms var(--mb-spring) var(--mb-delay)}
.magic-bento[data-autohide] .bento-autohide{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.magic-bento__spot{pointer-events:none;position:absolute;inset:0;z-index:1;border-radius:inherit;background:radial-gradient(var(--mb-spot-size) circle at var(--mb-x,-999px) var(--mb-y,-999px),rgba(var(--mb-glow-rgb),var(--mb-spot-alpha)) 0%,rgba(var(--mb-glow-rgb),0) 72%);opacity:var(--mb-near,0)}
.magic-bento__stars{pointer-events:none;position:absolute;inset:0;z-index:1;display:block;height:100%;width:100%;opacity:var(--mb-near,0)}
.magic-bento__border{pointer-events:none;position:absolute;inset:0;z-index:3;box-sizing:border-box;border-radius:inherit;padding:1px;background:radial-gradient(var(--mb-border-size) circle at var(--mb-x,-999px) var(--mb-y,-999px),rgba(var(--mb-glow-rgb),var(--mb-glow-alpha)) 0%,rgba(var(--mb-glow-rgb),0) 72%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);opacity:var(--mb-near,0)}
.magic-bento__rim{pointer-events:none;position:absolute;inset:0;z-index:2;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--mb-edge),inset 0 1px 0 var(--mb-highlight)}
.magic-bento[data-click-effect] .magic-bento__card:active{filter:brightness(1.06)}
.magic-bento{--mb-spring:cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion: reduce){.magic-bento__cell{opacity:1!important;transform:none!important;transition:none!important}.magic-bento__card{transform:none!important;transition:none!important}}
`;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const parseRgb = (value?: string | null): number[] | null => {
  if (!value) return null;
  const text = String(value).trim();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, (digit) => digit + digit) : hex[1];
    return [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16));
  }
  const numbers = text.match(/[\d.]+/g);
  if (numbers && numbers.length >= 3 && /^(rgba?\(|[\d.\s,]+$)/i.test(text)) {
    return numbers.slice(0, 3).map((channel) => clamp(Math.round(parseFloat(channel)), 0, 255));
  }
  return null;
};

const inkFor = (rgb: number[]) => {
  const [r, g, b] = rgb.map((channel) => channel / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#121016' : '#ffffff';
};

const deterministic = (index: number) => {
  const value = Math.sin((index + 1) * 12.9898) * 43758.5453;
  return value - Math.floor(value);
};

function StarField({ count, color }: { count: number; color: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const paint = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      context.fillStyle = color;
      for (let index = 0; index < count; index++) {
        const x = deterministic(index) * rect.width;
        const y = deterministic(index + count) * rect.height;
        context.globalAlpha = 0.18 + deterministic(index + count * 2) * 0.4;
        context.beginPath();
        context.arc(x, y, 0.6 + deterministic(index + count * 3) * 0.8, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [count, color]);

  return <canvas ref={canvasRef} className="magic-bento__stars" aria-hidden="true" />;
}

const MagicBento = ({
  items = [],
  columns = 4,
  rowHeight = 200,
  gap = 12,
  radius = 20,
  theme = 'dark',
  glowColor,
  textAutoHide = true,
  enableBorderGlow = true,
  enableSpotlight = false,
  spotlightRadius = 160,
  enableStars = false,
  particleCount = 24,
  enableTilt = false,
  enableMagnetism = false,
  clickEffect = false,
  intro = true,
  disableAnimations = false,
  onItemClick,
  className = '',
  style
}: MagicBentoProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(Math.max(1, Math.round(columns)));

  const palette: Palette = theme === 'light' ? 'light' : 'dark';
  const glow = useMemo(() => parseRgb(glowColor) ?? INK[palette], [glowColor, palette]);
  const accent = useMemo(() => parseRgb(glowColor) ?? INK[palette], [glowColor, palette]);
  const starColor = `rgb(${glow.join(', ')})`;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const update = () => {
      const width = root.clientWidth;
      const desired = Math.max(1, Math.round(columns));
      const cellWidth = (width - Math.max(0, gap) * (desired - 1)) / desired;
      const next = cellWidth >= MIN_CELL ? desired : desired >= 2 && (width - gap) / 2 >= MIN_PAIR ? 2 : 1;
      setCols((previous) => (previous === next ? previous : next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  }, [columns, gap]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const playIntro = intro && !disableAnimations && !reduced;
    if (!playIntro) {
      delete root.dataset.intro;
      return;
    }
    root.dataset.intro = '';
    root.querySelectorAll<HTMLElement>('.magic-bento__cell').forEach((cell, index) => {
      cell.style.setProperty('--mb-delay', `${Math.min(index, 16) * STAGGER}ms`);
      cell.dataset.state = 'in';
    });
    const timer = window.setTimeout(() => delete root.dataset.intro, 1800);
    return () => window.clearTimeout(timer);
  }, [intro, disableAnimations, items.length]);

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>, radius: number) => {
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    card.style.setProperty('--mb-x', `${x.toFixed(1)}px`);
    card.style.setProperty('--mb-y', `${y.toFixed(1)}px`);
    card.style.setProperty('--mb-near', '1');
    if (enableTilt) {
      card.style.setProperty('--mb-rx', `${(((y / Math.max(1, rect.height)) - 0.5) * -TILT).toFixed(2)}deg`);
      card.style.setProperty('--mb-ry', `${(((x / Math.max(1, rect.width)) - 0.5) * TILT).toFixed(2)}deg`);
    }
    if (enableMagnetism) {
      card.style.setProperty('--mb-tx', `${(((x / Math.max(1, rect.width)) - 0.5) * MAGNET).toFixed(2)}px`);
      card.style.setProperty('--mb-ty', `${(((y / Math.max(1, rect.height)) - 0.5) * MAGNET).toFixed(2)}px`);
    }
    if (enableSpotlight || enableStars) card.style.setProperty('--mb-spot-size', `${radius}px`);
  };

  const onPointerLeave = (event: ReactPointerEvent<HTMLElement>) => {
    const card = event.currentTarget;
    card.style.setProperty('--mb-near', '0');
    card.style.setProperty('--mb-rx', '0deg');
    card.style.setProperty('--mb-ry', '0deg');
    card.style.setProperty('--mb-tx', '0px');
    card.style.setProperty('--mb-ty', '0px');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.currentTarget.click();
  };

  const span = Math.max(1, cols);
  const corner = Math.max(0, radius);
  const variables = {
    ...THEMES[palette],
    '--mb-glow-rgb': glow.join(', '),
    '--mb-rgb': accent.join(', '),
    '--mb-accent-ink': inkFor(accent),
    '--mb-radius': `${corner}px`,
    '--mb-inner-radius': `${Math.round(clamp(corner * 0.5, 6, 12))}px`,
    '--mb-pad': `${Math.round(clamp(corner * 0.85, 14, 20))}px`,
    '--mb-spot-size': `${Math.max(40, spotlightRadius)}px`,
    '--mb-border-size': `${Math.round(Math.max(40, spotlightRadius) * 0.75)}px`
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`${ROOT_CLASS} ${className}`.trim()}
      data-autohide={textAutoHide ? '' : undefined}
      data-click-effect={clickEffect ? '' : undefined}
      data-intro={intro && !disableAnimations ? '' : undefined}
      style={{
        ...variables,
        gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))`,
        gridAutoRows: `minmax(${Math.max(1, rowHeight)}px, auto)`,
        gap: `${Math.max(0, gap)}px`,
        ...style
      }}
    >
      <style>{STYLE}</style>
      {items.map((item, index) => {
        const entry = item ?? {};
        const clickable = Boolean(entry.href || entry.onClick || onItemClick);
        const handleClick = (event: ReactMouseEvent<HTMLElement>) => {
          entry.onClick?.(event);
          onItemClick?.(entry, index);
        };
        const decoration = (
          <>
            {enableSpotlight && <span className="magic-bento__spot" />}
            {enableStars && <StarField count={particleCount} color={starColor} />}
            <span className="magic-bento__rim" />
            {enableBorderGlow && <span className="magic-bento__border" />}
          </>
        );
        const body = (
          <>
            <div className={`${CONTENT_CLASS} ${entry.content == null ? 'p-[var(--mb-pad)]' : ''} ${entry.contentClassName ?? ''}`.trim()}>
              {entry.content ?? (
                <>
                  {(entry.icon || entry.label) && (
                    <div className={HEADER_CLASS}>
                      {entry.icon && <span className={ICON_CLASS}>{entry.icon}</span>}
                      {entry.label && <span className={LABEL_CLASS}>{entry.label}</span>}
                    </div>
                  )}
                  {(entry.title || entry.description) && (
                    <div className="mt-auto flex flex-col gap-1">
                      {entry.title && <h3 className={TITLE_CLASS}>{entry.title}</h3>}
                      {entry.description && <p className={DESCRIPTION_CLASS}>{entry.description}</p>}
                    </div>
                  )}
                </>
              )}
            </div>
            {decoration}
          </>
        );
        const cardProps = {
          className: CARD_CLASS,
          'data-clickable': clickable ? '' : undefined
        };
        const rowSpan = span === 1 ? 1 : Math.max(1, Math.round(entry.rowSpan ?? 1));

        return (
          <div
            key={entry.id ?? index}
            className={CELL_CLASS}
            style={{
              gridColumn: `span ${Math.min(span, Math.max(1, Math.round(entry.colSpan ?? 1)))}`,
              gridRow: `span ${rowSpan}`
            }}
          >
            {entry.href ? (
              <a
                {...cardProps}
                href={entry.href}
                target={entry.target}
                rel={entry.rel}
                onPointerMove={(event) => onPointerMove(event, spotlightRadius)}
                onPointerLeave={onPointerLeave}
                onClick={clickable ? handleClick : undefined}
                onKeyDown={onKeyDown}
              >
                {body}
              </a>
            ) : (
              <div
                {...cardProps}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-label={clickable ? entry.title ?? entry.label : undefined}
                onPointerMove={(event) => onPointerMove(event, spotlightRadius)}
                onPointerLeave={onPointerLeave}
                onClick={clickable ? handleClick : undefined}
                onKeyDown={onKeyDown}
              >
                {body}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default MagicBento;
