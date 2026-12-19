import { ArrowLeftRight, ChevronRight, Download, MapPin, Plus } from 'lucide-react';
import { compareResults, scoreText, sourceText } from '../../../shared/src/analysis';
import { poiLabels, walkCategories } from '../../../shared/src/scoring';
import { generateCompareMarkdownReport } from '../../../shared/src/reports';
import type { EvaluationResult } from '../../../shared/src/types';
import { download } from '../api';
import { CopyButton, placeName, Source, Notice } from './Common';

export function Compare({
  first,
  blockedHere,
  blockedThere,
  second,
  pick,
  swap,
  details,
}: {
  first: EvaluationResult;
  blockedHere: string[];
  blockedThere: string[];
  second?: EvaluationResult;
  pick: (slot: 'left' | 'right') => void;
  swap: () => void;
  details: (r: EvaluationResult) => void;
}) {
  const result = second ? compareResults(first, second) : undefined;
  const alert = [
    blockedHere.length ? 'A 的' + blockedHere.join('、') : '',
    blockedThere.length ? 'B 的' + blockedThere.join('、') : '',
  ]
    .filter(Boolean)
    .join('，');
  const warning = alert ? alert + '路线曾记录为未走通。请先核实通行情况，模型得分未包含现场记录。' : '';
  function side(label: 'A' | 'B', r?: EvaluationResult) {
    return r ? (
      <div className="compareplace">
        <div className="line spread">
          <b>地点 {label}</b>
          <Source r={r} />
        </div>
        <h3>{placeName(r)}</h3>
        <p className="fine">
          {r.city} · {r.district}
        </p>
        <div className="line spread">
          <button
            className="link"
            aria-label={`更换地点 ${label}`}
            onClick={() => pick(label === 'A' ? 'left' : 'right')}
          >
            <MapPin size={16} />
            更换地点
          </button>
          <button className="link" onClick={() => details(r)}>
            看生活圈
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    ) : (
      <button className="addplace" onClick={() => pick('right')}>
        <Plus />
        添加地点 B
        <small>{first.dataSourceMode === 'demo' ? '选择另一个示例社区' : '搜索另一个真实地点'}</small>
      </button>
    );
  }
  return (
    <section className="pane">
      <div className="pair">
        {side('A', first)}
        <button className="iconbtn swap" aria-label="交换两地" disabled={!second} onClick={swap}>
          <ArrowLeftRight />
        </button>
        {side('B', second)}
      </div>
      {!result || !second ? (
        <p className="subtle">
          先选两处地点。两地使用同一种出行方式，只在资料可比时给出排名。示例只和示例比较。
        </p>
      ) : (
        <>
          {warning && <Notice>{warning}</Notice>}
          <div className="verdict">
            <h3>{result.headlineInsight}</h3>
            {result.winner !== 'incomparable' && (
              <p>
                A · {scoreText(result.left)} B · {scoreText(result.right)}
              </p>
            )}
            {result.decisiveDiffs.slice(0, 4).map((v) => (
              <p key={v}>{v}</p>
            ))}
          </div>
          <h3 className="tableheading">单程时间</h3>
          <div className="comparison">
            <div className="tableline headerrow">
              <span>目的</span>
              <b>A · {placeName(first)}</b>
              <b>B · {placeName(second)}</b>
            </div>
            {walkCategories.map((k) => {
              const routes = [first, second].map((r) => r.walkingAudits.find((a) => a.category === k));
              return (
                <div className="tableline" key={k}>
                  <b>{poiLabels[k]}</b>
                  {routes.map((a, i) => (
                    <div key={i}>
                      {a ? (
                        <>
                          <strong>{a.elderEquivalentMinutes}</strong> 分钟
                          {a.accessStatus === 'verify_lift' && <em>核实电梯</em>}
                          <small>{a.targetName}</small>
                        </>
                      ) : (
                        '未取得'
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
            <div className="tableline">
              <b>驾车就医</b>
              {[first, second].map((r, i) => (
                <div key={i}>
                  {r.emergencyRoutes[0] ? r.emergencyRoutes[0].drivingMinutes + ' 分钟' : '未取得'}
                  <small>普通车程</small>
                </div>
              ))}
            </div>
          </div>
          <p className="fine">
            完整清单展示所有已查路线，得分采用可比项。切换步速和偏好后，两侧一起重算。
          </p>
          <div className="line">
            <button
              className="primary"
              onClick={() => download('两地对比', generateCompareMarkdownReport(result, warning))}
            >
              <Download size={16} />
              下载对比报告
            </button>
            <CopyButton
              label="复制对比"
              text={[
                sourceText(first),
                warning,
                `A · ${first.queryAddress}，B · ${second.queryAddress}。${first.persona.name} ${first.persona.walkingSpeedMps} 米/秒。`,
                result.headlineInsight,
                ...result.decisiveDiffs,
              ].join('\n')}
            />
          </div>
        </>
      )}
    </section>
  );
}
