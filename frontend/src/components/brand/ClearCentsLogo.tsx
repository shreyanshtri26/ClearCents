import { useId } from 'react'

export interface ClearCentsLogoProps {
  size?: number
  showWordmark?: boolean
  className?: string
  wordmarkClassName?: string
}

export function ClearCentsLogo({
  size = 40,
  showWordmark = true,
  className,
  wordmarkClassName,
}: ClearCentsLogoProps) {
  const idPrefix = useId().replace(/:/g, '')
  const emeraldId = `${idPrefix}-emerald`
  const goldId = `${idPrefix}-gold`
  const goldRimId = `${idPrefix}-gold-rim`
  const sheenId = `${idPrefix}-sheen`

  return (
    <span
      className={['inline-flex items-center gap-3 select-none', className]
        .filter(Boolean)
        .join(' ')}
    >
      <svg
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_8px_18px_rgba(16,185,129,0.35)]"
        fill="none"
        height={size}
        viewBox="0 0 64 64"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={goldRimId}
            x1="8"
            x2="56"
            y1="8"
            y2="56"
          >
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>

          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={emeraldId}
            x1="12"
            x2="52"
            y1="10"
            y2="54"
          >
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="55%" stopColor="#059669" />
            <stop offset="100%" stopColor="#064E3B" />
          </linearGradient>

          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={goldId}
            x1="20"
            x2="44"
            y1="18"
            y2="46"
          >
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="55%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>

          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={sheenId}
            x1="10"
            x2="46"
            y1="8"
            y2="44"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer brushed-gold coin bevel */}
        <circle cx="32" cy="32" fill={`url(#${goldRimId})`} r="30" />

        {/* Metallic-emerald coin core */}
        <circle cx="32" cy="32" fill={`url(#${emeraldId})`} r="26.5" />

        {/* Concentric engraved inner rings */}
        <circle
          cx="32"
          cy="32"
          r="23"
          stroke={`url(#${goldId})`}
          strokeOpacity="0.7"
          strokeWidth="1.25"
        />
        <circle
          cx="32"
          cy="32"
          r="19.5"
          stroke="#A7F3D0"
          strokeDasharray="3 2.5"
          strokeOpacity="0.35"
          strokeWidth="0.9"
        />

        {/* Engraved brushed-gold "C" monogram */}
        <path
          d="M40.5 23.2C38.4 20.9 35.4 19.6 32.1 19.6C25.3 19.6 20 25 20 32C20 39 25.3 44.4 32.1 44.4C35.6 44.4 38.6 43 40.7 40.6"
          stroke={`url(#${goldId})`}
          strokeLinecap="round"
          strokeWidth="4.6"
        />
        <path
          d="M32 16.5V20.5M32 43.5V47.5"
          stroke={`url(#${goldId})`}
          strokeLinecap="round"
          strokeWidth="2.2"
        />

        {/* Diagonal glass sheen */}
        <path
          d="M11 22C15 12.5 24.5 6.5 35 6.5C41 6.5 46.2 8.7 50.2 12.3L14.2 48.3C10.5 44.1 8.2 38.5 8.2 32.2C8.2 28.6 9.2 25.1 11 22Z"
          fill={`url(#${sheenId})`}
        />
      </svg>

      {showWordmark && (
        <span
          className={[
            'font-sans text-[1.22rem] font-extrabold tracking-[-0.03em] text-slate-50',
            wordmarkClassName,
          ]
            .filter(Boolean)
            .join(' ')}
        >
          Clear<span className="text-emerald-400">Cents</span>
        </span>
      )}
    </span>
  )
}
