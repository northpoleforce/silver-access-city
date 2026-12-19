import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Hospital,
  Layers,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Trees,
} from 'lucide-react';
import type {
  EvaluationResult,
  GeoPoint,
  PoiCategory,
  WalkingRouteAudit,
} from '../../../shared/src/types';

interface SpatialMapProps {
  evaluation: EvaluationResult;
  selectedRouteId: string | null;
  onSelectRoute: (routeId: string | null) => void;
  amapJsKey?: string;
  amapJsSecurityCode?: string;
}

const CATEGORY_STYLE: Record<
  PoiCategory,
  { label: string; color: string; short: string }
> = {
  hospital_er: { label: '急诊医院', color: '#C4332B', short: '急' },
  community_clinic: { label: '社区医疗', color: '#1D6FA5', short: '医' },
  pharmacy: { label: '药店', color: '#0F766E', short: '药' },
  fresh_market: { label: '菜场/生鲜', color: '#B86510', short: '菜' },
  park: { label: '公园绿地', color: '#2F855A', short: '园' },
  elder_care: { label: '养老助餐', color: '#7C4D8C', short: '老' },
  transit: { label: '公交地铁', color: '#475569', short: '交' },
  noise_source: { label: '噪音/高架', color: '#991B1B', short: '噪' },
};

declare global {
  interface Window {
    _AMapSecurityConfig?: { securityJsCode: string };
    AMap?: {
      Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
        destroy: () => void;
        add: (overlays: unknown[]) => void;
        setFitView: () => void;
      };
      Polygon: new (opts: Record<string, unknown>) => unknown;
      Polyline: new (opts: Record<string, unknown>) => unknown;
      Marker: new (opts: Record<string, unknown>) => unknown;
    };
  }
}

export const SpatialMap: React.FC<SpatialMapProps> = ({
  evaluation,
  selectedRouteId,
  onSelectRoute,
  amapJsKey,
  amapJsSecurityCode,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [showIsochrones, setShowIsochrones] = useState(true);
  const [showEmergency, setShowEmergency] = useState(true);
  const [showBarriers, setShowBarriers] = useState(true);
  const [useAmapLiveTiles, setUseAmapLiveTiles] = useState(false);
  const [amapLoadError, setAmapLoadError] = useState<string | null>(null);
  const amapContainerRef = useRef<HTMLDivElement | null>(null);

  const hasJsKey = Boolean(amapJsKey && amapJsKey.trim().length >= 16);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [evaluation.requestId]);

  // Optional Amap JS API 2.0 Live Vector Map mounting when user provides AMAP_JS_KEY
  useEffect(() => {
    if (!useAmapLiveTiles || !hasJsKey || !amapContainerRef.current) return;
    let mapInstance: { destroy: () => void; add: (o: unknown[]) => void; setFitView: () => void } | null = null;
    let cancelled = false;

    const mountMap = () => {
      if (cancelled || !window.AMap || !amapContainerRef.current) return;
      const AMap = window.AMap;
      mapInstance = new AMap.Map(amapContainerRef.current, {
        zoom: 15,
        center: [evaluation.location.lng, evaluation.location.lat],
        mapStyle: 'amap://styles/whitesmoke',
      });

      const overlays: unknown[] = [];

      if (showIsochrones) {
        for (const ring of [...evaluation.isochrones].reverse()) {
          overlays.push(
            new AMap.Polygon({
              path: ring.polygon.map((p) => [p.lng, p.lat]),
              fillColor: ring.minutes === 5 ? '#0F766E' : ring.minutes === 10 ? '#14B8A6' : '#99F6E4',
              fillOpacity: ring.minutes === 5 ? 0.16 : ring.minutes === 10 ? 0.1 : 0.08,
              strokeColor: '#0F766E',
              strokeWeight: ring.minutes === 15 ? 1.5 : 1,
              strokeStyle: ring.minutes === 15 ? 'dashed' : 'solid',
            }),
          );
        }
      }

      for (const walk of evaluation.walkingAudits) {
        const hasWarn = walk.overpassCount > 0 || walk.underpassCount > 0;
        overlays.push(
          new AMap.Polyline({
            path: walk.polyline.map((p) => [p.lng, p.lat]),
            strokeColor: hasWarn ? '#C4332B' : '#0F766E',
            strokeWeight: selectedRouteId === walk.targetId ? 6 : 3.5,
            strokeOpacity: 0.9,
          }),
        );
      }

      if (showEmergency) {
        for (const er of evaluation.emergencyRoutes.slice(0, 2)) {
          overlays.push(
            new AMap.Polyline({
              path: er.polyline.map((p) => [p.lng, p.lat]),
              strokeColor: '#C4332B',
              strokeWeight: 2.5,
              strokeStyle: 'dashed',
              strokeOpacity: 0.7,
            }),
          );
        }
      }

      overlays.push(
        new AMap.Marker({
          position: [evaluation.location.lng, evaluation.location.lat],
          title: evaluation.queryAddress,
        }),
      );

      mapInstance.add(overlays);
      mapInstance.setFitView();
    };

    if (window.AMap) {
      mountMap();
    } else {
      if (amapJsSecurityCode) {
        window._AMapSecurityConfig = { securityJsCode: amapJsSecurityCode };
      }
      const script = document.createElement('script');
      script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(amapJsKey!)}`;
      script.async = true;
      script.onload = () => {
        setAmapLoadError(null);
        mountMap();
      };
      script.onerror = () => {
        setAmapLoadError('高德 JS API 加载失败，已自动切换至内置空间图谱画布');
        setUseAmapLiveTiles(false);
      };
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (mapInstance) mapInstance.destroy();
    };
  }, [
    useAmapLiveTiles,
    hasJsKey,
    amapJsKey,
    amapJsSecurityCode,
    evaluation,
    showIsochrones,
    showEmergency,
    selectedRouteId,
  ]);

  // Precision local tangent-plane projection (meters relative to origin) for the Civic Cartography SVG
  const projection = useMemo(() => {
    const origin = evaluation.location;
    const mPerDegLat = 111320;
    const mPerDegLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);

    const allPoints: GeoPoint[] = [origin];
    evaluation.isochrones.forEach((r) => allPoints.push(...r.polygon));
    evaluation.walkingAudits.forEach((w) => {
      allPoints.push(w.targetLocation);
      allPoints.push(...w.polyline);
    });
    evaluation.pois.forEach((p) => allPoints.push(p.location));

    // Keep map tightly centered around the 15-minute walking neighborhood (clamp distant ER hospitals to edge rays)
    let maxSpan = 850;
    for (const pt of allPoints) {
      const dx = Math.abs((pt.lng - origin.lng) * mPerDegLng);
      const dy = Math.abs((pt.lat - origin.lat) * mPerDegLat);
      maxSpan = Math.max(maxSpan, dx, dy);
    }
    const viewMeters = Math.min(1800, Math.max(950, maxSpan * 1.18));

    const W = 760;
    const H = 620;
    const cx = W / 2;
    const cy = H / 2;
    const scale = (Math.min(W, H) * 0.45) / viewMeters; // px per meter

    const project = (pt: GeoPoint) => {
      const dxMeters = (pt.lng - origin.lng) * mPerDegLng;
      const dyMeters = (pt.lat - origin.lat) * mPerDegLat;
      return {
        x: cx + dxMeters * scale,
        y: cy - dyMeters * scale,
      };
    };

    return { W, H, cx, cy, scale, viewMeters, project };
  }, [evaluation]);

  const selectedRoute: WalkingRouteAudit | undefined = useMemo(
    () => evaluation.walkingAudits.find((w) => w.targetId === selectedRouteId),
    [evaluation.walkingAudits, selectedRouteId],
  );

  const scaleBarMeters = useMemo(() => {
    const targetPx = 90;
    const rawMeters = targetPx / (projection.scale * zoom);
    if (rawMeters > 600) return 500;
    if (rawMeters > 300) return 300;
    if (rawMeters > 150) return 200;
    return 100;
  }, [projection.scale, zoom]);

  const scaleBarWidthPx = Math.round(scaleBarMeters * projection.scale * zoom);

  const handleMouseDown = (e: React.MouseEvent) => {
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handleMouseUp = () => setDragging(false);

  return (
    <div className="relative flex h-full min-h-[540px] flex-col overflow-hidden rounded-xl border border-[#D8E2DE] bg-[#EFF4F2]">
      {/* Map Top Overlay Controls */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#D8E2DE] bg-white/95 px-3.5 py-2 backdrop-blur-xs">
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#132623]">
            <Compass className="h-3.5 w-3.5 text-[#0F766E]" />
            {evaluation.city} · {evaluation.district}
          </span>
          <span className="rounded bg-[#EDF2F0] px-1.5 py-0.5 font-mono text-[11px] text-[#435A55] tabular-nums">
            {evaluation.location.lng.toFixed(4)}, {evaluation.location.lat.toFixed(4)}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
              evaluation.dataSourceMode === 'live_amap'
                ? 'bg-[#E6F4F1] text-[#0F766E]'
                : 'bg-[#FDF3E7] text-[#B86510]'
            }`}
          >
            {evaluation.dataSourceMode === 'live_amap' ? '高德实时空间数据' : '8城实景沙盒基准'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setShowIsochrones((v) => !v)}
            className={`rounded-md border px-2 py-1 transition-colors ${
              showIsochrones
                ? 'border-[#0F766E] bg-[#E6F4F1] font-medium text-[#0F766E]'
                : 'border-[#D8E2DE] bg-white text-[#435A55]'
            }`}
          >
            15分等时圈
          </button>
          <button
            type="button"
            onClick={() => setShowBarriers((v) => !v)}
            className={`rounded-md border px-2 py-1 transition-colors ${
              showBarriers
                ? 'border-[#B86510] bg-[#FDF3E7] font-medium text-[#B86510]'
                : 'border-[#D8E2DE] bg-white text-[#435A55]'
            }`}
          >
            天桥/障碍
          </button>
          <button
            type="button"
            onClick={() => setShowEmergency((v) => !v)}
            className={`rounded-md border px-2 py-1 transition-colors ${
              showEmergency
                ? 'border-[#C4332B] bg-[#FCECEB] font-medium text-[#C4332B]'
                : 'border-[#D8E2DE] bg-white text-[#435A55]'
            }`}
          >
            急救走廊
          </button>
          {hasJsKey && (
            <button
              type="button"
              onClick={() => setUseAmapLiveTiles((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
                useAmapLiveTiles
                  ? 'border-[#132623] bg-[#132623] text-white'
                  : 'border-[#D8E2DE] bg-white text-[#132623]'
              }`}
            >
              <Layers className="h-3 w-3" />
              {useAmapLiveTiles ? '切回图谱视图' : '高德矢量底图'}
            </button>
          )}
        </div>
      </div>

      {amapLoadError && (
        <div className="bg-[#FDF3E7] px-3 py-1.5 text-xs text-[#B86510]">{amapLoadError}</div>
      )}

      {/* Map Body */}
      {useAmapLiveTiles && hasJsKey ? (
        <div ref={amapContainerRef} className="h-full min-h-[480px] w-full flex-1" />
      ) : (
        <div
          className={`relative flex-1 overflow-hidden ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <svg
            viewBox={`0 0 ${projection.W} ${projection.H}`}
            className="h-full w-full select-none"
            role="img"
            aria-label="适老化15分钟生活圈空间图谱"
          >
            <defs>
              <pattern id="civicGrid" width="38" height="38" patternUnits="userSpaceOnUse">
                <path
                  d="M 38 0 L 0 0 0 38"
                  fill="none"
                  stroke="#DCE6E2"
                  strokeWidth="0.8"
                />
              </pattern>
              <pattern id="civicSubGrid" width="190" height="190" patternUnits="userSpaceOnUse">
                <path
                  d="M 190 0 L 0 0 0 190"
                  fill="none"
                  stroke="#C7D6D0"
                  strokeWidth="1.2"
                />
              </pattern>
            </defs>

            <rect width={projection.W} height={projection.H} fill="#F2F6F4" />
            <rect width={projection.W} height={projection.H} fill="url(#civicGrid)" />
            <rect width={projection.W} height={projection.H} fill="url(#civicSubGrid)" />

            <g
              transform={`translate(${projection.cx + pan.x}, ${projection.cy + pan.y}) scale(${zoom}) translate(${-projection.cx}, ${-projection.cy})`}
            >
              {/* Distance Reference Rings (500m / 1000m straight line baseline for contrast) */}
              {[500, 1000].map((m) => (
                <g key={m}>
                  <circle
                    cx={projection.cx}
                    cy={projection.cy}
                    r={m * projection.scale}
                    fill="none"
                    stroke="#B6C7C1"
                    strokeWidth={0.9}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={projection.cx + m * projection.scale - 4}
                    y={projection.cy - 4}
                    textAnchor="end"
                    className="fill-[#6C807B] text-[10px] tabular-nums"
                  >
                    直线 {m}m
                  </text>
                </g>
              ))}

              {/* Asymmetric 5 / 10 / 15-min Senior Isochrone Polygons */}
              {showIsochrones &&
                [...evaluation.isochrones].reverse().map((ring) => {
                  const pts = ring.polygon
                    .map((p) => {
                      const xy = projection.project(p);
                      return `${xy.x.toFixed(1)},${xy.y.toFixed(1)}`;
                    })
                    .join(' ');
                  const labelPt = projection.project(ring.polygon[2] || evaluation.location);
                  return (
                    <g key={ring.minutes}>
                      <polygon
                        points={pts}
                        fill={
                          ring.minutes === 5
                            ? 'rgba(15, 118, 110, 0.14)'
                            : ring.minutes === 10
                              ? 'rgba(15, 118, 110, 0.08)'
                              : 'rgba(15, 118, 110, 0.045)'
                        }
                        stroke="#0F766E"
                        strokeOpacity={ring.minutes === 15 ? 0.65 : 0.4}
                        strokeWidth={ring.minutes === 15 ? 1.6 : 1}
                        strokeDasharray={ring.minutes === 15 ? '6 3' : undefined}
                      />
                      <text
                        x={labelPt.x}
                        y={labelPt.y}
                        className="fill-[#0F766E] text-[10px] font-semibold"
                      >
                        适老{ring.minutes}分圈
                      </text>
                    </g>
                  );
                })}

              {/* Emergency Hospital Corridors */}
              {showEmergency &&
                evaluation.emergencyRoutes.slice(0, 2).map((er) => {
                  const rawTarget = projection.project(er.location);
                  // Clamp vector cleanly within canvas perimeter while preserving exact bearing
                  const dx = rawTarget.x - projection.cx;
                  const dy = rawTarget.y - projection.cy;
                  const len = Math.hypot(dx, dy) || 1;
                  const maxLen = Math.min(projection.W, projection.H) * 0.44;
                  const clamped =
                    len > maxLen
                      ? {
                          x: projection.cx + (dx / len) * maxLen,
                          y: projection.cy + (dy / len) * maxLen,
                        }
                      : rawTarget;

                  return (
                    <g key={er.hospitalId}>
                      <line
                        x1={projection.cx}
                        y1={projection.cy}
                        x2={clamped.x}
                        y2={clamped.y}
                        stroke="#C4332B"
                        strokeWidth={2}
                        strokeOpacity={0.6}
                        strokeDasharray="6 4"
                      />
                      <g transform={`translate(${clamped.x}, ${clamped.y})`}>
                        <rect
                          x={-58}
                          y={-22}
                          width={116}
                          height={22}
                          rx={4}
                          fill={er.golden15MinPassPeak ? '#FFFFFF' : '#FCECEB'}
                          stroke="#C4332B"
                          strokeWidth={1.2}
                        />
                        <text
                          x={0}
                          y={-8}
                          textAnchor="middle"
                          className="fill-[#991B1B] text-[10px] font-semibold tabular-nums"
                        >
                          急诊 {er.peakMinutes}分 · {er.name.slice(0, 5)}
                        </text>
                      </g>
                    </g>
                  );
                })}

              {/* Real Walking Route Polylines */}
              {evaluation.walkingAudits.map((walk) => {
                const isSelected = selectedRouteId === walk.targetId;
                const hasBarrier = walk.overpassCount > 0 || walk.underpassCount > 0;
                const strokeColor = hasBarrier
                  ? '#C4332B'
                  : walk.straightLineMisjudged
                    ? '#B86510'
                    : '#0F766E';
                const pathD = walk.polyline
                  .map((p, idx) => {
                    const xy = projection.project(p);
                    return `${idx === 0 ? 'M' : 'L'} ${xy.x.toFixed(1)} ${xy.y.toFixed(1)}`;
                  })
                  .join(' ');
                const midPt = projection.project(
                  walk.polyline[Math.floor(walk.polyline.length / 2)] || walk.targetLocation,
                );

                return (
                  <g
                    key={walk.targetId}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectRoute(isSelected ? null : walk.targetId);
                    }}
                    className="cursor-pointer"
                  >
                    {/* Invisible wider hit area */}
                    <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 4.8 : 2.8}
                      strokeOpacity={selectedRouteId && !isSelected ? 0.32 : 0.92}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {showBarriers && hasBarrier && (
                      <g transform={`translate(${midPt.x}, ${midPt.y})`}>
                        <circle
                          r={10}
                          fill="#FCECEB"
                          stroke="#C4332B"
                          strokeWidth={1.6}
                        />
                        <text
                          y={3.5}
                          textAnchor="middle"
                          className="fill-[#C4332B] text-[9px] font-bold"
                        >
                          {walk.overpassCount > 0 ? '桥' : '道'}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* POI Pins */}
              {evaluation.pois.map((poi) => {
                const xy = projection.project(poi.location);
                const style = CATEGORY_STYLE[poi.category];
                const matchingWalk = evaluation.walkingAudits.find((w) => w.targetId === poi.id);
                const isSelected = selectedRouteId === poi.id;
                return (
                  <g
                    key={poi.id}
                    transform={`translate(${xy.x}, ${xy.y})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (matchingWalk) {
                        onSelectRoute(isSelected ? null : matchingWalk.targetId);
                      }
                    }}
                    className={matchingWalk ? 'cursor-pointer' : undefined}
                  >
                    <circle
                      r={isSelected ? 11.5 : 8.5}
                      fill={style.color}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <text
                      y={3.2}
                      textAnchor="middle"
                      className="fill-white text-[9px] font-bold"
                    >
                      {style.short}
                    </text>
                    <text
                      y={20}
                      textAnchor="middle"
                      className="fill-[#132623] text-[10px] font-medium"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#F2F6F4',
                        strokeWidth: 3,
                      }}
                    >
                      {poi.name.slice(0, 9)}
                    </text>
                  </g>
                );
              })}

              {/* Center Origin Anchor */}
              <g transform={`translate(${projection.cx}, ${projection.cy})`}>
                <circle r={18} fill="rgba(15, 118, 110, 0.16)" />
                <circle r={9} fill="#132623" stroke="#FFFFFF" strokeWidth={2.5} />
                <circle r={3} fill="#FFFFFF" />
                <rect
                  x={-72}
                  y={-36}
                  width={144}
                  height={21}
                  rx={4}
                  fill="#132623"
                />
                <text
                  y={-22}
                  textAnchor="middle"
                  className="fill-white text-[10.5px] font-semibold"
                >
                  {evaluation.queryAddress.slice(0, 12)}
                </text>
              </g>
            </g>
          </svg>

          {/* Zoom Controls */}
          <div className="absolute right-3 top-3 flex flex-col gap-1 rounded-lg border border-[#D8E2DE] bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.25).toFixed(2))))}
              className="rounded p-1.5 text-[#132623] hover:bg-[#EDF2F0]"
              aria-label="放大地图"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.25).toFixed(2))))}
              className="rounded p-1.5 text-[#132623] hover:bg-[#EDF2F0]"
              aria-label="缩小地图"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="rounded p-1.5 text-[#132623] hover:bg-[#EDF2F0]"
              aria-label="重置视图"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* North Arrow + Dynamic Scale Bar */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-end gap-3">
            <div className="rounded-md border border-[#D8E2DE] bg-white/95 px-2.5 py-1.5 text-[11px] text-[#435A55]">
              <div className="mb-1 flex items-center justify-between gap-2 tabular-nums">
                <span>0</span>
                <span className="font-medium text-[#132623]">{scaleBarMeters} m</span>
              </div>
              <div
                className="h-1.5 border-x border-b border-[#132623]"
                style={{ width: `${Math.max(48, Math.min(140, scaleBarWidthPx))}px` }}
              />
            </div>
            <div className="hidden items-center gap-3 rounded-md border border-[#D8E2DE] bg-white/95 px-2.5 py-1.5 text-[11px] text-[#435A55] sm:flex">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
                无障碍实走
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#C4332B]" />
                含天桥/地道
              </span>
              <span className="flex items-center gap-1">
                <ShoppingBasket className="h-3 w-3 text-[#B86510]" />
                菜场
              </span>
              <span className="flex items-center gap-1">
                <Trees className="h-3 w-3 text-[#2F855A]" />
                公园
              </span>
              <span className="flex items-center gap-1">
                <Hospital className="h-3 w-3 text-[#C4332B]" />
                急诊
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Selected Walking Route Inspector Strip */}
      {selectedRoute && (
        <div className="border-t border-[#D8E2DE] bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#0F766E]" />
              <span className="font-semibold text-[#132623]">{selectedRoute.targetName}</span>
              <span className="rounded bg-[#EDF2F0] px-2 py-0.5 text-xs text-[#435A55] tabular-nums">
                直线 {selectedRoute.straightDistanceMeters}m → 实走 {selectedRoute.walkingDistanceMeters}m ({selectedRoute.detourRatio}x)
              </span>
              <span
                className={`rounded px-2 py-0.5 text-xs font-semibold tabular-nums ${
                  selectedRoute.isWithin15MinElderReal
                    ? 'bg-[#E6F4F1] text-[#0F766E]'
                    : 'bg-[#FCECEB] text-[#C4332B]'
                }`}
              >
                适老等效 {selectedRoute.elderEquivalentMinutes} 分钟
              </span>
              {selectedRoute.straightLineMisjudged && (
                <span className="inline-flex items-center gap-1 rounded bg-[#FDF3E7] px-2 py-0.5 text-xs font-semibold text-[#B86510]">
                  <AlertTriangle className="h-3 w-3" />
                  直线误判陷阱
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onSelectRoute(null)}
              className="text-xs text-[#6C807B] hover:text-[#132623]"
            >
              收起路径详情
            </button>
          </div>
          {selectedRoute.barriers.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedRoute.barriers.map((b, i) => (
                <span
                  key={`${b.type}-${i}`}
                  className={`rounded border px-2 py-0.5 text-xs ${
                    b.severity === 'critical' || b.severity === 'high'
                      ? 'border-[#F2C3C0] bg-[#FCECEB] text-[#991B1B]'
                      : 'border-[#F2D6B3] bg-[#FDF3E7] text-[#9A530A]'
                  }`}
                >
                  {b.label} (+{b.penaltyMinutes}分)：{b.instruction}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
