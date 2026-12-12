import { motion } from 'motion/react';

interface GarisLogoProps {
  variant?: 'light' | 'dark' | 'white' | 'icon';
  size?: number;
  showWordmark?: boolean;
}

export function GarisLogo({ variant = 'light', size = 32, showWordmark = true }: GarisLogoProps) {
  const showDots = size >= 24;
  const strokeColor = variant === 'icon' || variant === 'white' ? '#FFFFFF' : '#E2480C';
  const dotColor = variant === 'light' ? '#111C24' : '#FFFFFF';
  const textColor = variant === 'light' ? '#111C24' : '#FFFFFF';

  const dots = [
    [10, 17],
    [13.5, 11.5],
    [18.5, 7.5],
    [24, 5.5],
    [30, 5.5],
    [35.5, 7.5],
    [40.5, 11.5],
    [44, 17],
  ];

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 54 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Logo GARIS"
      >
        {showDots &&
          dots.map(([cx, cy], idx) => (
            <motion.circle
              key={idx}
              cx={cx}
              cy={cy}
              r="2.1"
              fill={dotColor}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 400, damping: 22, delay: 0.25 + idx * 0.04 }}
            />
          ))}
        <motion.path
          d="M4 34H13C18.5 34 22.5 14 27 14C31.5 14 35.5 34 41 34H50"
          stroke={strokeColor}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      {showWordmark && variant !== 'icon' && (
        <span
          style={{
            fontWeight: 700,
            fontSize: Math.round(size * 0.68),
            letterSpacing: '-0.03em',
            color: textColor,
            lineHeight: 1,
          }}
        >
          garis
        </span>
      )}
    </span>
  );
}
