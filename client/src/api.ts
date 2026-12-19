import type {
  AgentChatResponse,
  AmapApiCallLog,
  BenchmarkSummary,
  BlindSpotAnalysisResult,
  CompareResult,
  EvaluationResult,
  InstitutionScenario,
  ScoreWeights,
  SeniorPersona,
  SeniorPersonaId,
} from '../../shared/src/types';

export interface RuntimeKeysConfig {
  amapWebKey: string;
  amapJsKey: string;
  amapJsSecurityCode: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
}

const STORAGE_KEY = 'silver_access_runtime_keys_v1';

export function loadRuntimeKeys(): RuntimeKeysConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        amapWebKey: parsed.amapWebKey || '',
        amapJsKey: parsed.amapJsKey || '',
        amapJsSecurityCode: parsed.amapJsSecurityCode || '',
        llmApiKey: parsed.llmApiKey || '',
        llmBaseUrl: parsed.llmBaseUrl || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        llmModel: parsed.llmModel || 'qwen-plus',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    amapWebKey: '',
    amapJsKey: '',
    amapJsSecurityCode: '',
    llmApiKey: '',
    llmBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    llmModel: 'qwen-plus',
  };
}

export function saveRuntimeKeys(cfg: RuntimeKeysConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function buildHeaders(): Record<string, string> {
  const keys = loadRuntimeKeys();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (keys.amapWebKey) headers['x-amap-web-key'] = keys.amapWebKey;
  if (keys.llmApiKey) headers['x-llm-api-key'] = keys.llmApiKey;
  if (keys.llmBaseUrl) headers['x-llm-base-url'] = keys.llmBaseUrl;
  if (keys.llmModel) headers['x-llm-model'] = keys.llmModel;
  return headers;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...buildHeaders(),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export interface HealthStatus {
  status: string;
  liveAmapConfigured: boolean;
  amapJsConfigured: boolean;
  llmConfigured: boolean;
  amapJsKey: string;
  amapJsSecurityCode: string;
}

export interface MetaPayload {
  personas: SeniorPersona[];
  scenarios: InstitutionScenario[];
  presets: Array<{
    id: string;
    queryAddress: string;
    city: string;
    district: string;
    description: string;
  }>;
}

export const api = {
  health: () => apiJson<HealthStatus>('/api/health'),
  meta: () => apiJson<MetaPayload>('/api/meta'),
  evaluate: (payload: {
    address: string;
    city?: string;
    personaId?: SeniorPersonaId;
    customWeights?: Partial<ScoreWeights>;
  }) => apiJson<EvaluationResult>('/api/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  compare: (payload: {
    leftAddress: string;
    rightAddress: string;
    personaId?: SeniorPersonaId;
    customWeights?: Partial<ScoreWeights>;
  }) => apiJson<CompareResult>('/api/compare', { method: 'POST', body: JSON.stringify(payload) }),
  blindspot: (payload: { districtAddress: string; gridSize?: 3 | 4 }) =>
    apiJson<BlindSpotAnalysisResult>('/api/blindspot', { method: 'POST', body: JSON.stringify(payload) }),
  benchmark: (personaId: SeniorPersonaId) =>
    apiJson<BenchmarkSummary>(`/api/benchmark?personaId=${encodeURIComponent(personaId)}`),
  chat: (payload: {
    message: string;
    personaId?: SeniorPersonaId;
    currentEvaluation?: EvaluationResult | null;
  }) => apiJson<AgentChatResponse>('/api/agent/chat', { method: 'POST', body: JSON.stringify(payload) }),
  exportMarkdownReport: (type: 'evaluate' | 'compare', data: unknown) =>
    apiJson<{ markdown: string }>('/api/report/markdown', {
      method: 'POST',
      body: JSON.stringify({ type, data }),
    }),
  auditLogs: () =>
    apiJson<{
      summary: {
        totalCalls: number;
        liveCalls: number;
        sandboxCalls: number;
        byEndpoint: Record<string, { count: number; avgLatencyMs: number; liveCount: number }>;
      };
      logs: AmapApiCallLog[];
    }>('/api/audit-logs?limit=80'),
  clearAuditLogs: () => apiJson<{ ok: boolean }>('/api/audit-logs/clear', { method: 'POST' }),
};
