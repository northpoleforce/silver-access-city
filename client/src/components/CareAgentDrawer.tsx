import React, { useState } from 'react';
import { Bot, Cpu, Loader2, Send, X } from 'lucide-react';
import type {
  AgentToolTrace,
  CompareResult,
  EvaluationResult,
  SeniorPersonaId,
} from '../../../shared/src/types';
import { api } from '../api';

interface CareAgentDrawerProps {
  open: boolean;
  onClose: () => void;
  personaId: SeniorPersonaId;
  currentEvaluation: EvaluationResult | null;
  onApplyEvaluation: (ev: EvaluationResult) => void;
  onApplyComparison: (cmp: CompareResult) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  engineMode?: string;
  traces?: AgentToolTrace[];
  followUps?: string[];
}

const EXAMPLE_PROMPTS = [
  '帮我对比杭州翠苑一区和良渚文化村，哪个更适合78岁拄杖的母亲？',
  '评估成都市武侯区玉林小区适不适合心脑血管老人居住',
  '今天这里的天气适合父母出门买菜吗？生成关怀短文案',
  '这套适老化评分口径是怎么算的？换去其他城市成立吗？',
];

export const CareAgentDrawer: React.FC<CareAgentDrawerProps> = ({
  open,
  onClose,
  personaId,
  currentEvaluation,
  onApplyEvaluation,
  onApplyComparison,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        '你好，我是「银龄无障碍城市」康养护航空间智能 Agent。你可以直接用自然语言提问，例如对比两套候选房源、查询心脑血管老人的急诊时效，或生成今日天气出行关怀卡片。每次回答都会展示真实调用的高德空间工具链路。',
      followUps: EXAMPLE_PROMPTS,
    },
  ]);

  if (!open) return null;

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.chat({
        message: trimmed,
        personaId,
        currentEvaluation,
      });

      if (res.attachedEvaluation) {
        onApplyEvaluation(res.attachedEvaluation);
      }
      if (res.attachedComparison) {
        onApplyComparison(res.attachedComparison);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          engineMode: res.engineMode,
          traces: res.traces,
          followUps: res.suggestedFollowUps,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `工具调用遇到异常：${err instanceof Error ? err.message : '未知错误'}，请检查网络或配置后重试。`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#132623]/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#D8E2DE] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D8E2DE] px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h2 className="text-sm font-bold text-[#132623]">银龄康养护航空间 Agent</h2>
              <p className="text-[11px] text-[#6C807B]">
                支持高德 MCP 工具编排与零空间幻觉实证回答
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6C807B] hover:bg-[#EDF2F0] hover:text-[#132623]"
            aria-label="关闭对话"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F6F8F7] p-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#0F766E] text-white'
                    : 'border border-[#D8E2DE] bg-white text-[#132623]'
                }`}
              >
                {msg.traces && msg.traces.length > 0 && (
                  <div className="mb-2 space-y-1 border-b border-[#EDF2F0] pb-2">
                    {msg.traces.map((t, i) => (
                      <div
                        key={i}
                        className="rounded bg-[#F6F8F7] px-2 py-1 text-[11px] text-[#435A55]"
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold text-[#0F766E]">
                          <span className="inline-flex items-center gap-1">
                            <Cpu className="h-3 w-3" />
                            {t.toolName}
                          </span>
                          <span className="tabular-nums text-[#6C807B]">{t.durationMs}ms</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#6C807B]">
                          高德能力：{t.amapCapabilities.join(' / ')}
                        </div>
                        <div className="mt-0.5">{t.outputSummary}</div>
                      </div>
                    ))}
                  </div>
                )}
                {msg.content}
              </div>

              {msg.followUps && msg.followUps.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {msg.followUps.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="rounded-md border border-[#D8E2DE] bg-white px-2 py-1 text-left text-[11px] text-[#0F766E] hover:border-[#0F766E] hover:bg-[#E6F4F1]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#D8E2DE] bg-white px-3 py-2 text-xs text-[#435A55]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
              正在编排高德地理编码、步行路径与急诊算子...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2 border-t border-[#D8E2DE] bg-white p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入问题，例如：对比翠苑一区和良渚文化村"
            className="flex-1 rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] px-3 py-2 text-xs text-[#132623] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            发送
          </button>
        </form>
      </div>
    </div>
  );
};
