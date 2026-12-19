import type { GeoPoint } from '../../shared/src/types.js';
import type { RawAmapWalkingStep } from '../../shared/src/barrierParser.js';
import type { RawWeatherInput } from '../../shared/src/weatherGuard.js';
import { auditLogger } from './auditLogger.js';

const AMAP_BASE = 'https://restapi.amap.com';

export interface GeocodeResult {
  formattedAddress: string;
  city: string;
  district: string;
  adcode: string;
  location: GeoPoint;
  logId: string;
}

export interface AmapPoiRaw {
  id: string;
  name: string;
  type: string;
  address: string;
  location: GeoPoint;
  distance: number;
  tel?: string;
}

export interface AmapWalkingRouteRaw {
  distanceMeters: number;
  durationSec: number;
  steps: RawAmapWalkingStep[];
  logId: string;
}

export interface AmapDrivingRouteRaw {
  distanceMeters: number;
  durationSec: number;
  trafficLights: number;
  alternativeRouteCount: number;
  congestionRatio: number;
  polylineStr: string;
  logId: string;
}

export class AmapWebClient {
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey.trim();
  }

  get isConfigured(): boolean {
    return this.apiKey.length >= 16;
  }

  private async requestJson<T>(
    endpoint: string,
    toolName: string,
    params: Record<string, string | number>,
  ): Promise<{ data: T; logId: string }> {
    const qs = new URLSearchParams();
    qs.set('key', this.apiKey);
    for (const [k, v] of Object.entries(params)) {
      if (v !== '' && v !== undefined && v !== null) {
        qs.set(k, String(v));
      }
    }

    const url = `${AMAP_BASE}${endpoint}?${qs.toString()}`;
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      const latencyMs = Date.now() - start;
      if (!res.ok) {
        const log = auditLogger.record({
          endpoint,
          toolName,
          mode: 'live_amap',
          params,
          status: 'error',
          latencyMs,
          resultCount: 0,
          summary: `HTTP ${res.status}`,
        });
        throw new Error(`Amap HTTP ${res.status} (${log.id})`);
      }

      const json = (await res.json()) as Record<string, unknown>;
      const ok = json.status === '1';
      const resultCount = this.inferCount(json);
      const log = auditLogger.record({
        endpoint,
        toolName,
        mode: 'live_amap',
        params,
        status: ok ? 'ok' : 'error',
        latencyMs,
        resultCount,
        summary: ok
          ? `成功返回 ${resultCount} 条空间数据`
          : `高德业务错误: ${String(json.info || 'UNKNOWN')} (${String(json.infocode || '')})`,
      });

      if (!ok) {
        throw new Error(`Amap error: ${String(json.info)} (${String(json.infocode)})`);
      }

      return { data: json as T, logId: log.id };
    } catch (err) {
      const latencyMs = Date.now() - start;
      if (!(err instanceof Error && err.message.startsWith('Amap '))) {
        auditLogger.record({
          endpoint,
          toolName,
          mode: 'live_amap',
          params,
          status: 'error',
          latencyMs,
          resultCount: 0,
          summary: err instanceof Error ? err.message : '网络请求失败',
        });
      }
      throw err;
    }
  }

  private inferCount(json: Record<string, unknown>): number {
    if (Array.isArray(json.geocodes)) return json.geocodes.length;
    if (Array.isArray(json.pois)) return json.pois.length;
    if (Array.isArray(json.lives)) return json.lives.length;
    if (Array.isArray(json.forecasts)) return json.forecasts.length;
    if (Array.isArray(json.tips)) return json.tips.length;
    const route = json.route as Record<string, unknown> | undefined;
    if (route && Array.isArray(route.paths)) return route.paths.length;
    return 1;
  }

  async geocode(address: string, city?: string): Promise<GeocodeResult> {
    interface GeoResp {
      geocodes?: Array<{
        formatted_address: string;
        city: string | string[];
        province: string;
        district: string | string[];
        adcode: string;
        location: string;
      }>;
    }

    const { data, logId } = await this.requestJson<GeoResp>(
      '/v3/geocode/geo',
      'maps_geo',
      city ? { address, city } : { address },
    );

    const first = data.geocodes?.[0];
    if (!first || !first.location) {
      throw new Error(`未能解析地址「${address}」，请补充城市或具体小区名称`);
    }
    const [lngStr, latStr] = first.location.split(',');
    const cityStr = Array.isArray(first.city)
      ? first.city[0] || first.province
      : first.city || first.province;
    const districtStr = Array.isArray(first.district)
      ? first.district[0] || ''
      : first.district || '';

    return {
      formattedAddress: first.formatted_address || address,
      city: cityStr,
      district: districtStr,
      adcode: first.adcode || '110000',
      location: { lng: Number(lngStr), lat: Number(latStr) },
      logId,
    };
  }

  async searchAround(params: {
    location: GeoPoint;
    keywords?: string;
    types?: string;
    radius: number;
    offset?: number;
  }): Promise<{ pois: AmapPoiRaw[]; logId: string }> {
    interface AroundResp {
      pois?: Array<{
        id: string;
        name: string;
        type: string;
        address: string | string[];
        location: string;
        distance: string;
        tel: string | string[];
      }>;
    }

    const reqParams: Record<string, string | number> = {
      location: `${params.location.lng},${params.location.lat}`,
      radius: params.radius,
      offset: params.offset ?? 10,
      sortrule: 'distance',
      extensions: 'base',
    };
    if (params.keywords) reqParams.keywords = params.keywords;
    if (params.types) reqParams.types = params.types;

    const { data, logId } = await this.requestJson<AroundResp>(
      '/v3/place/around',
      'maps_around_search',
      reqParams,
    );

    const pois: AmapPoiRaw[] = (data.pois || [])
      .map((p) => {
        const [lngStr, latStr] = (p.location || '').split(',');
        const lng = Number(lngStr);
        const lat = Number(latStr);
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
        return {
          id: p.id || `${p.name}-${lng}`,
          name: p.name,
          type: p.type || '',
          address: Array.isArray(p.address) ? p.address.join('') : p.address || '',
          location: { lng, lat },
          distance: Number(p.distance) || 0,
          tel: Array.isArray(p.tel) ? p.tel[0] : p.tel || undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return { pois, logId };
  }

  async walkingRoute(origin: GeoPoint, destination: GeoPoint): Promise<AmapWalkingRouteRaw> {
    interface WalkResp {
      route?: {
        paths?: Array<{
          distance: string;
          duration: string;
          steps?: RawAmapWalkingStep[];
        }>;
      };
    }

    const { data, logId } = await this.requestJson<WalkResp>(
      '/v3/direction/walking',
      'maps_direction_walking',
      {
        origin: `${origin.lng},${origin.lat}`,
        destination: `${destination.lng},${destination.lat}`,
      },
    );

    const path = data.route?.paths?.[0];
    if (!path) {
      throw new Error('高德步行路径规划未返回可行路径');
    }

    return {
      distanceMeters: Number(path.distance) || 0,
      durationSec: Number(path.duration) || 0,
      steps: path.steps || [],
      logId,
    };
  }

  async drivingRoute(origin: GeoPoint, destination: GeoPoint): Promise<AmapDrivingRouteRaw> {
    interface DriveV5Resp {
      route?: {
        paths?: Array<{
          distance: string;
          cost?: {
            duration?: string;
            traffic_lights?: string;
          };
          steps?: Array<{
            polyline?: string;
            tmcs?: Array<{ tmc_status?: string; tmc_distance?: string }>;
          }>;
        }>;
      };
    }

    const { data, logId } = await this.requestJson<DriveV5Resp>(
      '/v5/direction/driving',
      'maps_direction_driving_v5',
      {
        origin: `${origin.lng},${origin.lat}`,
        destination: `${destination.lng},${destination.lat}`,
        strategy: 32,
        show_fields: 'cost,polyline,tmcs',
      },
    );

    const paths = data.route?.paths || [];
    const primary = paths[0];
    if (!primary) {
      throw new Error('高德驾车路径规划未返回可行路径');
    }

    const distanceMeters = Number(primary.distance) || 0;
    const durationSec = Number(primary.cost?.duration) || Math.round(distanceMeters / 7);
    const trafficLights = Number(primary.cost?.traffic_lights) || 5;

    let congestedMeters = 0;
    let totalTmcMeters = 0;
    const polyParts: string[] = [];
    for (const st of primary.steps || []) {
      if (st.polyline) polyParts.push(st.polyline);
      for (const tmc of st.tmcs || []) {
        const d = Number(tmc.tmc_distance) || 0;
        totalTmcMeters += d;
        if (tmc.tmc_status && /拥堵|缓行|严重拥堵/.test(tmc.tmc_status)) {
          congestedMeters += d;
        }
      }
    }

    const congestionShare = totalTmcMeters > 0 ? congestedMeters / totalTmcMeters : 0.25;
    const congestionRatio = Number((1.35 + congestionShare * 0.85).toFixed(2));

    return {
      distanceMeters,
      durationSec,
      trafficLights,
      alternativeRouteCount: Math.max(1, paths.length),
      congestionRatio,
      polylineStr: polyParts.join(';'),
      logId,
    };
  }

  async weather(adcode: string, cityFallback: string): Promise<{ weather: RawWeatherInput; logIds: string[] }> {
    interface LiveWeatherResp {
      lives?: Array<{
        city: string;
        adcode: string;
        weather: string;
        temperature: string;
        humidity: string;
        winddirection: string;
        windpower: string;
        reporttime: string;
      }>;
    }

    interface ForecastWeatherResp {
      forecasts?: Array<{
        city: string;
        adcode: string;
        reporttime: string;
        casts?: Array<{
          date: string;
          week: string;
          dayweather: string;
          nightweather: string;
          daytemp: string;
          nighttemp: string;
          daypower: string;
        }>;
      }>;
    }

    const [liveRes, castRes] = await Promise.all([
      this.requestJson<LiveWeatherResp>('/v3/weather/weatherInfo', 'maps_weather_live', {
        city: adcode,
        extensions: 'base',
      }),
      this.requestJson<ForecastWeatherResp>('/v3/weather/weatherInfo', 'maps_weather_forecast', {
        city: adcode,
        extensions: 'all',
      }),
    ]);

    const live = liveRes.data.lives?.[0];
    const castWrap = castRes.data.forecasts?.[0];
    const casts = castWrap?.casts || [];

    return {
      logIds: [liveRes.logId, castRes.logId],
      weather: {
        city: live?.city || castWrap?.city || cityFallback,
        adcode: live?.adcode || adcode,
        reportTime: live?.reporttime || new Date().toISOString(),
        liveWeather: live?.weather || casts[0]?.dayweather || '晴',
        liveTemp: Number(live?.temperature) || Number(casts[0]?.daytemp) || 12,
        humidity: Number(live?.humidity) || 55,
        windDirection: live?.winddirection || '东北',
        windPower: live?.windpower || '2',
        forecasts: casts.map((c) => ({
          date: c.date,
          week: c.week,
          dayWeather: c.dayweather,
          nightWeather: c.nightweather,
          dayTemp: Number(c.daytemp) || 15,
          nightTemp: Number(c.nighttemp) || 5,
          dayWindPower: c.daypower || '2',
        })),
      },
    };
  }

  async inputTips(keywords: string, city?: string): Promise<Array<{ name: string; district: string; address: string }>> {
    interface TipsResp {
      tips?: Array<{ name: string; district: string; address: string | string[] }>;
    }
    const { data } = await this.requestJson<TipsResp>(
      '/v3/assistant/inputtips',
      'maps_inputtips',
      city ? { keywords, city } : { keywords },
    );
    return (data.tips || []).slice(0, 8).map((t) => ({
      name: t.name,
      district: t.district || '',
      address: Array.isArray(t.address) ? t.address.join('') : t.address || '',
    }));
  }
}
