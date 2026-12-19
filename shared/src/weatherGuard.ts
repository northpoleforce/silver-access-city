import type {
  RiskSeverity,
  SeniorPersona,
  WalkingRouteAudit,
  WeatherCareAdvisory,
  WeatherForecastDay,
} from './types.js';

export interface RawWeatherInput {
  city: string;
  adcode: string;
  reportTime: string;
  liveWeather: string;
  liveTemp: number;
  humidity: number;
  windDirection: string;
  windPower: string;
  forecasts: Array<{
    date: string;
    week: string;
    dayWeather: string;
    nightWeather: string;
    dayTemp: number;
    nightTemp: number;
    dayWindPower: string;
  }>;
}

function parseWindMax(windPower: string): number {
  const nums = windPower.match(/\d+/g);
  if (!nums || nums.length === 0) return 2;
  return Math.max(...nums.map(Number));
}

const rank: Record<RiskSeverity, number> = { low: 0, moderate: 1, high: 2, critical: 3 };
function dayRisk(day: RawWeatherInput['forecasts'][number]): WeatherForecastDay {
  const weather = day.dayWeather + day.nightWeather;
  const severe =
    day.dayTemp >= 35 ||
    day.nightTemp <= -5 ||
    parseWindMax(day.dayWindPower) >= 7 ||
    /暴雨|暴雪|冰雹|台风|冻雨/.test(weather);
  const risky =
    day.dayTemp >= 32 ||
    day.nightTemp <= 2 ||
    parseWindMax(day.dayWindPower) >= 5 ||
    /雨|雪|雾|霾/.test(weather);
  const riskLevel = severe
    ? 'critical'
    : risky
      ? 'high'
      : Math.abs(day.dayTemp - day.nightTemp) > 10
        ? 'moderate'
        : 'low';
  const careTip = severe
    ? '尽量推迟非必要出行，请家人代办。'
    : risky
      ? '出发前查天气和路面，尽量有人陪同。'
      : '留意温差，提前安排歇脚处。';
  return { ...day, riskLevel, recommendedWindow: careTip, careTip };
}

export function buildWeatherCareAdvisory(
  raw: RawWeatherInput,
  persona: SeniorPersona,
  routes: WalkingRouteAudit[],
  demo = false,
  now = Date.now(),
): WeatherCareAdvisory {
  const alerts: WeatherCareAdvisory['alerts'] = [];
  const forecasts = raw.forecasts.slice(0, 3).map(dayRisk);
  const first = forecasts.find((f) => f.date === raw.reportTime.slice(0, 10));
  const time = Date.parse(raw.reportTime.replace(' ', 'T') + '+08:00');
  const stale = demo || !Number.isFinite(time) || now - time > 3 * 3600_000 || time - now > 15 * 60_000;
  const lift = routes.some((r) => r.accessStatus === 'verify_lift');
  if (raw.liveTemp <= 5 || (first && first.nightTemp <= 2))
    alerts.push({
      code: 'COLD_CARDIO',
      title: '留意低温',
      severity: raw.liveTemp <= 0 ? 'critical' : 'high',
      detail: `气温 ${raw.liveTemp}℃，注意早晚温差。`,
      action: '注意保暖，尽量推迟非必要外出。',
    });
  if (raw.liveTemp >= 33 || (first && first.dayTemp >= 35))
    alerts.push({
      code: 'HEATWAVE',
      title: '高温防暑',
      severity: raw.liveTemp >= 35 ? 'critical' : 'high',
      detail: `气温 ${raw.liveTemp}℃，留意户外暴晒。`,
      action: '尽量避开高温时段，优先选择有遮阴和休息处的路线。',
    });
  if (/雨|雪|雾|霜|冰雹|台风/.test(raw.liveWeather) || raw.humidity >= 85)
    alerts.push({
      code: 'SLIP_FALL',
      title: '注意路面湿滑',
      severity: lift || /暴|冻雨|台风|冰雹/.test(raw.liveWeather) ? 'critical' : 'high',
      detail: `${raw.liveWeather}，湿度 ${raw.humidity}%。${lift ? '有路线提示台阶、天桥或地道。' : ''}`,
      action: '尽量推迟外出，避开湿滑坡道和台阶。',
    });
  if (parseWindMax(raw.windPower) >= 5)
    alerts.push({
      code: 'HIGH_WIND',
      title: '注意大风',
      severity: parseWindMax(raw.windPower) >= 7 ? 'critical' : 'high',
      detail: `风力 ${raw.windPower} 级，留意楼间风口。`,
      action: '避开临时围挡和树下，必要时请家人代办。',
    });
  if (first && rank[first.riskLevel] > Math.max(0, ...alerts.map((a) => rank[a.severity])))
    alerts.push({
      code: 'DAY_RISK',
      title: '留意当日预报',
      severity: first.riskLevel,
      detail: `${first.dayWeather}转${first.nightWeather}，${first.nightTemp} 至 ${first.dayTemp}℃。`,
      action: first.careTip,
    });
  if (!alerts.length)
    alerts.push({
      code: 'ROUTINE',
      title: '出门前再确认路况',
      severity: 'low',
      detail: '本次天气信息没有触发额外提醒。',
      action: '带好手机，量力出行，累了就歇一歇。',
    });
  alerts.sort((a, b) => rank[b.severity] - rank[a.severity]);
  const overallRisk = alerts[0].severity;
  const guidance = overallRisk === 'critical' ? '尽量推迟非必要外出，请家人代办。' : alerts[0].action;
  const familyShareCard = `${demo ? '【天气示例，请勿用于出行】' : stale ? '【天气已过期，请重新查询】' : ''}${raw.city} ${raw.reportTime.slice(0, 16)}，${raw.liveWeather} ${raw.liveTemp}℃。${guidance}${lift && persona.wheelchairBlockedByOverpass ? '先确认电梯或可通行的坡道。' : ''}出门前请再查当地预警。`;
  return { ...raw, alerts, forecasts, overallRisk, stale, familyShareCard };
}
