import { useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Download,
  FileCheck2,
  ImageDown,
  Printer,
  Share2,
  Trash2,
} from 'lucide-react';
import type { EvaluationResult, VisitRecord } from '../../../shared/src/types';
import { WalkLog } from './FieldLog';
import { readFieldNotes, observations, restSummary } from '../../../shared/src/fieldNotes';
import { scoreText, sourceText } from '../../../shared/src/analysis';
import { poiLabels } from '../../../shared/src/scoring';
import { generateEvaluationMarkdownReport, timeLabel } from '../../../shared/src/reports';
import { familyCard } from '../familyCard';
import { download, readLocal, storeLocal } from '../api';
import { CopyButton, placeName, Source } from './Common';

export function visitKey(r: EvaluationResult) {
  return 'visit.' + [r.dataSourceMode, r.location.lng.toFixed(6), r.location.lat.toFixed(6)].join('.');
}
export function readVisit(r: EvaluationResult): VisitRecord {
  return readFieldNotes(r, readLocal(visitKey(r)));
}
export function VisitList({
  index,
  r,
  record,
  update,
  share,
  change,
}: {
  index: number;
  r: EvaluationResult;
  record: VisitRecord;
  update: (c: VisitRecord) => void;
  share: () => void;
  change: () => void;
}) {
  const [clear, confirm] = useState(false);
  const [status, say] = useState('');
  const [saved, save] = useState(!!readLocal(visitKey(r)));
  const done = r.offlineChecklist.filter((c) => record.checks?.[c.id]);
  function edit(next: VisitRecord) {
    update(next);
    confirm(false);
    say('');
    if (saved && !storeLocal(visitKey(r), JSON.stringify(next))) say('本机保存失败，离开前请下载报告。');
  }
  function answer(id: string, value: 'pass' | 'issue') {
    const next = { ...record.checks };
    if (next[id]?.answer === value) delete next[id];
    else next[id] = { ...next[id], answer: value };
    edit({ ...record, checks: next });
  }
  return (
    <section className="pane checks">
      <div className="line spread">
        <div>
          <h2>
            {placeName(r)} <Source r={r} />
          </h2>
          <p>
            已核查 {done.length}/{r.offlineChecklist.length} 项 ·{' '}
            {done.filter((c) => record.checks?.[c.id]?.answer === 'issue').length} 项有问题
          </p>
        </div>
        <button className="secondary" onClick={change}>
          换地点
        </button>
      </div>
      <progress aria-label="现场核查进度" max={r.offlineChecklist.length} value={done.length} />
      <p className="fine">只记录实际看过的情况。再次点击可撤销。记录不改变模型分数，报告会单列问题。</p>
      {r.offlineChecklist.map((c, i) => (
        <div className="checkitem" key={c.id}>
          <div>
            <small>
              {i + 1} · {c.category} · {c.priority}
            </small>
            <h3>{c.question}</h3>
            <p className="muted">{c.whyMapCannotSee}</p>
          </div>
          <div className="line" role="group" aria-label={c.question}>
            <button
              className="secondary"
              aria-pressed={record.checks?.[c.id]?.answer === 'pass'}
              onClick={() => answer(c.id, 'pass')}
            >
              <Check size={18} />
              已确认
            </button>
            <button
              className="secondary issue"
              aria-pressed={record.checks?.[c.id]?.answer === 'issue'}
              onClick={() => answer(c.id, 'issue')}
            >
              <CircleAlert size={18} />
              有问题
            </button>
          </div>
          {record.checks?.[c.id] && (
            <input
              aria-label={c.category + '现场备注' + (i + 1)}
              placeholder="备注（可选，请勿填写个人信息）"
              maxLength={120}
              value={record.checks?.[c.id]?.note || ''}
              onChange={(e) =>
                edit({
                  ...record,
                  checks: {
                    ...record.checks,
                    [c.id]: { ...record.checks![c.id], note: e.target.value },
                  },
                })
              }
            />
          )}
        </div>
      ))}
      <WalkLog initial={index} r={r} record={record} edit={edit} />
      <label className="savechoice">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => {
            const next = e.target.checked;
            if (storeLocal(visitKey(r), next ? JSON.stringify(record) : '')) {
              save(next);
              say(next ? '已保存，下次查询相同起点时可继续。' : '已移除本机保存的副本。');
            } else say('无法在本机保存，请下载报告。');
          }}
        />
        在本机保存此地点和核查结果（含实走记录）
      </label>
      <p className="fine">默认仅保留在当前页面，刷新将清空。在共用设备上请勿勾选。</p>
      <p role="status">{status}</p>
      <div className="line spread">
        <button
          className="link"
          onClick={() => {
            if (!clear) return confirm(true);
            edit({});
            if (saved) {
              if (!storeLocal(visitKey(r), ''))
                return say('页面记录已清空，但本机保存的副本删除失败。请在浏览器中清除本站数据。');
              save(false);
            }
            say('已清空此处核查记录。');
          }}
        >
          <Trash2 size={17} />
          {clear ? '确认清空本地点？' : '清空本地点'}
        </button>
        {clear && (
          <button className="link" onClick={() => confirm(false)}>
            取消
          </button>
        )}
        <button className="primary" onClick={share}>
          <Share2 size={17} />
          分享核查报告
        </button>
      </div>
    </section>
  );
}

export function familyText(r: EvaluationResult, record: VisitRecord) {
  const issues = r.offlineChecklist.filter((c) => record.checks?.[c.id]?.answer === 'issue');
  return [
    `${r.queryAddress} · ${sourceText(r)}`,
    `${timeLabel(r.evaluatedAt)}（北京时间）${r.persona.name}，步速 ${r.persona.walkingSpeedMps} 米/秒。`,
    r.headlineVerdict,
    restSummary(r),
    ...observations(r, record),
    ...r.walkingAudits.map(
      (a) =>
        `${poiLabels[a.category]} · ${a.targetName}，单程约 ${a.elderEquivalentMinutes} 分钟${a.accessStatus === 'verify_lift' ? '，先核实电梯或坡道' : ''}。`,
    ),
    ...issues.map(
      (c) => '现场有问题 · ' + c.category + '。' + (record.checks?.[c.id]?.note || c.question),
    ),
    '估时不含休息和办事时间。请确认出入口、台阶和设施开放情况。',
  ].join('\n');
}
export function Share({
  r,
  record,
  visit,
}: {
  r: EvaluationResult;
  record: VisitRecord;
  visit: () => void;
}) {
  const [card, setCard] = useState('');
  const target = useRef<HTMLDivElement>(null);
  const text = familyText(r, record);
  const [note, say] = useState('');
  return (
    <div className="modalbody">
      <div className="line spread">
        <Source r={r} />
        <span>{scoreText(r)}</span>
      </div>
      <button
        className="primary generatecard"
        onClick={() => {
          try {
            setCard(familyCard(r, record));
            say('');
            requestAnimationFrame(() => {
              target.current?.focus({ preventScroll: true });
              target.current?.scrollIntoView({ block: 'start' });
            });
          } catch (e) {
            say((e as Error).message);
          }
        }}
      >
        <ImageDown size={20} />
        {card ? '查看家庭图片卡' : '生成家庭图片卡'}
      </button>
      {card && (
        <div ref={target} tabIndex={-1} className="familycard">
          <p className="fine">图片含地名、路线与问题提示，不附详细地址或备注。手机可长按图片保存。</p>
          <img src={card} alt="家庭图片卡，路线和估时文字见下方" />
          <a className="secondary" href={card} download="银龄生活圈-家庭图片卡.png">
            <ImageDown size={18} />
            下载图片
          </a>
        </div>
      )}
      <div className="sharetext">{text}</div>
      <p className="fine">
        请先检查地名、实走记录和现场备注，再分享给家人。完整报告包含本次查询时间、评分依据和核查进度。
      </p>
      <div className="line">
        <CopyButton text={text} />
        {typeof navigator.share === 'function' && (
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.share({ title: '银龄生活圈', text });
              } catch (e) {
                if ((e as Error).name !== 'AbortError') say('系统分享不可用，请复制文字。');
              }
            }}
          >
            <Share2 size={18} />
            系统分享
          </button>
        )}
      </div>
      <div className="menulist">
        <button
          onClick={() => {
            download('生活圈-' + r.queryAddress, generateEvaluationMarkdownReport(r, record));
            say('已请求下载 Markdown 报告。');
          }}
        >
          <Download />
          下载完整报告（Markdown）
          <ChevronRight />
        </button>
        <button onClick={() => window.print()}>
          <Printer />
          打印或另存为 PDF
          <ChevronRight />
        </button>
        <button onClick={visit}>
          <ClipboardCheck />
          补充现场核查记录
          <ChevronRight />
        </button>
      </div>
      <p role="status">{note}</p>
    </div>
  );
}
export function PrintReport({ r, record }: { r: EvaluationResult; record: VisitRecord }) {
  return (
    <article className="printonly">
      <h1>银龄生活圈 · 家庭核查报告</h1>
      <p>{familyText(r, record)}</p>
      <h2>宜居参考 · {scoreText(r)}</h2>
      {r.dimensions.map((d) => (
        <p key={d.key}>
          <b>
            {d.label} · {d.available ? d.score + ' 分（' + d.weight + '%）' : '缺项'}
          </b>{' '}
          {d.summary}
        </p>
      ))}
      <h2>
        <FileCheck2 /> 现场核查
      </h2>
      {r.offlineChecklist.map((c) => (
        <p key={c.id}>
          <b>
            {!record.checks?.[c.id]
              ? '□ 待查'
              : record.checks?.[c.id]?.answer === 'issue'
                ? '! 有问题'
                : '✓ 已确认'}
          </b>{' '}
          {c.question} {record.checks?.[c.id]?.note}
        </p>
      ))}
      <p>{r.weatherCare?.familyShareCard}</p>
      <p>{r.limitations.join(' ')}</p>
    </article>
  );
}
