import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  House,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Search,
  Type,
} from 'lucide-react';
import { SENIOR_PERSONAS } from '../../shared/src/scoring';
import { blocked } from '../../shared/src/fieldNotes';
import { reprofile } from '../../shared/src/analysis';
import type {
  AgentChatResponse,
  EvaluationResult,
  ScoreWeights,
  SeniorPersonaId,
  VisitRecord,
} from '../../shared/src/types';
import { api, localMetadata, readLocal, storeLocal, storagePrefix, type Meta } from './api';
import { Dialog, ModeBar, Notice } from './components/Common';
import { LocationPicker } from './components/LocationPicker';
import { LifeCircle, RouteDetails, CareInfo } from './components/LifeCircle';
import { Chat } from './components/Chat';
import { Compare } from './components/Compare';
import { Preferences } from './components/Preferences';
import { PrintReport, SavedVisits, Share, VisitList } from './components/Visits';
import { readVisit, visitKey, type SavedVisit } from './savedVisits';
import {
  Benchmark,
  CalculatorView,
  Evidence,
  Grid,
  ToolMenu,
  toolTitles,
  type Tool,
} from './components/Tools';

type Page = 'home' | 'compare' | 'visit';
type Panel =
  | Tool
  | 'tools'
  | 'preferences'
  | 'chat'
  | 'share'
  | 'route'
  | 'left'
  | 'right'
  | 'lookup'
  | 'samples'
  | 'resume';
const pages = [
  ['home', '生活圈', House],
  ['compare', '两地对比', ArrowLeftRight],
  ['visit', '现场核查', ClipboardCheck],
] as const;
const titles: Record<Panel, string> = {
  ...toolTitles,
  tools: '更多工具',
  preferences: '步速与评分偏好',
  chat: '护航助手',
  share: '分享给家人',
  route: '路线详情',
  left: '更换地点 A',
  right: '选择地点 B',
  lookup: '查找地点',
  samples: '选择示例社区',
  resume: '重新确认核查起点',
};
type Ready = { meta: Meta; first: EvaluationResult; second: EvaluationResult };
function currentPage(): Page {
  return location.hash === '#compare' ? 'compare' : location.hash === '#visit' ? 'visit' : 'home';
}

export default function App() {
  const embeddedMode = document.querySelector<HTMLMetaElement>('meta[name="silver-search"]')?.content;
  const [ready, set] = useState<Ready>(() => ({
    meta: { ...localMetadata, live: embeddedMode === 'live' },
    first: api.demo('hz-cuiyuan'),
    second: api.demo('hz-liangzhu'),
  }));
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [large, makeLarge] = useState(() => readLocal('large') === 'yes');
  useEffect(() => {
    document.documentElement.classList.toggle('large', large);
    storeLocal('large', large ? 'yes' : 'no');
  }, [large]);
  useEffect(() => {
    if (embeddedMode === 'live' || embeddedMode === 'demo') return;
    const controller = new AbortController(),
      s = controller.signal;
    fail(false);
    api
      .meta(s)
      .then((meta) => {
        if (!s.aborted) set((current) => ({ ...current, meta: { ...localMetadata, live: meta.live } }));
      })
      .catch(() => {
        if (!s.aborted) fail(true);
      });
    return () => controller.abort();
  }, [attempt, embeddedMode]);
  return (
    <>
      {error && (
        <div className="wrap">
          <Notice>
            暂时无法连接查询服务。可以继续体验示例、助手和手算。
            <button className="link" onClick={() => retry(attempt + 1)}>
              重新连接
            </button>
          </Notice>
        </div>
      )}
      <Workspace ready={ready} large={large} toggle={() => makeLarge((v) => !v)} />
    </>
  );
}

function Workspace({ ready, large, toggle }: { ready: Ready; large: boolean; toggle: () => void }) {
  const [page, changePage] = useState<Page>(currentPage);
  const [panel, open] = useState<Panel>();
  const [first, setFirst] = useState(ready.first);
  const [second, setSecond] = useState<EvaluationResult | undefined>(ready.second);
  const [id, choose] = useState<SeniorPersonaId>('slow_cane');
  const [speed, setSpeed] = useState(SENIOR_PERSONAS.slow_cane.walkingSpeedMps);
  const [weights, setWeights] = useState<ScoreWeights>(SENIOR_PERSONAS.slow_cane.defaultWeights);
  const [selected, select] = useState(0);
  const [restTrial, setRestTrial] = useState<{ target: string; minutes: number }>();
  const [query, type] = useState('');
  const [history, update] = useState<Record<string, VisitRecord>>({});
  const [resume, setResume] = useState<SavedVisit>();
  const main = useRef<HTMLElement>(null);
  function forget(key: string) {
    update((entries) => {
      const next = { ...entries };
      delete next[key];
      return next;
    });
  }
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === null) update({});
      else if (e.key.startsWith(storagePrefix + 'visit.')) forget(e.key.slice(storagePrefix.length));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const r = reprofile(first, id, weights, speed);
  const other = second ? reprofile(second, id, weights, speed) : undefined;
  const index = Math.min(selected, r.walkingAudits.length - 1);
  const recordFor = (place: EvaluationResult) => history[visitKey(place)] ?? readVisit(place);
  const record = recordFor(r);
  const close = () => open(undefined);
  function go(p: Page) {
    close();
    if (currentPage() !== p) location.hash = p;
    changePage(p);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    const back = () => {
      close();
      changePage(currentPage());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', back);
    return () => window.removeEventListener('hashchange', back);
  }, []);
  useEffect(() => {
    document.title = pages.find((p) => p[0] === page)?.[1] + ' · 银龄无障碍城市';
  }, [page]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const chooseMode = (v: SeniorPersonaId) => {
    if (v === id) return;
    choose(v);
    setSpeed(SENIOR_PERSONAS[v].walkingSpeedMps);
    setWeights(SENIOR_PERSONAS[v].defaultWeights);
  };
  function pick(a: EvaluationResult) {
    if (panel === 'right') {
      setSecond(a);
    } else {
      if (second && second.dataSourceMode !== a.dataSourceMode) setSecond(undefined);
      else if (
        second &&
        second.location.lat === a.location.lat &&
        second.location.lng === a.location.lng
      )
        setSecond(first);
      setFirst(a);
      select(0);
    }
    type('');
    close();
    window.scrollTo(0, 0);
  }
  function applyAnswer(a: AgentChatResponse) {
    if (a.attachedComparison) {
      const { left, right } = a.selection ?? a.attachedComparison;
      chooseMode(left.persona.id);
      if (left.requestId !== r.requestId || right.requestId !== other?.requestId) {
        setFirst(left);
        setSecond(right);
        select(0);
      }
      go('compare');
    } else if (a.attachedEvaluation) {
      chooseMode(a.attachedEvaluation.persona.id);
      pick(a.attachedEvaluation);
      go('home');
    } else {
      const item = a.context ?? r;
      chooseMode(item.persona.id);
      if (item.requestId !== r.requestId) pick(item);
      if (a.routeTarget) {
        select(
          Math.max(
            0,
            item.walkingAudits.findIndex((route) => route.targetId === a.routeTarget),
          ),
        );
        setRestTrial(
          a.restMinutes === undefined ? undefined : { target: a.routeTarget, minutes: a.restMinutes },
        );
        open('route');
      } else if (a.attachedGrid) open('grid');
      else if (a.intent === 'checklist') go('visit');
    }
  }
  const openRoute = () => {
    setRestTrial(undefined);
    open('route');
  };
  const share = () => open('share');
  const edit = () => open('preferences');
  const lookup = () => {
    type('');
    open('lookup');
  };
  const visit = () => go('visit');
  const routeProps = { r, index, select, open: openRoute, record };
  const visited = r.offlineChecklist.filter((row) => record.checks?.[row.id]).length;
  function content(p: Panel): ReactNode {
    switch (p) {
      case 'saved':
        return (
          <SavedVisits
            live={ready.meta.live}
            visit={visit}
            remove={forget}
            resume={(row) => {
              if (row.demoId) {
                pick(api.demo(row.demoId));
                visit();
              } else {
                setResume(row);
                open('resume');
              }
            }}
          />
        );
      case 'resume':
      case 'left':
      case 'right':
      case 'lookup':
      case 'samples':
        return (
          <LocationPicker
            meta={ready.meta}
            example={p === 'samples'}
            initial={p === 'lookup' ? query : ''}
            resume={p === 'resume' ? resume : undefined}
            pick={(place) => {
              pick(place);
              if (p === 'resume') visit();
            }}
            calculate={() => open('calc')}
            other={p === 'right' ? r : undefined}
          />
        );
      case 'preferences':
        return (
          <Preferences
            r={r}
            initial={weights}
            apply={(v, w) => {
              setSpeed(v);
              setWeights(w);
              close();
            }}
          />
        );
      case 'route':
        return (
          <RouteDetails
            {...routeProps}
            restTrial={restTrial}
            visit={visit}
            log={() => {
              visit();
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  const section = document.getElementById('walk-log');
                  section?.focus({ preventScroll: true });
                  section?.scrollIntoView({ block: 'center' });
                }),
              );
            }}
          />
        );
      case 'share':
        return <Share r={r} record={record} visit={visit} />;
      case 'chat':
        return <Chat r={r} recordFor={recordFor} other={other} weights={weights} apply={applyAnswer} />;
      case 'grid':
        return <Grid r={r} />;
      case 'evidence':
        return <Evidence r={r} />;
      case 'calc':
        return <CalculatorView r={r} />;
      case 'tools':
        return <ToolMenu go={open} />;
      case 'benchmark':
        return <Benchmark id={id} />;
    }
  }
  return (
    <>
      <a
        className="skip"
        href="#workspace"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        跳到生活圈内容
      </a>
      <header className="mast">
        <div className="wrap topline">
          <button className="brand" onClick={() => go('home')}>
            <img src="./mark.svg" width="41" height="41" alt="" />
            银龄生活圈
          </button>
          <nav aria-label="主导航">
            {pages.map(([key, label, Icon]) => (
              <button key={key} aria-current={key === page ? 'page' : undefined} onClick={() => go(key)}>
                <Icon size={19} />
                {label}
                {key === 'visit' && visited > 0 ? <span className="badge">{visited}</span> : null}
              </button>
            ))}
            <button onClick={() => open('tools')}>
              <LayoutGrid size={18} />
              更多工具
              <ChevronDown size={16} />
            </button>
          </nav>
          <div className="utilities">
            <button
              className="fontbtn"
              aria-pressed={large}
              aria-label={large ? '标准字模式' : '大字模式'}
              onClick={toggle}
            >
              <Type size={19} />
              {large ? '标准字' : '大字'}
              <span>模式</span>
            </button>
            <button className="primary ask" onClick={() => open('chat')}>
              <MessageCircle size={19} />
              <span>护航</span>助手
            </button>
          </div>
        </div>
      </header>
      <main id="workspace" ref={main} className="wrap" tabIndex={-1}>
        <div className="intro">
          <div>
            <h1>
              {page === 'home'
                ? '15 分钟，能走到哪儿？'
                : page === 'compare'
                  ? '哪一处更适合家人？'
                  : '带着清单，实地看一看'}
            </h1>
            <p>
              {page === 'home'
                ? '按家人的步速，看看买菜、取药和散步要走多久。'
                : page === 'compare'
                  ? '用同一种步速和偏好，核对两处住址的日常出行。'
                  : '检查地图看不到的台阶、电梯和夜间环境。'}
            </p>
          </div>
          {page === 'home' && (
            <div className="chooseplace">
              {ready.meta.live && (
                <form
                  className="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    open('lookup');
                  }}
                >
                  <MapPin aria-hidden size={22} />
                  <input
                    type="search"
                    maxLength={100}
                    aria-label="搜索城市和小区"
                    placeholder="输入城市和小区名"
                    aria-describedby="searchprivacy"
                    value={query}
                    onChange={(e) => type(e.target.value)}
                  />
                  <button type="submit" className="primary">
                    <Search size={18} />
                    查地点
                  </button>
                </form>
              )}
              <button
                className={'samplebtn secondary' + (ready.meta.live ? ' withsearch' : '')}
                onClick={() => open('samples')}
              >
                换示例
                <ChevronDown size={16} />
              </button>
              {!ready.meta.live && (
                <button className="primary" onClick={() => open('calc')}>
                  手算路线
                </button>
              )}
            </div>
          )}
        </div>
        {page === 'home' && ready.meta.live && (
          <p id="searchprivacy" className="fine searchprivacy">
            限公共地点 · 经新加坡服务器查询高德，请勿输入私密信息。
          </p>
        )}
        {page !== 'visit' && <ModeBar id={id} speed={speed} choose={chooseMode} edit={edit} />}
        {page === 'home' ? (
          <>
            <LifeCircle {...routeProps} change={lookup} share={share} />
            <CareInfo
              r={r}
              share={share}
              adjust={edit}
              evidence={() => open('evidence')}
              visit={visit}
            />
          </>
        ) : page === 'compare' ? (
          <Compare
            blockedHere={blocked(r, record)}
            blockedThere={other ? blocked(other, recordFor(other)) : []}
            first={r}
            second={other}
            pick={open}
            swap={() => {
              if (second) {
                setFirst(second);
                setSecond(first);
                select(0);
              }
            }}
            details={(a) => {
              if (a.requestId !== r.requestId && second) {
                setFirst(second);
                setSecond(first);
                select(0);
              }
              go('home');
            }}
          />
        ) : (
          <VisitList
            index={index}
            key={visitKey(r)}
            r={r}
            record={record}
            update={(next) => update({ ...history, [visitKey(r)]: next })}
            share={share}
            change={lookup}
            manage={() => open('saved')}
          />
        )}
      </main>
      <footer className="wrap foot">
        <span>银龄无障碍城市 · 仅供出行参考</span>
        <button className="link" onClick={() => open('evidence')}>
          <CircleHelp size={16} />
          数据与隐私
        </button>
      </footer>
      {panel && (
        <Dialog
          key={panel}
          extra={panel === 'chat' ? 'assistant' : ''}
          wide={panel === 'route' || panel === 'benchmark' || panel === 'samples' || panel === 'lookup'}
          title={titles[panel]}
          close={close}
        >
          {content(panel)}
        </Dialog>
      )}
      <PrintReport r={r} record={record} />
    </>
  );
}
