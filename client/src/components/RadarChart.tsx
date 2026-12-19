import React from 'react';
import type { DimensionBreakdown } from '../../../shared/src/types';

interface RadarChartProps {
  primary: DimensionBreakdown[];
  secondary?: DimensionBreakdown[];
  primaryLabel?: string;
  secondaryLabel?: string;
  size?: number;
}

export const RadarChart: React.FC<RadarChartProps> = ({
  primary,
  secondary,
  primaryLabel = '当前选址',
  secondaryLabel = '对比选址',
  size = 240,
}) => {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const count = primary.length || 5;

  const angleAt = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / count;

  const toPoint = (score: number, i: number) => {
    const r = (Math.max(0, Math.min(100, score)) / 100) * radius;
    const a = angleAt(i);
    return {
      x: cx + r * Math.cos(a),
      y: cy + r * Math.sin(a),
    };
  };

  const buildPolygonPoints = (dims: DimensionBreakdown[]) =>
    dims
      .map((d, i) => {
        const pt = toPoint(d.score, i);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const rings = [25, 50, 75, 100];

  return (
    <div className="flex flex-col items-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible select-none"
        role="img"
        aria-label="五维适老化雷达图"
      >
        {/* Concentric grid polygons */}
        {rings.map((ring) => {
          const pts = Array.from({ length: count }, (_, i) => {
            const pt = toPoint(ring, i);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill={ring === 100 ? '#F6F8F7' : 'none'}
              stroke="#D8E2DE"
              strokeWidth={ring === 100 ? 1.2 : 0.8}
              strokeDasharray={ring === 50 ? '3 2' : undefined}
            />
          );
        })}

        {/* Axis lines and labels */}
        {primary.map((dim, i) => {
          const end = toPoint(100, i);
          const lbl = toPoint(122, i);
          const anchor =
            Math.abs(lbl.x - cx) < 12 ? 'middle' : lbl.x > cx ? 'start' : 'end';
          return (
            <g key={dim.key}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="#CFDAD6"
                strokeWidth={0.9}
              />
              <text
                x={lbl.x}
                y={lbl.y + 3}
                textAnchor={anchor}
                className="fill-[#334A45] text-[11px] font-medium"
              >
                {dim.label}
              </text>
            </g>
          );
        })}

        {/* Secondary overlay polygon (Compare Mode) */}
        {secondary && secondary.length === count && (
          <g>
            <polygon
              points={buildPolygonPoints(secondary)}
              fill="rgba(184, 101, 16, 0.14)"
              stroke="#B86510"
              strokeWidth={2}
              strokeDasharray="5 3"
            />
            {secondary.map((d, i) => {
              const pt = toPoint(d.score, i);
              return (
                <circle
                  key={`sec-${d.key}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.2}
                  fill="#B86510"
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
              );
            })}
          </g>
        )}

        {/* Primary polygon */}
        <polygon
          points={buildPolygonPoints(primary)}
          fill="rgba(15, 118, 110, 0.18)"
          stroke="#0F766E"
          strokeWidth={2.2}
        />
        {primary.map((d, i) => {
          const pt = toPoint(d.score, i);
          return (
            <circle
              key={`pri-${d.key}`}
              cx={pt.x}
              cy={pt.y}
              r={3.8}
              fill="#0F766E"
              stroke="#FFFFFF"
              strokeWidth={1.5}
            />
          );
        })}
      </svg>

      {secondary && (
        <div className="mt-1 flex items-center gap-4 text-xs text-[#435A55]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
            {primaryLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#B86510]" />
            {secondaryLabel}
          </span>
        </div>
      )}
    </div>
  );
};
