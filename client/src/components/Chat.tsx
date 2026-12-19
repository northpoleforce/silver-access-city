import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Phone, ChevronRight } from 'lucide-react';
import { urgent, emergencyMessage } from '../../../shared/src/safety';
import { blocked } from '../../../shared/src/fieldNotes';
import type {
  AgentChatResponse,
  EvaluationResult,
  ScoreWeights,
  VisitRecord,
} from '../../../shared/src/types';
import { api, msg } from '../api';
import { placeName, Source, Waiting } from './Common';

type Turn = { message: string; answer?: AgentChatResponse; error?: string };
export function Chat({
  recordFor,
  r,
  other,
  weights,
  apply,
}: {
  recordFor: (place: EvaluationResult) => VisitRecord;
  r: EvaluationResult;
  other?: EvaluationResult;
  weights: ScoreWeights;
  apply: (a: AgentChatResponse) => void;
}) {
  const [turns, set] = useState<Turn[]>([]);
  const [value, input] = useState('');
  const [pending, busy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const urgentHeading = useRef<HTMLHeadingElement>(null);
  const inputField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, pending]);
  const latest = turns.at(-1)?.answer;
  useEffect(() => {
    if (latest?.intent === 'emergency') urgentHeading.current?.focus();
  }, [latest]);
  // Do not leave old route buttons active while someone is asking for help.
  if (latest?.intent === 'emergency') {
    return (
      <div className="help-now">
        <h3 ref={urgentHeading} tabIndex={-1}>
          紧急情况请立即联系急救
        </h3>
        <a href="tel:120" className="primary">
          <Phone size={20} aria-hidden="true" />
          拨打 120
        </a>
        <p role="alert">{latest.reply}</p>
        <button
          className="secondary"
          onClick={() => {
            set([]);
            requestAnimationFrame(() => inputField.current?.focus());
          }}
        >
          结束提示，重新咨询日常出行
        </button>
      </div>
    );
  }
  const prompts = latest?.suggestedFollowUps ?? [
    '买菜要多久？',
    '有哪些路需要核实电梯？',
    '看看天气，能出门吗？',
    '路上歇 3 分钟呢？',
    '走 450 米，有 1 座天桥',
    other ? '对比这两个地点' : '列出现场核查清单',
  ];
  async function ask(message: string) {
    const q = message.trim();
    if (!q || pending) return;
    input('');
    const next = turns.slice(-9);
    if (urgent(q)) {
      set([
        {
          message: '',
          answer: {
            reply: emergencyMessage,
            intent: 'emergency',
            engineMode: 'deterministic_spatial_agent',
            traces: [],
            suggestedFollowUps: [],
          },
        },
      ]);
      return;
    }
    set([...next, { message: q }]);
    busy(true);
    try {
      const answer = await api.chat(q, r, other, weights, latest);
      if (['evaluate', 'route', 'compare'].includes(answer.intent)) {
        const places = answer.selection
          ? [answer.selection.left, answer.selection.right]
          : [answer.context ?? answer.attachedEvaluation ?? r];
        const warnings = places.flatMap((place, index) => {
          const routes = blocked(place, recordFor(place));
          if (!routes.length) return [];
          const label = places.length > 1 ? (index ? 'B · ' : 'A · ') : '';
          return [
            `${label}${placeName(place)}的${routes.join('、')}路线曾记录为未走通。请先核实或改道。`,
          ];
        });
        if (warnings.length) answer.reply = [...warnings, answer.reply].join('\n');
      }
      set([...next, { message: q, answer }]);
    } catch (e) {
      set([...next, { message: q, error: msg(e) }]);
    } finally {
      busy(false);
    }
  }
  return (
    <div className="chatbox">
      <div className="chatplace line">
        <Source r={r} />
        {placeName(r)} · {r.persona.name}
      </div>
      <div className="messages" role="log" ref={log} aria-live="polite">
        <div className="bubble">
          <Bot size={22} />
          <p>我可以按家人的步速算时间、找出要核实的路，或帮你比较住处。请勿发送个人隐私或病历。</p>
        </div>
        {turns.map(({ message, answer, error }, i) => (
          <div key={i}>
            <p className="mine">{message}</p>
            {answer && (
              <div className="bubble">
                <Bot size={22} />
                <div>
                  <p>{answer.reply}</p>
                  {(answer.attachedComparison ||
                    answer.attachedEvaluation ||
                    answer.attachedGrid ||
                    answer.routeTarget ||
                    answer.intent === 'checklist') && (
                    <button className="link" onClick={() => apply(answer)}>
                      打开
                      {answer.attachedComparison
                        ? '对比'
                        : answer.routeTarget
                          ? '路线详情'
                          : answer.attachedGrid
                            ? '社区走访'
                            : answer.intent === 'checklist'
                              ? '现场清单'
                              : '生活圈'}
                      <ChevronRight size={16} />
                    </button>
                  )}
                  {answer.traces.map((t) => (
                    <small key={t.toolName}>
                      {t.toolName} · {t.outputSummary}
                    </small>
                  ))}
                </div>
              </div>
            )}
            {error && (
              <p role="alert">
                {error}{' '}
                <button className="link" onClick={() => ask(message)}>
                  重试
                </button>
              </p>
            )}
          </div>
        ))}
        {pending && <Waiting text="正在核对这次查询…" />}
      </div>
      {!pending && prompts.length > 0 && (
        <>
          <div className="narrow-questions">
            <select
              value=""
              aria-label="选择常用问题填入下方"
              onChange={(e) => {
                if (e.target.value) input(e.target.value);
              }}
            >
              <option value="">选择常用问题，再点发送</option>
              {prompts.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="prompts">
            {prompts.map((p) => (
              <button key={p} onClick={() => ask(p)}>
                {p}
              </button>
            ))}
          </div>
        </>
      )}
      <form
        className="chatinput"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(value);
        }}
      >
        <input
          ref={inputField}
          aria-label="向护航助手提问"
          maxLength={500}
          value={value}
          onChange={(e) => input(e.target.value)}
          placeholder="买药要走多久？"
        />
        <button className="primary" aria-label="发送问题" disabled={pending || !value.trim()}>
          <ArrowUp size={22} />
        </button>
      </form>
      <small className="chatnote">本机规则问答 · 急症请拨当地急救电话</small>
    </div>
  );
}
