import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  Accessibility,
  Activity,
  PersonStanding,
  BriefcaseMedical,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  Footprints,
  HeartHandshake,
  Hospital,
  Leaf,
  LoaderCircle,
  MapPin,
  Pill,
  ShoppingBasket,
  Trees,
  X,
} from 'lucide-react';
import type {
  EvaluationResult,
  PoiCategory,
  SeniorPersonaId,
  WalkingRouteAudit,
} from '../../../shared/src/types';
import { SENIOR_PERSONAS } from '../../../shared/src/scoring';

export const icons: Record<PoiCategory, typeof MapPin> = {
  fresh_market: ShoppingBasket,
  pharmacy: Pill,
  community_clinic: BriefcaseMedical,
  park: Trees,
  elder_care: HeartHandshake,
  transit: MapPin,
  hospital_er: Hospital,
  noise_source: Activity,
};
export function DestinationIcon({ category }: { category: PoiCategory }) {
  const Icon = icons[category];
  return (
    <span className={'symbol ' + category} aria-hidden>
      <Icon size={23} />
    </span>
  );
}
const modes = [
  ['active_elder', Footprints],
  ['slow_cane', PersonStanding],
  ['wheelchair_assisted', Accessibility],
  ['cardio_priority', Activity],
] as const;
export function ModeBar({
  id,
  speed,
  choose,
  edit,
}: {
  id: SeniorPersonaId;
  speed: number;
  choose: (v: SeniorPersonaId) => void;
  edit: () => void;
}) {
  return (
    <div className="modebar">
      <span className="modetitle">出行方式</span>
      <div className="modes" role="group" aria-label="出行方式">
        {modes.map(([key, Icon]) => (
          <button key={key} type="button" aria-pressed={key === id} onClick={() => choose(key)}>
            <Icon size={19} aria-hidden />
            {SENIOR_PERSONAS[key].name}
          </button>
        ))}
      </div>
      <button className="speed link" onClick={edit}>
        <span>步速 {speed} 米/秒</span>
        <span>调整偏好</span>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
export function Source({ r }: { r: EvaluationResult }) {
  return r.dataSourceMode === 'demo' ? (
    <span className="source demo">
      <Leaf size={15} />
      演示样例
    </span>
  ) : (
    <span className="source">
      <MapPin size={15} />
      高德查询
    </span>
  );
}
export function placeName(r: EvaluationResult) {
  if (r.dataSourceMode === 'live_amap') return r.queryAddress;
  return r.queryAddress
    .replace(r.city, '')
    .replace(r.district, '')
    .replace(/\(.+\)/, '')
    .replace('玉林东路', '')
    .replace('光谷关山大道', '光谷');
}
export function liftWarning(a: WalkingRouteAudit) {
  return a.accessStatus === 'verify_lift';
}
export function routeState(a: WalkingRouteAudit, r: EvaluationResult) {
  if (liftWarning(a) && r.persona.wheelchairBlockedByOverpass) return '需核实电梯';
  return a.isWithin15MinElderReal ? '15 分钟内' : '超过 15 分钟';
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
  extra = '',
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  extra?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = ref.current!,
      previous = document.activeElement;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    const field = element.querySelector<HTMLElement>('[data-initial]');
    if (field && matchMedia('(min-width: 761px)').matches) field.focus();
    return () => {
      element.close();
      document.body.style.overflow = before;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  const startedOutside = useRef(false);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby={titleId}
      className={'dialog ' + (wide ? 'wide ' : '') + extra}
      onPointerDown={(e) => {
        startedOutside.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && startedOutside.current) close();
      }}
    >
      <div className="dialoginner">
        <header className="modalhead">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="iconbtn" onClick={close} aria-label={'关闭' + title}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="notice">
      <CircleAlert size={20} />
      <span>{children}</span>
    </p>
  );
}
export function Waiting({ text }: { text: string }) {
  return (
    <div role="status" className="waiting">
      <LoaderCircle className="spin" />
      <span>{text}</span>
    </div>
  );
}
export function CopyButton({ text, label = '复制给家人' }: { text: string; label?: string }) {
  const [copied, set] = useState<'yes' | 'no' | ''>('');
  useEffect(() => {
    set('');
  }, [text]);
  return (
    <>
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            set('yes');
          } catch {
            set('no');
          }
        }}
      >
        {copied === 'yes' ? <Check size={18} /> : <Copy size={18} />}
        <span aria-live="polite">{copied === 'yes' ? '已复制' : label}</span>
      </button>
      {copied === 'no' && (
        <label className="copyfallback">
          请长按或选中以下内容复制
          <textarea readOnly onFocus={(e) => e.target.select()} value={text} />
        </label>
      )}
    </>
  );
}
