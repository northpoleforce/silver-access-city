import type { EvaluationResult, VisitRecord } from '../../shared/src/types';
import { readFieldNotes } from '../../shared/src/fieldNotes';
import { locationWarning } from '../../shared/src/safety';
import { localMetadata, readLocal, storeLocal, storagePrefix } from './api';

export function visitKey(r: EvaluationResult) {
  return 'visit.' + [r.dataSourceMode, r.location.lng.toFixed(6), r.location.lat.toFixed(6)].join('.');
}
export function readVisit(r: EvaluationResult): VisitRecord {
  return readFieldNotes(r, readLocal(visitKey(r)));
}

// Keep only the identifying public label and user-entered notes. Never store a provider result.
export function saveVisit(r: EvaluationResult, record: VisitRecord) {
  const place = {
    name: r.queryAddress,
    city: r.city,
    district: r.district,
    updatedAt: new Date().toISOString(),
  };
  return storeLocal(visitKey(r), JSON.stringify({ ...record, place }));
}

export interface SavedVisit {
  key: string;
  name: string;
  city: string;
  district: string;
  updatedAt: string;
  demoId?: string;
  live: boolean;
  count: number;
  walks: number;
}
function entry(key: string): SavedVisit {
  const fallback: SavedVisit = {
    key,
    name: '旧版或无法识别的记录',
    city: '',
    district: '',
    updatedAt: '',
    live: key.startsWith('visit.live_amap.'),
    count: 0,
    walks: 0,
  };
  try {
    const raw = JSON.parse(readLocal(key) ?? 'null');
    const { name, city, district, updatedAt } = raw.place;
    if (
      ![name, city, district].every((v) => typeof v === 'string' && v.length <= 100) ||
      !name ||
      locationWarning(name) ||
      locationWarning(city) ||
      typeof updatedAt !== 'string' ||
      !Number.isFinite(Date.parse(updatedAt))
    )
      return fallback;
    return {
      ...fallback,
      name,
      city,
      district,
      updatedAt: new Date(updatedAt).toISOString(),
      demoId: fallback.live ? undefined : localMetadata.presets.find((p) => p.queryAddress === name)?.id,
      count: Object.keys(raw.checks ?? {}).length,
      walks: Object.keys(raw.walks ?? {}).length,
    };
  } catch {
    return fallback;
  }
}
export function savedVisits(): SavedVisit[] | null {
  try {
    const visits: SavedVisit[] = [];
    for (let i = 0; i < localStorage.length; ++i) {
      const key = localStorage.key(i);
      if (key?.startsWith(storagePrefix + 'visit.')) visits.push(entry(key.slice(storagePrefix.length)));
    }
    return visits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return null;
  }
}
