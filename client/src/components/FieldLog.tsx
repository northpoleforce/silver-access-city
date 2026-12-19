import { useState } from 'react';
import { Footprints, Check, Minus, Plus, Trash2 } from 'lucide-react';
import type { EvaluationResult, VisitRecord, WalkingRouteAudit } from '../../../shared/src/types';
import {
  makeObservation,
  observationKey,
  observationText,
  withRest,
} from '../../../shared/src/fieldNotes';
import { poiLabels } from '../../../shared/src/scoring';

export function RestEstimate({
  r,
  a,
  initial = 3,
}: {
  r: EvaluationResult;
  a: WalkingRouteAudit;
  initial?: number;
}) {
  const [minutes, change] = useState(initial);
  const estimate = withRest(r, a, minutes);
  return (
    <div className="restestimate">
      <div className="counter">
        <div>
          <b>路上歇一歇</b>
          <small>仅试算这条路线</small>
        </div>
        <button
          className="iconbtn"
          aria-label="少休息一分钟"
          onClick={() => change(minutes - 1)}
          disabled={!minutes}
        >
          <Minus size={18} />
        </button>
        <output>{minutes} 分钟</output>
        <button
          className="iconbtn"
          aria-label="多休息一分钟"
          onClick={() => change(minutes + 1)}
          disabled={minutes >= 90}
        >
          <Plus size={18} />
        </button>
      </div>
      <p aria-live="polite">
        加上休息，单程约 <b>{estimate.total} 分钟</b>。
        {estimate.verify
          ? '先核实电梯或平层路线。'
          : estimate.within
            ? '仍在 15 分钟内。'
            : '超过 15 分钟。'}
      </p>
    </div>
  );
}

export function WalkLog({
  initial,
  r,
  record,
  edit,
}: {
  r: EvaluationResult;
  initial: number;
  record: VisitRecord;
  edit: (v: VisitRecord) => void;
}) {
  const [index, choose] = useState(initial);
  const [value, type] = useState('');
  const [note, say] = useState('');
  const [clear, confirm] = useState(false);
  const selected = r.walkingAudits[index] ?? r.walkingAudits[0];
  if (!selected) return null;
  const key = observationKey(selected);
  const observed = record.walks?.[key];
  function submit(duration: number | null) {
    if (duration !== null && !/^(?:\d{1,3})(?:\.\d)?$/.test(value.trim())) {
      say('请填实际分钟数，可保留一位小数。');
      return;
    }
    try {
      const entry = makeObservation(r, selected, duration);
      edit({ ...record, walks: { ...record.walks, [key]: entry } });
      type('');
      confirm(false);
      say('已记下本次情况。');
    } catch {
      say('请填 0.1 到 300 分钟之间的用时。');
    }
  }
  return (
    <section id="walk-log" tabIndex={-1} className="walklog" aria-label="实走记录">
      <h3>
        <Footprints size={22} />
        {r.dataSourceMode === 'demo' ? '试填一条走访记录' : '这条路实际走了多久？'}
      </h3>
      <p className="fine">
        {r.dataSourceMode === 'demo' ? '示例练习仅用于了解记录方式。' : '只在安全到达或停止行程后填写。'}
        包含等灯和休息，不含办事时间。每条路线只保留最近一条记录。
      </p>
      <label>
        选择路线
        <select
          value={index}
          onChange={(e) => {
            choose(Number(e.target.value));
            type('');
            say('');
            confirm(false);
          }}
        >
          {r.walkingAudits.map((a, i) => (
            <option key={a.targetId} value={i}>
              {poiLabels[a.category]} · {a.targetName}
              {record.walks?.[observationKey(a)] ? '（已记）' : ''}
            </option>
          ))}
        </select>
      </label>
      <p>
        到{selected.targetName}，按每秒 {r.persona.walkingSpeedMps} 米估算约{' '}
        {selected.elderEquivalentMinutes} 分钟。
      </p>
      <div className="line">
        <label>
          实际用时（分钟）
          <input
            type="text"
            inputMode="decimal"
            maxLength={5}
            placeholder="如 12.5"
            value={value}
            onChange={(e) => {
              type(e.target.value);
              say('');
            }}
          />
        </label>
        <button className="primary" onClick={() => submit(Number(value))} disabled={!value.trim()}>
          <Check size={18} />
          {observed ? '更新用时' : '记下用时'}
        </button>
        <button className="secondary" onClick={() => submit(null)}>
          未走通
        </button>
      </div>
      {observed && (
        <div className="line spread">
          <p>{observationText(observed)}</p>
          <button
            className="link"
            onClick={() => {
              if (!clear) return confirm(true);
              const walks = { ...record.walks };
              delete walks[key];
              edit({ ...record, walks });
              confirm(false);
              say('已删除这条记录。');
            }}
          >
            <Trash2 size={16} />
            {clear ? '确认删除该记录？' : '删除这条记录'}
          </button>
          {clear && (
            <button className="link" onClick={() => confirm(false)}>
              取消
            </button>
          )}
        </div>
      )}
      <span role="status">{note}</span>
    </section>
  );
}
