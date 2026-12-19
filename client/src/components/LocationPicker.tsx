import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight, MapPin, Search, Building2, Calculator } from 'lucide-react';
import { visitKey, type SavedVisit } from '../savedVisits';
import { api, msg, type Meta } from '../api';
import type { EvaluationResult, PlaceCandidate, LookupProgress } from '../../../shared/src/types';
import { locationWarning } from '../../../shared/src/safety';
import { Notice, Waiting } from './Common';

export function LocationPicker({
  meta,
  initial = '',
  example = false,
  pick,
  calculate,
  other,
  resume,
}: {
  meta: Meta;
  initial?: string;
  example?: boolean;
  pick: (r: EvaluationResult) => void;
  calculate: () => void;
  other?: EvaluationResult;
  resume?: SavedVisit;
}) {
  const [query, setQuery] = useState(resume?.name ?? initial);
  const [city, setCity] = useState(resume?.city ?? '');
  const [places, setPlaces] = useState<PlaceCandidate[]>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const [progress, report] = useState<LookupProgress>();
  const [examples, setExamples] = useState(example || !meta.live);
  const controller = useRef<AbortController | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const canUseDemo = !resume && (!other || other.dataSourceMode === 'demo'),
    canLive = meta.live && (!other || other.dataSourceMode === 'live_amap');
  function stop() {
    controller.current?.abort();
    setPending('');
    report(undefined);
    setError('');
  }
  useEffect(() => () => controller.current?.abort(), []);
  async function search() {
    stop();
    const warning = locationWarning(query) ?? locationWarning(city);
    if (warning) {
      setError(warning);
      input.current?.focus();
      return;
    }
    if (query.trim().length < 2) {
      setError('请至少输入两个字，例如“杭州翠苑一区”。');
      input.current?.focus();
      return;
    }
    const c = (controller.current = new AbortController());
    setPlaces(undefined);
    setPending('正在查找地点…');
    try {
      const data = await api.search(query.trim(), city.trim(), c.signal);
      if (c.signal.aborted) return;
      setPlaces(data.places);
      requestAnimationFrame(() => results.current?.focus({ preventScroll: true }));
    } catch (e) {
      if (!c.signal.aborted) setError(msg(e));
    } finally {
      if (!c.signal.aborted) setPending('');
    }
  }
  const ran = useRef(false);
  useEffect(() => {
    if (initial && canLive && !ran.current) {
      const timer = setTimeout(() => {
        ran.current = true;
        void search();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, []);
  async function select(p: PlaceCandidate | string) {
    stop();
    const c = (controller.current = new AbortController());
    setPending(
      typeof p === 'string'
        ? '正在打开示例…'
        : `正在评估${p.district} · ${p.name}，网络较慢时需要约半分钟。`,
    );
    try {
      const r = await (typeof p === 'string'
        ? api.demo(p)
        : api.live(p, c.signal, (value) => {
            if (!c.signal.aborted) report(value);
          }));
      if (c.signal.aborted) return;
      if (resume && visitKey(r) !== resume.key) {
        setError('这不是当时保存的出发点，记录未变。请核对小区和出入口，再选一次。');
        return;
      }
      if (other && r.location.lng === other.location.lng && r.location.lat === other.location.lat) {
        setError('这是同一个起点，请选择另一处地址。');
        return;
      }
      pick(r);
    } catch (e) {
      if (!c.signal.aborted) setError(msg(e));
    } finally {
      if (!c.signal.aborted) setPending('');
    }
  }
  const evaluating = !!places && !!pending;
  const showExample = canUseDemo && (examples || !canLive);
  return (
    <div className="modalbody locationpanel">
      {error && <Notice>{error}</Notice>}
      {resume && !pending && (
        <p className="subtle">
          上次保存的是{resume.city}
          {resume.district} · {resume.name}。点搜索后重新选择同一起点，记录不会套用到其他地点。
        </p>
      )}
      {!evaluating && canLive && canUseDemo && (
        <div role="group" className="switch" aria-label="地点类型">
          <button
            aria-pressed={!examples}
            onClick={() => {
              stop();
              setExamples(false);
            }}
          >
            高德查地点
          </button>
          <button
            aria-pressed={examples}
            onClick={() => {
              stop();
              setExamples(true);
            }}
          >
            体验示例
          </button>
        </div>
      )}
      {evaluating ? null : showExample ? (
        <>
          <p className="muted">
            以下 {meta.presets.filter((p) => p.queryAddress !== other?.queryAddress).length}{' '}
            个社区为固定演示样例，路线与天气仅供体验。
          </p>
          <div className="presets">
            {meta.presets
              .filter((p) => p.queryAddress !== other?.queryAddress)
              .map((p) => (
                <button key={p.id} disabled={!!pending} onClick={() => select(p.id)}>
                  <Building2 size={20} />
                  <span>
                    <small>
                      {p.city} · {p.district}
                    </small>
                    <b>{p.queryAddress.replace(p.city + p.district, '').replace(/\(.+\)/, '')}</b>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
          </div>
        </>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <div className="searchrow">
              <input
                className="city"
                aria-label="限定城市"
                placeholder="城市（可选）"
                value={city}
                maxLength={30}
                onChange={(e) => {
                  setCity(e.target.value);
                  stop();
                  setPlaces(undefined);
                }}
              />
              <input
                ref={input}
                data-initial
                aria-label="小区或出入口名称"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  stop();
                  setPlaces(undefined);
                }}
                placeholder="小区名或附近出入口"
                maxLength={100}
              />
              <button className="primary" disabled={!!pending}>
                <Search size={18} />
                搜索
              </button>
            </div>
            <p className="muted fine">
              仅查公共地点，查询经新加坡服务器发送给高德。请勿填写门牌号、电话或健康信息。
            </p>
          </form>
          {places && (
            <div ref={results} tabIndex={-1} className="suggestions">
              <p role="status">
                {places.length
                  ? '请选择实际出发点，尽量选常走的小区门。'
                  : '没有找到匹配的地点。请换用城市名和小区名，或搜索附近路口。'}
              </p>
              {!pending &&
                places.map((p) => (
                  <button key={p.placeId} onClick={() => select(p)}>
                    <MapPin size={20} />
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {p.district} {p.address}
                      </small>
                    </span>
                    <em>{p.kind}</em>
                    <ChevronRight size={16} />
                  </button>
                ))}
            </div>
          )}
        </>
      )}
      {pending && (
        <div className="pending">
          <div>
            <Waiting text={pending} />
            {progress && (
              <div className="lookup-progress">
                <progress
                  aria-label="周边评估进度"
                  value={
                    progress.facilities +
                    progress.walks +
                    Number(progress.hospitals) +
                    Number(progress.weather)
                  }
                  max={15}
                />
                <p>
                  已处理设施检索 {progress.facilities}/8 类，步行路线 {progress.walks}/5 类。
                </p>
                <p className="fine">
                  医院车程{progress.hospitals ? '已处理' : '查询中'} · 天气
                  {progress.weather ? '已处理' : '查询中'}，未取得的项目会单列。
                </p>
              </div>
            )}
          </div>
          <button className="link" onClick={stop}>
            取消等待
          </button>
        </div>
      )}

      {!pending && (
        <button className="link" onClick={calculate}>
          <Calculator size={18} />
          知道距离？手算一条路线 <ArrowRight size={17} />
        </button>
      )}
    </div>
  );
}
