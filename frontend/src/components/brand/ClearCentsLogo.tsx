import { useId } from 'react'

export interface ClearCentsLogoProps {
  size?: number
  showWordmark?: boolean
  className?: string
  wordmarkClassName?: string
}

export function ClearCentsLogo({
  size = 36,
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
      className={['inline-flex items-center gap-2.5 select-none', className]
        .filter(Boolean)
        .join(' ')}
    >
      <svg
        aria-hidden="true"
        className="shrink-0"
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
            x1="10"
            x2="54"
            y1="8"
            y2="56"
          >
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="45%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>

          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={emeraldId}
            x1="14"
            x2="50"
            y1="10"
            y2="54"
          >
            <stop offset="0%" stopColor="#059669" />
            <stop offset="55%" stopColor="#064E3B" />
            <stop offset="100%" stopColor="#022C22" />
          </linearGradient>

          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={goldId}
            x1="22"
            x2="42"
            y1="18"
            y2="46"
          >
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>

          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={sheenId}
            x1="8"
            x2="46"
            y1="6"
            y2="44"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Precision brushed-gold outer rim */}
        <circle cx="32" cy="32" fill={`url(#${goldRimId})`} r="29" />

        {/* Deep obsidian-emerald coin face */}
        <circle cx="32" cy="32" fill={`url(#${emeraldId})`} r="26.8" />

        {/* Concentric hairline inner rings */}
        <circle
          cx="32"
          cy="32"
          r="23.5"
          stroke={`url(#${goldId})`}
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />
        <circle
          cx="32"
          cy="32"
          r="20.2"
          stroke="#A7F3D0"
          strokeOpacity="0.18"
          strokeWidth="0.75"
        />

        {/* Engraved architectural "C" monogram */}
        <path
          d="M39.8 23.8C37.8 21.6 35.1 20.4 32 20.4C25.7 20.4 20.8 25.4 20.8 32C20.8 38.6 25.7 43.6 32 43.6C35.2 43.6 38 42.3 40 40"
          stroke={`url(#${goldId})`}
          strokeLinecap="round"
          strokeWidth="3.6"
        />
        <path
          d="M32 16.8V20.2M32 43.8V47.2"
          stroke={`url(#${goldId})`}
          strokeLinecap="round"
          strokeWidth="1.75"
        />

        {/* Subtle diagonal glass sheen */}
        <path
          d="M12.2 21.8C16 12.8 24.8 7.2 34.8 7.2C40.5 7.2 45.4 9.2 49.2 12.6L14.8 47C11.3 43 9.2 37.8 9.2 31.8C9.2 28.3 10.3 24.9 12.2 21.8Z"
          fill={`url(#${sheenId})`}
        />
      </svg>

      {showWordmark && (
        <span
          className={[
            'font-sans text-[1.15rem] font-semibold tracking-[-0.025em] text-slate-50',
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
