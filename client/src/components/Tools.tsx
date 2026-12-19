import { useState } from 'react';
import study from '../../../docs/live-check.json';
import {
  ArrowRight,
  Calculator,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  ClipboardList,
  Cloud,
  Download,
  Grid3X3,
  NotebookTabs,
  Info,
  Minus,
  Plus,
} from 'lucide-react';
import { estimateTrip, type RouteInputs } from '../../../shared/src/barrierParser';
import { gridFor, sourceText } from '../../../shared/src/analysis';
import { poiLabels, SENIOR_PERSONAS } from '../../../shared/src/scoring';
import { generateGridWorksheet, timeLabel } from '../../../shared/src/reports';
import type { EvaluationResult, PoiCategory, SeniorPersonaId } from '../../../shared/src/types';
import { api, download } from '../api';
import { CopyButton, Notice, placeName, Source } from './Common';

export type Tool = 'calc' | 'grid' | 'benchmark' | 'evidence' | 'saved';
export const toolTitles = {
  calc: '手算路线',
  grid: '社区走访',
  benchmark: '方法对照',
  evidence: '来源与评分依据',
  saved: '本机核查记录',
};
export function ToolMenu({ go }: { go: (t: Tool) => void }) {
  return (
    <div className="modalbody menulist">
      {[
        { k: 'calc', Icon: Calculator, note: '知道距离，就能自己算时间' },
        { k: 'grid', Icon: Grid3X3, note: '找出适合优先实地查看的片区' },
        { k: 'benchmark', Icon: ChartNoAxesColumn, note: '十城高德检索与固定样例复算' },
        { k: 'evidence', Icon: ClipboardList, note: '查看假设、数据缺口与高德请求' },
        { k: 'saved', Icon: NotebookTabs, note: '继续核查，或删除你选择保存的记录' },
      ].map(({ k, Icon, note }) => (
        <button key={k} onClick={() => go(k as Tool)}>
          <Icon />
          <span>
            {toolTitles[k as Tool]}
            <small>{note}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
export function CalculatorView({ r }: { r: EvaluationResult }) {
  const [id, choose] = useState(r.persona.id);
  const [speed, setSpeed] = useState(r.persona.walkingSpeedMps);
  const [meters, set] = useState('450');
  const [extras, change] = useState({ bridges: 0, tunnels: 0, stairs: 0, crossings: 0, rest: 0 });
  const persona = { ...SENIOR_PERSONAS[id], walkingSpeedMps: speed };
  const input: RouteInputs = { meters: Number(meters), ...extras };
  const valid = Number.isInteger(input.meters) && input.meters > 0 && input.meters <= 20000;
  const trip = valid ? estimateTrip(input, persona) : null;
  const conditions = `${persona.name}，每秒 ${speed} 米。路线 ${input.meters} 米，天桥 ${extras.bridges} 座、地道 ${extras.tunnels} 条、另有台阶 ${extras.stairs} 段、过街 ${extras.crossings} 次，休息 ${extras.rest} 分钟。`;
  const result = trip
    ? `单程约 ${trip.total} 分钟。${trip.verify ? '需先核实电梯或平层通路。' : trip.within ? '预计在 15 分钟内。' : '预计超过 15 分钟。'}`
    : '';
  const rows = [
    ['bridges', '人行天桥', persona.overpassPenaltyMinutes],
    ['tunnels', '地下通道', persona.underpassPenaltyMinutes],
    ['stairs', '单独的台阶', persona.stairsPenaltyMinutes],
    ['crossings', '平面过街', 0.8],
    ['rest', '休息时间', 1],
  ] as const;
  return (
    <div className="modalbody calc">
      <p className="fine">用地图显示的步行距离，或自己量过的距离。在本机计算，不上传地址。</p>
      <div className="twocol">
        <label>
          单程距离（米）
          <input
            type="number"
            data-initial
            inputMode="numeric"
            min={1}
            max={20000}
            value={meters}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          出行方式
          <select
            value={id}
            onChange={(e) => {
              const mode = e.target.value as SeniorPersonaId;
              choose(mode);
              setSpeed(SENIOR_PERSONAS[mode].walkingSpeedMps);
            }}
          >
            {Object.values(SENIOR_PERSONAS).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        步速 · {speed} 米/秒
        <input
          type="range"
          min={0.2}
          max={2}
          step={0.05}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
        />
      </label>
      <div className="subtle" aria-live="polite">
        {trip ? (
          <>
            <strong>{result}</strong>
            <p>
              行进 {trip.walk} 分钟 + 障碍 {trip.extra} 分钟 + 休息 {extras.rest} 分钟
            </p>
          </>
        ) : (
          '请输入 1 到 20000 之间的整数米数。'
        )}
      </div>
      {rows.map(([key, label, cost]) => {
        const max = key === 'rest' ? 90 : 20;
        return (
          <div className="counter" key={key}>
            <div>
              <b>{label}</b>
              <small>{key === 'rest' ? '单位为分钟' : `每处加 ${cost} 分钟`}</small>
            </div>
            <button
              className="iconbtn"
              aria-label={'减少' + label}
              disabled={extras[key] <= 0}
              onClick={() => change({ ...extras, [key]: extras[key] - 1 })}
            >
              <Minus size={17} />
            </button>
            <output>{extras[key]}</output>
            <button
              className="iconbtn"
              aria-label={'增加' + label}
              disabled={extras[key] >= max}
              onClick={() => change({ ...extras, [key]: extras[key] + 1 })}
            >
              <Plus size={17} />
            </button>
          </div>
        );
      })}
      <p className="fine">天桥自带的台阶只计一次。加时是体验假设，实际通行以现场为准。</p>
      {trip && (
        <CopyButton
          label="复制手算结果"
          text={'【自行估算】' + conditions + result + ' 加时为估算，请核实现场。'}
        />
      )}
    </div>
  );
}

export function Evidence({ r }: { r: EvaluationResult }) {
  return (
    <div className="modalbody evidence">
      <div className="line">
        <Source r={r} />
        <b>{placeName(r)}</b>
      </div>
      <p>
        本次数据时间为 {timeLabel(r.evaluatedAt)}（北京时间）。{sourceText(r)}。
      </p>
      <ul>
        {r.limitations.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      {r.missing.length > 0 && (
        <Notice>
          本次未取得{r.missing.map((k) => poiLabels[k as PoiCategory] || '天气').join('、')}
          相关数据。查不到不等于没有。
        </Notice>
      )}
      <h3>
        <Calculator />
        单程时间怎么算
      </h3>
      <p>
        路线米数 ÷ {r.persona.walkingSpeedMps} 米/秒 ÷ 60，另加天桥 {r.persona.overpassPenaltyMinutes}
        、地道 {r.persona.underpassPenaltyMinutes}、台阶 {r.persona.stairsPenaltyMinutes}{' '}
        分钟。普通过街加 0.8 分钟，主干道过街加 2.2 分钟。绕路已计入路线长度。
      </p>
      <h3>
        <Info />
        分数怎么算
      </h3>
      <p>
        单项最高 100
        分，按有效权重加权后取整。未取得医院车程、步行路线少于两条或可用维度过少时，暂停综合评分。属于产品假设，不能替代无障碍认证。
      </p>
      {r.dimensions.map((d) => (
        <div key={d.key}>
          <b>
            {d.label} ·{' '}
            {d.available ? `${d.score} × ${d.weight}% = ${d.weightedContribution} 分` : '缺项'}
          </b>
          <p>{d.summary}</p>
        </div>
      ))}
      <h3>
        <Cloud />
        关联高德请求 · {r.evidence.length} 次
      </h3>
      {r.evidence.length ? (
        <>
          <p>
            包含本次地点确认和评估的实际请求，含失败与重试。底图按需另载，不计入此处。调整步速和偏好不会重查。
          </p>
          <details>
            <summary>查看接口与耗时</summary>
            {r.evidence.map((e) => (
              <div className="evidenceitem" key={e.id}>
                <b>
                  {e.toolName} · {e.summary} · {e.latencyMs} ms
                </b>
                <small>
                  {e.endpoint} · {timeLabel(e.timestamp)}
                </small>
                <small>
                  {Object.entries(e.params)
                    .map(([k, v]) => k + '=' + v)
                    .join(' ')}
                </small>
              </div>
            ))}
          </details>
          <button
            className="secondary"
            onClick={() =>
              download(
                '本次高德调用记录',
                r.evidence
                  .map(
                    (e) =>
                      `- ${e.timestamp} ${e.endpoint} ${e.toolName} ${e.status} ${e.latencyMs} ms ${e.summary} ${JSON.stringify(e.params)}`,
                  )
                  .join('\n'),
              )
            }
          >
            <Download size={18} />
            下载脱敏记录
          </button>
        </>
      ) : (
        <p>演示样例来自预设场景，没有发起高德请求。</p>
      )}
      <details>
        <summary>数据与隐私说明</summary>
        <p>
          真实查询将公共地点和路线端点经新加坡的服务端发给高德。请勿提交精确住址、电话或病历。应用只在进程内短时保留候选和评估以复用，令牌
          15 分钟后失效。服务商可能按其政策处理访问记录。
        </p>
        <p>
          网页助手在浏览器内按规则读取本次评估，提问内容不会上传。现场核查记录仅留在当前页，或按你的选择保存在本机。可在“更多工具
          → 本机核查记录”中删除。
        </p>
      </details>
    </div>
  );
}

export function Grid({ r }: { r: EvaluationResult }) {
  const [size, set] = useState<3 | 4>(3),
    [selected, select] = useState(0);
  const g = gridFor(r, size),
    c = g.cells[selected] ?? g.cells[0];
  return (
    <div className="modalbody gridtool">
      <div className="line spread">
        <h3>{placeName(r)}</h3>
        <Source r={r} />
      </div>
      <p>
        从已查到的点位出发，按直线距离找走访方向。相邻网格中心相隔 750 米，北在上方。分数越低越值得补查。
      </p>
      <div className="switch">
        {([3, 4] as const).map((n) => (
          <button
            key={n}
            aria-pressed={size === n}
            onClick={() => {
              set(n);
              select(0);
            }}
          >
            {n} × {n} 网格
          </button>
        ))}
      </div>
      <div className="gridcells" style={{ gridTemplateColumns: `repeat(${size},1fr)` }}>
        {g.cells.map((item, i) => (
          <button
            key={item.cellId}
            data-priority={item.priority}
            aria-pressed={c.cellId === item.cellId}
            onClick={() => select(i)}
          >
            <b>{item.label}</b>
            {item.overallScore === null ? '待查' : item.overallScore + ' 分'}
          </button>
        ))}
      </div>
      <div className="subtle" aria-live="polite">
        <b>
          {c.label} · {c.deficitCategory}
        </b>
        <p>
          {(
            [
              ['医院', c.emergencyScore],
              ['生鲜买菜', c.marketScore],
              ['药店', c.pharmacyScore],
              ['养老服务', c.elderCareScore],
            ] as const
          )
            .map(([name, value]) => name + ' ' + (c.missingCategories.includes(name) ? '未知' : value))
            .join(' · ')}
        </p>
      </div>
      <h3>优先核查</h3>
      {!g.summary.topRecommendations.length && (
        <p>已知服务不足两类，暂不排名。请先核实周边设施，再安排走访。</p>
      )}
      {g.summary.topRecommendations.map((rec) => (
        <button
          className="recommend"
          key={rec.rank}
          onClick={() => select(g.cells.findIndex((cell) => cell.cellId === rec.targetCellId))}
        >
          {rec.rank}. {g.cells.find((cell) => cell.cellId === rec.targetCellId)?.label} ·{' '}
          {rec.recommendedFacility}
          <ArrowRight size={16} />
        </button>
      ))}
      <button
        className="secondary"
        onClick={() => download('社区走访单-' + placeName(r), generateGridWorksheet(r, g))}
      >
        <Download size={18} />
        下载社区走访单
      </button>
      <p className="fine">
        每项取 100 ×（1 − 到已知最近点的直线距离 ÷ 参考半径），最低为零。医院半径 6 公里，其他为 1.5
        公里，按有资料的类别平均。网格边缘可能低估覆盖，无人口数据，不能作为财政选址结论。
      </p>
    </div>
  );
}
export function Benchmark({ id: initial }: { id: SeniorPersonaId }) {
  const [live, showLive] = useState(true);
  const [id, choose] = useState(initial);
  const stats = study.stats.find((v) => v.id === id)!;
  const cases: Array<{
    city: string;
    district: string;
    name: string;
    status: string;
    result?: {
      routes: number;
      stepHints: number;
      methods: Array<{ id: string; straight: number; adjusted: number; rest3: number }>;
      driving: number;
      coverage: string;
    };
  }> = study.samples;
  const count = cases.filter((c) => c.status === 'OK').length;
  const hints = cases.reduce((n, c) => n + (c.result?.stepHints ?? 0), 0);
  return (
    <div className="modalbody benchmark">
      <div role="group" aria-label="对照数据来源" className="switch">
        <button aria-pressed={live} onClick={() => showLive(true)}>
          十城高德记录
        </button>
        <button aria-pressed={!live} onClick={() => showLive(false)}>
          固定示例
        </button>
      </div>
      <label className="studyprofile">
        按默认步速比较
        <select value={id} onChange={(e) => choose(e.target.value as SeniorPersonaId)}>
          {Object.values(SENIOR_PERSONAS).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.walkingSpeedMps} 米/秒
            </option>
          ))}
        </select>
      </label>
      {live ? (
        <div className="studydata">
          <h3>家人路上歇 3 分钟，会差多少？</h3>
          <p className="fine">
            采集于 {timeLabel(study.started).split(' ')[0]} · {count} 个公共小区，共 {study.total}{' '}
            条高德步行路线。以下为采集时的记录。
          </p>
          {(
            [
              ['同速直线', stats.straight],
              ['换成步行路线', stats.walk],
              ['计入障碍提示', stats.adjusted],
              ['再歇 3 分钟', stats.rest3],
            ] as const
          ).map(([label, n]) => (
            <div className="barline" key={label}>
              <span>{label}</span>
              <progress aria-label={label + '达标条数'} max={study.total || 1} value={n} />
              <b>{n}</b>
            </div>
          ))}
          <p className="subtle" aria-live="polite">
            按{SENIOR_PERSONAS[id].name}估算，直线 15 分钟内的 {stats.straight} 条里，有 {stats.loss}{' '}
            条按实际路网与障碍规则计算后未达标。中途歇 3 分钟又有 {stats.adjusted - stats.rest3} 条超时。
          </p>
          <p>
            本批有 {hints}{' '}
            条指令提示天桥、地道或台阶。地图可能漏记高差，请实地核查。没有实走真值，不能由此推断准确率。
          </p>
          <details>
            <summary>逐点查看怎么变化</summary>
            <p className="fine">
              每处仅取已取得的代表路线，按同一套规则重算。样本数量和起点不同，不做城市排名。
            </p>
            {cases.map((c) => {
              const m = c.result?.methods.find((v) => v.id === id);
              return (
                <div className="case" key={c.city}>
                  <b>
                    {c.city} · {c.name}
                  </b>
                  {m ? (
                    <p>
                      取得 {c.result?.routes}/5 条。直线达标 {m.straight} 条，按路网与障碍 {m.adjusted}{' '}
                      条，计入休息后 {m.rest3} 条。
                    </p>
                  ) : (
                    <p>起点没有确认或本次未取得数据。</p>
                  )}
                </div>
              );
            })}
          </details>
          <p className="fine">
            成功评估关联 {study.calls} 次高德请求，含 {study.failures}{' '}
            次失败，每次重试计入总数。不含后续底图。采集过程限定住宅名称、城市与行政区，按每类一条代表路线统计。
          </p>
        </div>
      ) : (
        <DemoBenchmark id={id} />
      )}
    </div>
  );
}
function DemoBenchmark({ id }: { id: SeniorPersonaId }) {
  const b = api.benchmark(id);
  const [all, toggle] = useState(false);
  return (
    <div className="modalbody benchmark">
      <h3>
        {SENIOR_PERSONAS[id].name} · 默认步速 {SENIOR_PERSONAS[id].walkingSpeedMps} 米/秒
      </h3>
      <p>
        把同一批 {b.citiesCovered.length} 城 {b.totalRoutesEvaluated}{' '}
        条演示路线依次按四种规则计算。下图是各规则下判定可达的条数。
      </p>
      {(
        [
          ['直线 1 公里', b.straightPassCount],
          ['同速直线 15 分钟', b.sameSpeedPassCount],
          ['同速路线 15 分钟', b.routeOnlyPassCount],
          ['再考虑障碍', b.elderRealPassCount],
        ] as const
      ).map(([label, n]) => (
        <div className="barline" key={label}>
          <span>{label}</span>
          <progress aria-label={label} max={b.totalRoutesEvaluated} value={n} />
          <b>{n}</b>
        </div>
      ))}
      <div className="subtle">
        1 公里内有 {b.misjudgedCount} 条未通过完整模型（{b.disagreementPct}%）。控制步速后，直线判可达的{' '}
        {b.sameSpeedPassCount} 条中有 {b.sameSpeedGapCount}{' '}
        条未通过。固定样例没有实走真值，不能当作现实误判率。
      </div>
      <button className="link" aria-pressed={!all} onClick={() => toggle(!all)}>
        <Check size={17} />
        {all ? '显示所有样例' : '只显示 1 公里内分歧'}
      </button>
      {b.cases
        .filter((c) => all || c.misjudged)
        .map((c) => (
          <div key={c.caseId} className="case">
            <b>
              {c.neighborhood} · {c.poiName}
            </b>
            <p>
              直线 {c.straightDistanceMeters} 米 / 路线 {c.walkingDistanceMeters} 米<br />
              同速直线 {c.straightMinutesAssumed} 分钟 · 含障碍 {c.elderEquivalentMinutes} 分钟
            </p>
          </div>
        ))}
    </div>
  );
}
