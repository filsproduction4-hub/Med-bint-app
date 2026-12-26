import { Heart } from 'lucide-react';

export interface HeartBurst {
  id: number;
  x: number;
  y: number;
  rotation: number;
}

interface HeartBurstLayerProps {
  bursts: HeartBurst[];
}

export function HeartBurstLayer({ bursts }: HeartBurstLayerProps) {
  if (bursts.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {bursts.map((burst) => (
        <div
          key={burst.id}
          className="animate-heart-burst absolute"
          style={
            {
              left: `${burst.x}px`,
              top: `${burst.y}px`,
              '--burst-rot': `${burst.rotation}deg`,
            } as React.CSSProperties
          }
        >
          <Heart
            className="h-24 w-24 fill-[#FF3D47] text-[#FF3D47] drop-shadow-[0_10px_28px_rgba(255,61,71,0.55)]"
            strokeWidth={1.5}
          />
        </div>
      ))}
    </div>
  );
}
