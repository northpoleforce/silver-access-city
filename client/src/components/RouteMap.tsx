import { useState } from 'react';
import { ArrowUpRight, ChevronRight, Expand, Home, MapPin, Route } from 'lucide-react';
import type { EvaluationResult, WalkingRouteAudit } from '../../../shared/src/types';
import { poiLabels } from '../../../shared/src/scoring';
import { icons, Notice, Waiting } from './Common';

const points = {
  fresh_market: { x: 592, y: 172, d: 'M380 244H500Q510 244 510 234V182Q510 172 520 172H592' },
  pharmacy: { x: 285, y: 112, d: 'M380 244H237Q227 244 227 234V122Q227 112 237 112H285' },
  elder_care: { x: 131, y: 244, d: 'M380 244H131' },
  community_clinic: { x: 615, y: 316, d: 'M380 244H500Q510 244 510 254V306Q510 316 520 316H615' },
  park: { x: 335, y: 398, d: 'M380 244H345Q335 244 335 254V398' },
} as const;
export function toAmap(r: EvaluationResult, a: WalkingRouteAudit) {
  const parameters = new URLSearchParams({
    from: `${r.location.lng},${r.location.lat},${r.queryAddress}`,
    to: `${a.targetLocation.lng},${a.targetLocation.lat},${a.targetName}`,
    mode: 'walk',
    coordinate: 'gaode',
    callnative: '1',
    src: 'silver-access-city',
  });
  return 'https://uri.amap.com/navigation?' + parameters;
}
function DemoMap({
  r,
  selected,
  select,
}: {
  r: EvaluationResult;
  selected: number;
  select: (i: number) => void;
}) {
  return (
    <div className="illustrated" role="group" aria-label="社区路线示意图，点选目的地可切换路线">
      <svg className="illustration" viewBox="0 0 760 490" preserveAspectRatio="none" aria-hidden>
        <g transform="rotate(-11 380 245)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {r.walkingAudits.map((a, i) => (
            <path
              key={a.targetId}
              d={points[a.category as keyof typeof points]?.d}
              stroke="#759f8c"
              opacity={i === selected ? 0 : 0.68}
              strokeWidth={4}
              strokeDasharray="3 10"
            />
          ))}
          {[15, 9].map((width) => (
            <path
              key={width}
              d={points[r.walkingAudits[selected]?.category as keyof typeof points]?.d}
              stroke={width === 15 ? '#fff' : '#11725a'}
              strokeWidth={width}
            />
          ))}
        </g>
      </svg>
      <span className="mapnote">街区示意 · 不可导航</span>
      <div className="homepin" role="img" aria-label="出发点">
        <Home size={23} strokeWidth={2.55} />
      </div>
      {r.walkingAudits.map((a, i) => {
        const p = points[a.category as keyof typeof points];
        if (!p) return null;
        const theta = (-11 * Math.PI) / 180,
          dx = p.x - 380,
          dy = p.y - 245;
        const x = 380 + dx * Math.cos(theta) - dy * Math.sin(theta),
          y = 245 + dx * Math.sin(theta) + dy * Math.cos(theta);
        const Icon = icons[a.category];
        return (
          <button
            key={a.targetId}
            className="mappin"
            onClick={() => select(i)}
            aria-label={`显示${poiLabels[a.category]}路线，${a.elderEquivalentMinutes}分钟`}
            aria-pressed={selected === i}
            style={{ left: `${x / 7.6}%`, top: `${y / 4.9}%` }}
          >
            <Icon size={18} />
            <span>{poiLabels[a.category]}</span>
          </button>
        );
      })}
    </div>
  );
}
function LiveMap({ r, index }: { r: EvaluationResult; index: number }) {
  const [state, set] = useState<'loading' | 'ok' | 'error'>('loading');
  const [attempt, again] = useState(0);
  return (
    <div className="livemap">
      {state === 'loading' && <Waiting text="加载高德地图…" />}
      {state === 'error' ? (
        <div className="mapfailed">
          <Notice>底图未能加载。查询超过 15 分钟请重新选地点，也可查看步行分段或打开高德地图。</Notice>
          <button
            className="link"
            onClick={() => {
              set('loading');
              again((v) => v + 1);
            }}
          >
            重试底图
          </button>
        </div>
      ) : (
        <img
          key={attempt}
          className={state}
          onLoad={() => set('ok')}
          onError={() => set('error')}
          src={`./api/map/${r.requestId}/${index}`}
          alt={`高德地图，从${r.queryAddress}到${r.walkingAudits[index].targetName}，起点 A，终点 B`}
        />
      )}
      {state === 'ok' && (
        <small>
          高德地图 · A 起点 / B 目的地{r.walkingAudits[index].hasGeometry ? '' : ' · 未返回路线折线'}
        </small>
      )}
    </div>
  );
}
export function RouteMap({
  r,
  index,
  select,
  open,
  large = false,
}: {
  r: EvaluationResult;
  index: number;
  select: (i: number) => void;
  open: () => void;
  large?: boolean;
}) {
  const a = r.walkingAudits[index];
  const live = r.dataSourceMode === 'live_amap';
  return (
    <div className={'mapframe' + (large ? ' enlarged' : '')}>
      {live ? (
        <LiveMap key={r.requestId + index} r={r} index={index} />
      ) : (
        <DemoMap r={r} selected={index} select={select} />
      )}
      <div className="mapcaption">
        <div>
          <strong>
            <MapPin size={19} />
            {a.targetName}
          </strong>
          <p>
            <Route size={16} />
            {a.walkingDistanceMeters} 米 · 单程约 {a.elderEquivalentMinutes} 分钟
          </p>
        </div>
        {!large ? (
          <button className="secondary" onClick={open}>
            {live ? <Expand size={16} /> : null}路线详情
            <ChevronRight size={16} />
          </button>
        ) : live ? (
          <a className="secondary" href={toAmap(r, a)} target="_blank" rel="noreferrer">
            打开高德
            <ArrowUpRight size={16} />
          </a>
        ) : null}
      </div>
    </div>
  );
}
