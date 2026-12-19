import { useState } from 'react';
import { Check, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  dimensionKeys,
  dimensionLabels,
  normalizeWeights,
  SENIOR_PERSONAS,
} from '../../../shared/src/scoring';
import { reprofile, scoreText } from '../../../shared/src/analysis';
import type { EvaluationResult, ScoreWeights } from '../../../shared/src/types';

export function Preferences({
  r,
  initial,
  apply,
}: {
  r: EvaluationResult;
  initial: ScoreWeights;
  apply: (speed: number, w: ScoreWeights) => void;
}) {
  const def = SENIOR_PERSONAS[r.persona.id];
  const [speed, setSpeed] = useState(r.persona.walkingSpeedMps);
  const [weights, set] = useState(initial);
  const [hundred, setHundred] = useState('');
  const [feedback, show] = useState('');
  const preview = reprofile(r, def.id, weights, speed);
  const empty = dimensionKeys.every((k) => !weights[k]);
  const normalized = normalizeWeights(weights);
  return (
    <div className="modalbody settings">
      <label htmlFor="pace" className="line spread">
        <b>{r.persona.name} · 步速</b>
        <output>{speed} 米/秒</output>
      </label>
      <input
        type="range"
        id="pace"
        min={0.2}
        max="2"
        step={0.05}
        value={speed}
        onChange={(e) => setSpeed(Number(e.target.value))}
      />
      <p className="fine">
        按此步速，15 分钟最多行进约 {Math.round(speed * 900)} 米，尚未扣除等灯、台阶和休息。
      </p>
      <details>
        <summary>用 100 米实际用时换算步速</summary>
        <div className="line">
          <label>
            走完 100 米用{' '}
            <input
              className="seconds"
              type="number"
              min={50}
              max={500}
              value={hundred}
              onChange={(e) => {
                show('');
                setHundred(e.target.value);
              }}
            />{' '}
            秒
          </label>
          <button
            className="secondary"
            onClick={() => {
              const sec = Number(hundred);
              if (sec < 50 || sec > 500) return show('请输入 50 到 500 秒之间的用时。');
              const v = Math.round(2000 / sec) / 20;
              setSpeed(v);
              show(`已换算为约 ${v} 米/秒。`);
            }}
          >
            换算
          </button>
        </div>
        <p role="status">{feedback}</p>
      </details>
      <h3>
        <SlidersHorizontal />
        哪些更重要？
      </h3>
      <p className="fine">滑动调整相对重要性，右侧是归一后占比。只影响评分，不改变路线。</p>
      {dimensionKeys.map((k) => (
        <label className="weightrow" key={k}>
          <span>{dimensionLabels[k]}</span>
          <input
            aria-label={dimensionLabels[k] + '重要性'}
            type="range"
            min={0}
            max={100}
            value={weights[k]}
            onChange={(e) => set({ ...weights, [k]: Number(e.target.value) })}
          />
          <strong>{empty ? '—' : normalized[k] + '%'}</strong>
        </label>
      ))}
      <div className="subtle" aria-live="polite">
        {empty
          ? '请至少保留一个项目的权重。'
          : `${preview.headlineVerdict} 宜居参考 · ${scoreText(preview)}`}
      </div>
      <div className="line spread">
        <button
          className="link"
          onClick={() => {
            set(def.defaultWeights);
            setSpeed(def.walkingSpeedMps);
            setHundred('');
            show('');
          }}
        >
          <RotateCcw size={17} />
          恢复默认
        </button>
        <button className="primary" disabled={empty} onClick={() => apply(speed, weights)}>
          <Check size={19} />
          应用设置
        </button>
      </div>
    </div>
  );
}
