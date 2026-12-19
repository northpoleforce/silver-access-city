import { useState } from 'react';
import {
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  CircleCheck,
  CloudSun,
  Footprints,
  HeartPulse,
  Info,
  MapPinned,
  Share2,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { poiLabels, walkCategories } from '../../../shared/src/scoring';
import { routeSummary, sourceText } from '../../../shared/src/analysis';
import { timeLabel } from '../../../shared/src/reports';
import {
  observationKey,
  observationText,
  restSummary,
  blocked,
  withRest,
} from '../../../shared/src/fieldNotes';
import { RestEstimate } from './FieldLog';
import type { EvaluationResult, VisitRecord } from '../../../shared/src/types';
import {
  CopyButton,
  DestinationIcon,
  liftWarning,
  Notice,
  placeName,
  routeState,
  Source,
} from './Common';
import { RouteMap, toAmap } from './RouteMap';

type Props = {
  record: VisitRecord;
  r: EvaluationResult;
  index: number;
  select: (i: number) => void;
  open: () => void;
};
export function LifeCircle({
  r,
  index,
  select,
  open,
  change,
  record,
  share,
}: { change: () => void; share: () => void } & Props) {
  const stopped = blocked(r, record);
  const { total, within } = routeSummary(r);
  const missing = walkCategories.filter((k) => !r.walkingAudits.some((a) => a.category === k));
  function choose(i: number) {
    select(i);
    if (matchMedia('(max-width: 850px)').matches) open();
  }
  return (
    <section className="life" aria-labelledby="placename">
      <div className="placehead">
        <div>
          <div className="line placeinfo">
            <h2 id="placename">
              <MapPinned aria-hidden size={24} />
              {r.city.replace(/市$/, '')} · {placeName(r)}
            </h2>
            <Source r={r} />
          </div>
          {r.dataSourceMode === 'live_amap' && (
            <p className="fine">
              {r.formattedAddress} · {timeLabel(r.evaluatedAt)}
            </p>
          )}
        </div>
        <div className="line actions">
          <button className="link" onClick={change}>
            换地点
          </button>
          <button className="link sharetop" onClick={share}>
            <Share2 size={18} />
            分享报告
          </button>
        </div>
      </div>
      {stopped.length > 0 && (
        <Notice>
          {r.dataSourceMode === 'demo' ? '示例练习' : '现场记录'}显示，去{stopped.join('、')}
          的路线未走通。下方仅为模型估算，请优先改道或寻求协助。
        </Notice>
      )}
      <div className="mapandlist">
        <RouteMap r={r} index={index} select={select} open={open} />
        <div className="destinations">
          <div className="rowheading">
            <h3>常去的地方</h3>
            <div className="count" aria-live="polite">
              {stopped.length > 0 ? '模型估算 ' : ''}
              <b>{within}</b> / {total} 处在 15 分钟内
            </div>
          </div>
          <div className="routes">
            {r.walkingAudits.map((a, i) => {
              const ok = a.isWithin15MinElderReal,
                check = liftWarning(a),
                stoppedHere = record.walks?.[observationKey(a)]?.minutes === null;
              return (
                <div
                  key={a.targetId}
                  className={
                    'route ' +
                    (index === i ? 'chosen ' : '') +
                    (!ok || check || stoppedHere ? 'caution' : '')
                  }
                >
                  <button className="routepick" aria-pressed={index === i} onClick={() => choose(i)}>
                    <DestinationIcon category={a.category} />
                    <span className="routename">
                      <b>{poiLabels[a.category]}</b>
                      <small>{a.targetName}</small>
                    </span>
                    <span className="routevalue">
                      <span>
                        <strong>{a.elderEquivalentMinutes}</strong> 分钟
                      </span>
                      <small>
                        {check || stoppedHere ? (
                          <TriangleAlert size={14} />
                        ) : ok ? (
                          <CircleCheck size={14} />
                        ) : null}
                        {stoppedHere
                          ? '记录未走通'
                          : check
                            ? '核实电梯'
                            : ok
                              ? `${a.walkingDistanceMeters} 米`
                              : '超 15 分钟'}
                      </small>
                    </span>
                  </button>
                  <button
                    className="routedetail"
                    aria-label={`查看${poiLabels[a.category]}路线详情`}
                    onClick={() => {
                      select(i);
                      open();
                    }}
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
              );
            })}
          </div>
          <p className="fine routehint">
            <Info size={16} />
            {r.persona.wheelchairBlockedByOverpass
              ? '有高差提示的路线先核实电梯，再判断能否通行。'
              : '按单程估算，未计购物、休息和排队时间。'}
          </p>
          <p className="fine resthint">{restSummary(r)}</p>
          {missing.length > 0 && (
            <p className="fine">
              未取得{missing.map((k) => poiLabels[k]).join('、')}的路线，不代表附近没有相关设施。
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
export function RouteDetails({
  r,
  index,
  select,
  open,
  visit,
  record,
  log,
  restTrial,
}: { visit: () => void; log: () => void; restTrial?: { target: string; minutes: number } } & Props) {
  const a = r.walkingAudits[index],
    live = r.dataSourceMode === 'live_amap';
  const observed = record.walks?.[observationKey(a)];
  const [showSteps, show] = useState(false);
  const [rests, setRests] = useState<Record<number, number>>({});
  const minutes = rests[index] ?? (restTrial?.target === a.targetId ? restTrial.minutes : 3);
  const trial = withRest(r, a, minutes);
  const reminder = [
    `${sourceText(r)}。${timeLabel(r.evaluatedAt)}（北京时间）`,
    `从${r.queryAddress}到${a.targetName}，按${r.persona.name}每秒 ${r.persona.walkingSpeedMps} 米估算。`,
    observed && `${live ? '个人记录' : '示例练习'} · ${observationText(observed)}`,
    `路线约 ${a.walkingDistanceMeters} 米，不含休息约 ${a.elderEquivalentMinutes} 分钟。`,
    minutes > 0 && `途中歇 ${minutes} 分钟，单程约 ${trial.total} 分钟。`,
    liftWarning(a) ? '出发前先核实坡道和电梯。' : '地图信息可能遗漏台阶或坡道，请先核实入口与路况。',
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <div className="modalbody details">
      <div className="line spread">
        <Source r={r} />
        <span>
          {r.persona.name} · {r.persona.walkingSpeedMps} 米/秒
        </span>
      </div>
      <RouteMap
        r={r}
        index={index}
        select={(i) => {
          select(i);
          show(false);
        }}
        open={open}
        large
      />
      {live && (
        <div className="compactgroup">
          {r.walkingAudits.map((route, i) => (
            <button
              key={route.targetId}
              aria-pressed={index === i}
              onClick={() => {
                select(i);
                show(false);
              }}
            >
              {poiLabels[route.category]}
            </button>
          ))}
        </div>
      )}
      <h3>
        {observed?.minutes === null ? '曾未走通 · 模型估算' : routeState(a, r)} · 单程约{' '}
        {a.elderEquivalentMinutes} 分钟
      </h3>
      <p>
        直线 {a.straightDistanceMeters} 米，沿路线约 {a.walkingDistanceMeters} 米。按当前步速走{' '}
        {a.elderActualMinutes} 分钟，
        {a.barrierPenaltyMinutes
          ? '另加约 ' + a.barrierPenaltyMinutes + ' 分钟的障碍负担。'
          : '路径说明没有触发额外加时。'}
      </p>
      {observed && (
        <Notice>
          {r.dataSourceMode === 'demo' ? '示例练习' : '个人记录'} · {observationText(observed)}
        </Notice>
      )}
      <RestEstimate
        key={a.targetId}
        r={r}
        a={a}
        minutes={minutes}
        change={(value) => setRests({ ...rests, [index]: value })}
      />
      {a.barriers.length > 0 ? (
        <ul className="barriers">
          {a.barriers.map((b, i) => (
            <li key={i}>
              <b>
                {b.label}
                {b.penaltyMinutes ? ` · 加 ${b.penaltyMinutes} 分钟` : ''}
              </b>
              <p>{b.instruction}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {liftWarning(a) ? (
        <Notice>出发前核实有无可用的电梯或坡道。不能确认时，请先找平层路线或请人陪同。</Notice>
      ) : (
        <p className="subtle">路线说明可能遗漏台阶、施工或坡道。请实地确认后再出发。</p>
      )}
      {a.steps.length > 0 && (
        <>
          <button className="link" aria-expanded={showSteps} onClick={() => show(!showSteps)}>
            <Footprints size={18} />
            {showSteps ? '收起路线分段' : `查看 ${a.steps.length} 段${live ? '高德路线' : '示例路线'}`}
          </button>
          {showSteps && (
            <ol className="steplist">
              {a.steps.map((s, i) => (
                <li key={i}>
                  {s.instruction || s.road}{' '}
                  {s.distanceMeters > 0 && <small>（约 {s.distanceMeters} 米）</small>}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      <div className="line">
        <button className="primary" onClick={visit}>
          <CalendarCheck size={18} />
          现场核查
        </button>
        <button className="secondary" onClick={log}>
          <Footprints size={18} />
          记实走用时
        </button>
        <CopyButton key={reminder} label="复制路线提醒" text={reminder} />
      </div>
    </div>
  );
}

export function CareInfo({
  r,
  share,
  adjust,
  evidence,
  visit,
}: {
  r: EvaluationResult;
  share: () => void;
  adjust: () => void;
  evidence: () => void;
  visit: () => void;
}) {
  const w = r.weatherCare,
    hospital = r.emergencyRoutes[0],
    demo = r.dataSourceMode === 'demo';
  return (
    <>
      <section className="care" aria-label="照护参考">
        <div className="weather">
          <h3>
            <CloudSun />
            {demo ? '天气示例' : '出门提醒'}
          </h3>
          {w ? (
            <>
              <p className="weatherline">
                {w.city} · {w.liveWeather} {w.liveTemp}℃
              </p>
              <p className="fine">
                {w.reportTime.slice(0, 16)}{' '}
                {demo ? '· 不用于实际出行' : w.stale ? '· 信息过期，请重新查询' : '发布'}
              </p>
              <p>
                {w.alerts[0].title}。
                {w.overallRisk === 'critical'
                  ? '建议推迟非必要外出，优先请家人代办。'
                  : w.alerts[0].action}
              </p>
              <details>
                <summary>查看预报与提醒</summary>
                {w.forecasts.map((f) => (
                  <p key={f.date}>
                    <b>
                      {f.date.slice(5)} · {f.dayWeather} {f.nightTemp}~{f.dayTemp}℃
                    </b>
                    <br />
                    {f.careTip}
                  </p>
                ))}
                {w.alerts.map((a) => (
                  <p key={a.code}>
                    {a.detail} {a.action}
                  </p>
                ))}
              </details>
              <CopyButton text={w.familyShareCard} label={demo ? '复制示例提醒' : '复制天气提醒'} />
            </>
          ) : (
            <p>本次未取得完整天气，请出门前查看当地预报。</p>
          )}
        </div>
        <div className="hospital">
          <h3>
            <HeartPulse />
            就医出行{demo ? '示例' : ''}
          </h3>
          {hospital ? (
            <>
              <p className="weatherline">普通驾车约 {hospital.drivingMinutes} 分钟</p>
              <p>{hospital.name}</p>
              {r.emergencyRoutes.length > 1 && (
                <details>
                  <summary>查看其他医院</summary>
                  {r.emergencyRoutes.slice(1).map((h) => (
                    <p key={h.hospitalId}>
                      {h.name} · {h.drivingMinutes} 分钟
                    </p>
                  ))}
                </details>
              )}
            </>
          ) : (
            <p>未取得医院车程。</p>
          )}
          <p className="fine">急诊入口与开放情况需向医院确认。车程不能预测救护车到达时间。</p>
          <p className="emergency">
            在中国大陆遇急症请立即拨打{' '}
            <a href="tel:120">
              120 <ArrowUpRight size={16} />
            </a>
          </p>
        </div>
        <div className="scoring">
          <h3>
            <SlidersHorizontal />
            宜居参考{r.coverage !== 'insufficient' && <span>{r.overallScore} 分</span>}
          </h3>
          <p className="fine">
            {r.coverage === 'insufficient'
              ? '关键数据不足，暂不评分。'
              : r.coverage === 'partial'
                ? '资料不全，仅按已取得数据估算。'
                : '按你的偏好加权，不能代替实地查看。'}
          </p>
          {r.dimensions.map((d) => (
            <div className="barline" key={d.key}>
              <span>{d.label}</span>
              <progress max={100} value={d.available ? d.score : 0} aria-label={d.label} />
              <b>{d.available ? d.score : '缺项'}</b>
            </div>
          ))}
          <button className="link" onClick={adjust}>
            调整偏好与步速 <ChevronRight size={16} />
          </button>
        </div>
      </section>
      <div className="bottomactions">
        <button className="link" onClick={evidence}>
          <Info size={18} />
          来源与评分依据
        </button>
        <div className="line">
          <button className="secondary" onClick={visit}>
            <CalendarCheck size={18} />
            现场核查
          </button>
          <button className="primary" onClick={share}>
            <Share2 size={17} />
            分享报告
          </button>
        </div>
      </div>
    </>
  );
}
export { toAmap };
