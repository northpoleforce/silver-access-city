import React, { useState } from 'react';
import { KeyRound, Save, X } from 'lucide-react';
import {
  loadRuntimeKeys,
  saveRuntimeKeys,
  type RuntimeKeysConfig,
} from '../api';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (cfg: RuntimeKeysConfig) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose, onSaved }) => {
  const [cfg, setCfg] = useState<RuntimeKeysConfig>(() => loadRuntimeKeys());

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveRuntimeKeys(cfg);
    onSaved(cfg);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132623]/35 p-4 backdrop-blur-[1px]">
      <form
        onSubmit={handleSave}
        className="w-full max-w-lg rounded-xl border border-[#D8E2DE] bg-white p-5 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#EDF2F0] pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-bold text-[#132623]">高德实时 API 与大模型接入配置</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#6C807B] hover:bg-[#EDF2F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 rounded-lg bg-[#F6F8F7] p-2.5 text-xs text-[#435A55]">
          留空时系统默认使用「全国 8 城实景沙盒基准」零门槛运行；填入你在{' '}
          <span className="font-mono text-[#0F766E]">lbs.amap.com</span> 申请的 Web 服务 Key
          后，无需重启即可立即切换 <strong>100% 高德全国实时空间调用</strong>（仅保存在当前浏览器本地）。
        </p>

        <div className="mt-3 space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-[#132623]">
              高德 Web 服务 API Key（用于全国任意地址实时评估）
            </label>
            <input
              type="password"
              value={cfg.amapWebKey}
              onChange={(e) => setCfg({ ...cfg, amapWebKey: e.target.value })}
              placeholder="输入 lbs.amap.com 创建的 Web 服务 Key"
              className="w-full rounded-lg border border-[#D8E2DE] px-3 py-2 font-mono text-xs focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[#132623]">
                高德 JS API 2.0 Key（可选，切换矢量底图）
              </label>
              <input
                type="password"
                value={cfg.amapJsKey}
                onChange={(e) => setCfg({ ...cfg, amapJsKey: e.target.value })}
                placeholder="Web端(JS API) Key"
                className="w-full rounded-lg border border-[#D8E2DE] px-3 py-2 font-mono text-xs focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#132623]">
                高德 JS 安全密钥 securityJsCode（可选）
              </label>
              <input
                type="password"
                value={cfg.amapJsSecurityCode}
                onChange={(e) => setCfg({ ...cfg, amapJsSecurityCode: e.target.value })}
                placeholder="安全密钥"
                className="w-full rounded-lg border border-[#D8E2DE] px-3 py-2 font-mono text-xs focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-[#EDF2F0] pt-3">
            <label className="mb-1 block font-semibold text-[#132623]">
              大模型 API Key（可选，通义千问 DashScope / OpenAI 兼容）
            </label>
            <input
              type="password"
              value={cfg.llmApiKey}
              onChange={(e) => setCfg({ ...cfg, llmApiKey: e.target.value })}
              placeholder="留空则使用内置零空间幻觉规则 Agent"
              className="w-full rounded-lg border border-[#D8E2DE] px-3 py-2 font-mono text-xs focus:border-[#0F766E] focus:outline-none"
            />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input
                type="text"
                value={cfg.llmBaseUrl}
                onChange={(e) => setCfg({ ...cfg, llmBaseUrl: e.target.value })}
                placeholder="Base URL"
                className="rounded-lg border border-[#D8E2DE] px-2.5 py-1.5 font-mono text-[11px] focus:border-[#0F766E] focus:outline-none"
              />
              <input
                type="text"
                value={cfg.llmModel}
                onChange={(e) => setCfg({ ...cfg, llmModel: e.target.value })}
                placeholder="Model (如 qwen-plus)"
                className="rounded-lg border border-[#D8E2DE] px-2.5 py-1.5 font-mono text-[11px] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#D8E2DE] px-3.5 py-2 text-xs font-medium text-[#435A55] hover:bg-[#F6F8F7]"
          >
            取消
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#0D655E]"
          >
            <Save className="h-3.5 w-3.5" />
            保存并生效
          </button>
        </div>
      </form>
    </div>
  );
};
