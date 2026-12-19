import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Phone, ChevronRight } from 'lucide-react';
import { urgent, emergencyMessage } from '../../../shared/src/safety';
import type { AgentChatResponse, EvaluationResult, ScoreWeights } from '../../../shared/src/types';
import { api, msg } from '../api';
import { placeName, Source, Waiting } from './Common';

type Turn = { message: string; answer?: AgentChatResponse; error?: string };
export function Chat({
  r,
  other,
  weights,
  apply,
}: {
  r: EvaluationResult;
  other?: EvaluationResult;
  weights: ScoreWeights;
  apply: (a: AgentChatResponse) => void;
}) {
  const [turns, set] = useState<Turn[]>([]);
  const [value, input] = useState('');
  const [pending, busy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, pending]);
  const latest = turns.at(-1)?.answer;
  const prompts = latest?.suggestedFollowUps ?? [
    '买菜要多久？',
    '有哪些路需要核实电梯？',
    '看看天气，能出门吗？',
    '走 450 米，有 1 座天桥',
    other ? '对比这两个地点' : '对比翠苑一区和良渚文化村',
  ];
  async function ask(message: string) {
    const q = message.trim();
    if (!q || pending) return;
    input('');
    const next = turns.slice(-9);
    if (urgent(q)) {
      set([
        ...next,
        {
          message: q,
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
    const c = (controller.current = new AbortController());
    try {
      const answer = await api.chat(q, r, other?.requestId, weights, c.signal);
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
              <div className={'bubble ' + (answer.intent === 'emergency' ? 'urgent' : '')}>
                <Bot size={22} />
                <div>
                  <p>{answer.reply}</p>
                  {answer.intent === 'emergency' && (
                    <a href="tel:120" className="primary">
                      <Phone size={18} />
                      拨打 120
                    </a>
                  )}
                  {(answer.attachedComparison ||
                    answer.attachedEvaluation ||
                    answer.attachedGrid ||
                    answer.intent === 'checklist') && (
                    <button className="link" onClick={() => apply(answer)}>
                      打开
                      {answer.attachedComparison
                        ? '对比'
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
        <div className="prompts">
          {prompts.map((p) => (
            <button key={p} onClick={() => ask(p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <form
        className="chatinput"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(value);
        }}
      >
        <input
          aria-label="向护航助手提问"
          maxLength={500}
          value={value}
          onChange={(e) => input(e.target.value)}
          placeholder="例如，去药店有天桥吗？"
        />
        <button className="primary" aria-label="发送问题" disabled={pending || !value.trim()}>
          <ArrowUp size={22} />
        </button>
      </form>
      <small className="chatnote">规则助手根据本次评估回答 · 遇急症请拨当地急救电话</small>
    </div>
  );
}
