import { motion } from 'motion/react';
import { SPRING_SNAPPY } from './MotionPrimitives';

interface StepperPost {
  id: string;
  name: string;
  seq: number;
}

export function RouteStepper({
  posts,
  limitPostId,
  darkText = false,
  compact = false,
}: {
  posts: StepperPost[];
  limitPostId: string | null;
  darkText?: boolean;
  /** Smaller labels so five posts fit a phone-width card (hiker app). */
  compact?: boolean;
}) {
  const limitSeq = posts.find((p) => p.id === limitPostId)?.seq ?? 0;
  const fg = darkText ? '#111C24' : '#FFFFFF';
  const muted = darkText ? 'rgba(17,28,36,0.38)' : 'rgba(255,255,255,0.45)';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 3 : 6, marginTop: 18, overflowX: 'auto', paddingBottom: 4 }}>
      {posts.map((p, idx) => {
        const isLimit = p.id === limitPostId;
        const isIncluded = p.seq <= limitSeq;
        return (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: compact ? 3 : 6, flex: idx < posts.length - 1 ? 1 : 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, position: 'relative' }}>
              <div style={{ position: 'relative', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {isLimit && (
                  <motion.div
                    layoutId="active-pos-ring"
                    transition={SPRING_SNAPPY}
                    style={{
                      position: 'absolute',
                      inset: -3,
                      borderRadius: 9999,
                      border: `2px solid ${fg}`,
                      opacity: 0.45,
                    }}
                  />
                )}
                <motion.div
                  animate={{ scale: isLimit ? 1.15 : 1 }}
                  transition={SPRING_SNAPPY}
                  style={{
                    width: isLimit ? 14 : 10,
                    height: isLimit ? 14 : 10,
                    borderRadius: 9999,
                    background: isIncluded ? fg : 'transparent',
                    border: `2px solid ${isIncluded ? fg : muted}`,
                  }}
                />
              </div>
              <span style={{ fontSize: compact ? 9.5 : 11.5, color: isIncluded ? fg : muted, fontWeight: isLimit ? 700 : 500, whiteSpace: 'nowrap' }}>
                {p.name}
              </span>
            </div>
            {idx < posts.length - 1 && (
              <div style={{ flex: 1, minWidth: compact ? 6 : 16, height: 2, marginBottom: 20, background: muted, position: 'relative', overflow: 'hidden' }}>
                <motion.div
                  initial={false}
                  animate={{ scaleX: p.seq < limitSeq ? 1 : 0 }}
                  transition={SPRING_SNAPPY}
                  style={{ position: 'absolute', inset: 0, background: fg, transformOrigin: 'left' }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
