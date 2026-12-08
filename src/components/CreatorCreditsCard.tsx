import { Instagram, Send } from 'lucide-react';
import QRCode from 'qrcode';
import { useMemo } from 'react';

interface CreatorCreditsCardProps {
  /** Compact variant for sidebar Profile & Settings footer. */
  compact?: boolean;
  /** Current active theme mode for crisp Light / Dark / Neon harmony. */
  theme?: 'light' | 'dark' | 'neon';
}

const INSTAGRAM_HANDLE = '@_CYBER_KING___';
const INSTAGRAM_URL = 'https://www.instagram.com/_cyber_king___/';

/**
 * Generates a scannable ISO/IEC 18004 QR matrix (error correction H) pointing to
 * @_CYBER_KING___ on Instagram, styled like the official amber-gold white nametag card.
 */
function InstagramQrSvg() {
  const qr = useMemo(() => {
    const model = QRCode.create(INSTAGRAM_URL, { errorCorrectionLevel: 'H' });
    const size = model.modules.size;
    const data = model.modules.data;
    const margin = 2;
    const center = (size - 1) / 2;
    const clearRadius = size * 0.145; // ~5% area cleared; EC-H tolerates up to 30%
    const rects: Array<{ x: number; y: number; key: string }> = [];

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!data[r * size + c]) continue;
        // Skip small center square to frame the Instagram camera emblem cleanly
        if (Math.abs(r - center) < clearRadius && Math.abs(c - center) < clearRadius) {
          continue;
        }
        rects.push({ x: c + margin, y: r + margin, key: `${r}-${c}` });
      }
    }
    return { viewSize: size + margin * 2, rects };
  }, []);

  return (
    <div className="relative w-full h-full bg-white flex items-center justify-center p-1.5">
      <svg
        viewBox={`0 0 ${qr.viewSize} ${qr.viewSize}`}
        role="img"
        aria-label={`Scannable Instagram QR code for ${INSTAGRAM_HANDLE}`}
        className="w-full h-full block"
        shapeRendering="geometricPrecision"
      >
        <defs>
          <linearGradient id="ig-amber-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="52%" stopColor="#c2410c" />
            <stop offset="100%" stopColor="#9a3412" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={qr.viewSize} height={qr.viewSize} fill="#ffffff" />
        <g fill="url(#ig-amber-grad)">
          {qr.rects.map((cell) => (
            <rect
              key={cell.key}
              x={cell.x}
              y={cell.y}
              width="0.94"
              height="0.94"
              rx="0.24"
            />
          ))}
        </g>
      </svg>

      {/* Center Instagram badge inside safe EC-H window */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
      >
        <div className="w-[24%] h-[24%] rounded-[7px] bg-white flex items-center justify-center shadow-xs">
          <Instagram className="w-[78%] h-[78%] text-[#c2410c]" strokeWidth={2.3} />
        </div>
      </div>
    </div>
  );
}

/**
 * Shared Creator Credits & social QR showcase displaying the creator credit,
 * a genuinely scannable Instagram QR code for @_CYBER_KING___, and a dedicated
 * placeholder slot reserved for future Telegram integration.
 */
export function CreatorCreditsCard({
  compact = false,
  theme = 'neon',
}: CreatorCreditsCardProps) {
  const isNeon = theme === 'neon';

  return (
    <section
      aria-label="Creator credits"
      className={
        isNeon
          ? `neu-card rounded-2xl ${compact ? 'p-3.5' : 'p-4 sm:p-5'}`
          : `rounded-2xl border border-hairline bg-surface/90 shadow-xs ${
              compact ? 'p-3.5' : 'p-4 sm:p-5'
            }`
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p
          className={`${
            compact ? 'text-[11px]' : 'text-xs'
          } font-medium tracking-wide text-ink-secondary`}
        >
          Created &amp; Built by{' '}
          <span
            className={`font-mono font-semibold ${
              isNeon ? 'rgb-text' : 'text-brand-deep'
            }`}
          >
            {INSTAGRAM_HANDLE}
          </span>
        </p>
        {!compact && (
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-ink-muted">
            Official
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {/* Scannable Instagram QR Code Card */}
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${INSTAGRAM_HANDLE} on Instagram`}
          className={`group rounded-xl p-2.5 flex flex-col items-center text-center transition-all ${
            isNeon
              ? 'neu-inset border border-[#00ffcc]/25 hover:border-[#ff2a85]/55'
              : 'bg-surface-muted border border-hairline hover:border-brand/50'
          }`}
        >
          <div
            className={`relative w-full ${
              compact ? 'max-w-[106px]' : 'max-w-[132px]'
            } aspect-square rounded-xl overflow-hidden bg-white transition-transform duration-200 group-hover:scale-[1.02] ${
              isNeon
                ? 'ring-1 ring-[#00ffcc]/55 shadow-[-4px_0_16px_rgba(0,255,204,0.22),4px_0_18px_rgba(255,42,133,0.18)]'
                : 'ring-1 ring-hairline-strong'
            }`}
          >
            <InstagramQrSvg />
          </div>
          <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-ink">
            <Instagram
              className={`w-3.5 h-3.5 shrink-0 ${
                isNeon ? 'text-[#ff2a85]' : 'text-brand-deep'
              }`}
              aria-hidden="true"
            />
            <span>Instagram</span>
          </div>
          <span
            className={`mt-0.5 font-mono ${
              compact ? 'text-[9.5px]' : 'text-[10.5px]'
            } tracking-tight truncate max-w-full ${
              isNeon ? 'text-[#00ffcc]' : 'text-ink-muted'
            }`}
          >
            {INSTAGRAM_HANDLE}
          </span>
        </a>

        {/* Reserved Telegram Integration Placeholder (static slot, not a broken link) */}
        <div
          aria-label="Telegram integration coming soon"
          className={`rounded-xl p-2.5 flex flex-col items-center text-center ${
            isNeon
              ? 'neu-inset border border-dashed border-[#8b5cf6]/40'
              : 'bg-surface-muted/70 border border-dashed border-hairline-strong'
          }`}
        >
          <div
            className={`w-full ${
              compact ? 'max-w-[106px]' : 'max-w-[132px]'
            } aspect-square rounded-xl flex flex-col items-center justify-center gap-2 px-2 ${
              isNeon
                ? 'bg-[#0b0d14]/85 border border-dashed border-[#00ffcc]/25'
                : 'bg-canvas/70 border border-dashed border-hairline-strong'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isNeon
                  ? 'neu-tile text-[#00ffcc]/80'
                  : 'bg-surface border border-hairline text-ink-muted'
              }`}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted leading-tight">
              QR slot
              <br />
              reserved
            </span>
          </div>
          <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>Telegram</span>
          </div>
          <span
            className={`mt-0.5 font-mono ${
              compact ? 'text-[9.5px]' : 'text-[10.5px]'
            } text-ink-muted truncate max-w-full`}
          >
            Coming soon
          </span>
        </div>
      </div>
    </section>
  );
}
