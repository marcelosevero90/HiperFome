'use client';

export function HiperFomeLogo({
  variant = 'compact',
  className = '',
}: {
  variant?: 'compact' | 'full';
  className?: string;
}) {
  if (variant === 'full') {
    return (
      <div className={`inline-flex flex-col items-center select-none ${className}`}>
        <svg
          width="110"
          height="78"
          viewBox="0 0 160 112"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M14 34h40M4 48h48M16 62h38M22 76h30"
            stroke="#D93829"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <circle
            cx="98"
            cy="55"
            r="42"
            fill="#EAB32B"
            stroke="#1A1A1A"
            strokeWidth="8.5"
          />
          <circle
            cx="98"
            cy="55"
            r="32"
            fill="none"
            stroke="#1A1A1A"
            strokeWidth="2.5"
            opacity="0.28"
          />
          <g transform="translate(98, 55)">
            <path
              d="M-15 -22 L13 20"
              stroke="#D93829"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d="M-20 -26 L-13 -16 M-13 -29 L-7 -18 M-7 -26 L-2 -16"
              stroke="#D93829"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M15 -22 L-13 20"
              stroke="#1A1A1A"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d="M15 -22 C22 -13 20 -2 10 5 L5 -1 Z"
              fill="#1A1A1A"
            />
          </g>
        </svg>
        <div className="flex flex-col items-center -mt-1 -rotate-2">
          <span className="text-2xl font-black tracking-tight text-[#1A1A1A] leading-none">
            HIPER FOME
          </span>
          <span className="mt-1 px-2.5 py-0.5 bg-[#D93829] text-white text-[10px] font-extrabold tracking-[0.08em] uppercase rounded">
            Pra hora que a fome te ataca
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width="44"
        height="34"
        viewBox="0 0 160 112"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M14 34h40M4 48h48M16 62h38M22 76h30"
          stroke="#D93829"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <circle
          cx="98"
          cy="55"
          r="42"
          fill="#EAB32B"
          stroke="#1A1A1A"
          strokeWidth="9.5"
        />
        <g transform="translate(98, 55)">
          <path
            d="M-15 -22 L13 20"
            stroke="#D93829"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M-20 -26 L-13 -16 M-13 -29 L-7 -18 M-7 -26 L-2 -16"
            stroke="#D93829"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M15 -22 L-13 20"
            stroke="#1A1A1A"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path d="M15 -22 C22 -13 20 -2 10 5 L5 -1 Z" fill="#1A1A1A" />
        </g>
      </svg>
      <div className="leading-none">
        <span className="block text-base sm:text-lg font-black tracking-tight text-[#1A1A1A]">
          HIPER FOME
        </span>
        <span className="block text-[9px] font-extrabold uppercase tracking-wider bg-[#D93829] text-white px-1.5 py-0.5 rounded mt-0.5">
          Pra hora que a fome te ataca
        </span>
      </div>
    </div>
  );
}
