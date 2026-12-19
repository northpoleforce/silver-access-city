import type { EvaluationResult, VisitRecord } from '../../shared/src/types';
import { poiLabels } from '../../shared/src/scoring';
import { observationKey, withRest } from '../../shared/src/fieldNotes';
import { timeLabel } from '../../shared/src/reports';
import { routeSummary } from '../../shared/src/analysis';

// Draw with system fonts on the user's device. No map, private notes or precise address.
export function familyCard(r: EvaluationResult, record: VisitRecord) {
  const canvas = document.createElement('canvas');
  const rows = r.walkingAudits;
  const width = 1080,
    height = 716 + rows.length * 166;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前设备无法生成图片，请复制文字或打印。');
  const green = '#11634c',
    dark = '#153c33',
    muted = '#465f55',
    amber = '#f8c04d',
    brown = '#823a12';
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const label = (
    text: string,
    x: number,
    y: number,
    size: number,
    color = dark,
    weight = 500,
    max = 950,
    right = false,
  ) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif`;
    ctx.textAlign = right ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    const parts = Array.from(text);
    let clipped = false;
    while (parts.length > 1 && ctx.measureText(parts.join('') + (clipped ? '…' : '')).width > max) {
      parts.pop();
      clipped = true;
    }
    ctx.fillText(parts.join('') + (clipped ? '…' : ''), x, y);
  };
  const demo = r.dataSourceMode === 'demo';
  fill('#f2f6f1', 0, 0, width, height);
  fill(green, 0, 0, width, 332);
  // A simple walking-path motif.
  ctx.strokeStyle = '#bce4cd';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(72, 82);
  ctx.lineTo(94, 56);
  ctx.lineTo(121, 78);
  ctx.stroke();
  for (const [x, y] of [
    [72, 82],
    [94, 56],
    [121, 78],
  ]) {
    ctx.fillStyle = amber;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  label('银龄生活圈', 150, 71, 38, '#fff', 650);
  label(
    demo ? '演示样例 · 请勿用于出行' : '高德查询 · 单程估算',
    1010,
    71,
    34,
    '#ffdc8d',
    620,
    570,
    true,
  );
  label(
    r.city.replace(/市$/, '') +
      ' · ' +
      r.queryAddress
        .replace(r.city, '')
        .replace(r.district, '')
        .replace(/\(.+?\)/g, ''),
    64,
    165,
    63,
    '#ffffff',
    720,
  );
  label(
    `${r.persona.name}   /   每秒 ${r.persona.walkingSpeedMps} 米   /   单程 15 分钟`,
    66,
    261,
    38,
    '#def2e5',
    550,
  );
  const summary = routeSummary(r),
    after = rows.filter((a) => withRest(r, a, 3).within).length;
  fill('#fff', 38, 302, 1004, 142 + rows.length * 166);
  label(`模型估算 ${summary.within}/${summary.total} 处达标`, 70, 371, 43, green, 680, 540);
  label(`途中歇 3 分钟后为 ${after} 处`, 1008, 371, 33, muted, 540, 422, true);
  let y = 442;
  for (const a of rows) {
    const observed = record.walks?.[observationKey(a)];
    const blocked = observed?.minutes === null;
    const warn = blocked || a.accessStatus === 'verify_lift' || !a.isWithin15MinElderReal;
    fill('#d9e5dc', 72, y, 936, 2);
    fill(warn ? amber : green, 72, y + 41, 8, 85);
    label(poiLabels[a.category], 106, y + 53, 46, dark, 690);
    label(a.targetName, 106, y + 114, 33, muted, 520, 597);
    label(`${a.elderEquivalentMinutes} 分钟`, 1008, y + 53, 47, warn ? brown : green, 720, 340, true);
    const state = blocked
      ? '记录为未走通'
      : a.accessStatus === 'verify_lift'
        ? '先核实电梯'
        : a.isWithin15MinElderReal
          ? `${a.walkingDistanceMeters} 米`
          : '超过 15 分钟';
    label(state, 1008, y + 114, 33, warn ? brown : muted, 580, 294, true);
    y += 166;
  }
  const issues = r.offlineChecklist.filter((c) => record.checks?.[c.id]?.answer === 'issue').length;
  const hasStop = rows.some((a) => record.walks?.[observationKey(a)]?.minutes === null);
  label(
    hasStop
      ? '有路线未走通，请先核实或改道。'
      : issues
        ? `有 ${issues} 项现场问题，请先和家人核实。`
        : '出发前，确认台阶、坡道和电梯。',
    67,
    y + 68,
    42,
    hasStop || issues ? brown : green,
    700,
  );
  label('估时不含休息和办事时间。未查到障碍也要实地确认。', 67, y + 137, 34, dark, 520);
  label(`数据时间 ${timeLabel(r.evaluatedAt)}（北京时间）`, 67, y + 207, 30, muted, 500, 720);
  label('仅供参考', 1009, y + 207, 30, muted, 600, 210, true);
  const out = canvas.toDataURL('image/png');
  if (!out.startsWith('data:image/png;')) throw new Error('生成图片失败，请复制文字。');
  return out;
}
