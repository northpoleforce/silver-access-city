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

function classifyDayRisk(
  dayTemp: number,
  nightTemp: number,
  weather: string,
  windPower: string,
): { risk: RiskSeverity; window: string; tip: string } {
  const tempSwing = Math.abs(dayTemp - nightTemp);
  const maxWind = parseWindMax(windPower);
  const isStorm = /暴雨|大雪|暴雪|冻雨|冰雹|台风/.test(weather);
  const isRainSnow = /雨|雪|雾|霾/.test(weather);

  if (dayTemp >= 35 || nightTemp <= -5 || isStorm || maxWind >= 7) {
    return {
      risk: 'critical',
      window: '建议暂缓非必要外出，改由线上下单送菜/配药',
      tip:
        dayTemp >= 35
          ? '高温中暑高危，务必避开 10:00–16:00，室内定时补水并注意空调温差'
          : isStorm
            ? '极端雨雪/大风天极易滑倒，严禁老人独自上下天桥或外出买菜'
            : '严寒低温易诱发心脑血管收缩，如需就医请由家属陪同打车直达',
    };
  }

  if (dayTemp >= 32 || nightTemp <= 2 || tempSwing >= 12 || isRainSnow || maxWind >= 5) {
    return {
      risk: 'high',
      window: dayTemp >= 32 ? '建议 06:30–08:30 清晨出行' : '建议 10:00–14:30 温暖时段出行',
      tip: isRainSnow
        ? '路面湿滑风险上升，请穿防滑鞋并避开地下通道与光滑石板路面'
        : tempSwing >= 12
          ? `昼夜温差达 ${tempSwing}℃，晨练易引发血压骤升，建议推迟至上午 10 点后`
          : '气温偏低/风力较大，请做好颈部与膝关节保暖，随身携带常用急救药',
    };
  }

  if (dayTemp >= 28 || nightTemp <= 7 || tempSwing >= 9) {
    return {
      risk: 'moderate',
      window: '建议 09:00–11:00 或 15:30–17:00 出行',
      tip: '体感较舒适但早晚微凉，洋葱式穿衣便于随时增减，外出单程控制在 15 分钟内',
    };
  }

  return {
    risk: 'low',
    window: '08:30–11:00 / 15:00–17:30 均适宜散步买菜',
    tip: '气象条件非常友好，适合前往附近公园晒太阳、慢走及日常采购',
  };
}

/**
 * 动态气象康养护航引擎：将高德实时天气+预报与小区实际空间阻力/老人画像耦合，输出可执行护航建议。
 */
export function buildWeatherCareAdvisory(
  raw: RawWeatherInput,
  persona: SeniorPersona,
  walkingAudits: WalkingRouteAudit[],
): WeatherCareAdvisory {
  const alerts: WeatherCareAdvisory['alerts'] = [];
  const hasOverpass = walkingAudits.some((a) => a.overpassCount > 0 || a.underpassCount > 0);
  const freshAudit = walkingAudits.find((a) => a.category === 'fresh_market');
  const firstDay = raw.forecasts[0];
  const tempSwing = firstDay ? Math.abs(firstDay.dayTemp - firstDay.nightTemp) : 6;
  const maxWind = parseWindMax(raw.windPower);

  if (raw.liveTemp <= 5 || (firstDay && firstDay.nightTemp <= 2)) {
    alerts.push({
      code: 'COLD_CARDIO',
      title: '低温与血管收缩预警',
      severity: raw.liveTemp <= 0 ? 'critical' : 'high',
      detail: `当前 ${raw.liveTemp}℃（昼夜温差 ${tempSwing}℃），低温叠加清晨冷空气易诱发高血压/心脑血管波动。`,
      action: `建议将出门买菜（约 ${freshAudit?.elderEquivalentMinutes ?? 10} 分钟）延后至 10:30–14:30，外出戴帽护颈。`,
    });
  }

  if (raw.liveTemp >= 33 || (firstDay && firstDay.dayTemp >= 35)) {
    alerts.push({
      code: 'HEATWAVE',
      title: '高温防暑与脱水预警',
      severity: raw.liveTemp >= 36 ? 'critical' : 'high',
      detail: `当前气温 ${raw.liveTemp}℃、湿度 ${raw.humidity}%，高龄老人排汗与体温调节能力偏弱。`,
      action: '严禁 10:00–16:00 暴晒步行，改用生鲜配送或清晨 8 点前完成采购。',
    });
  }

  if (/雨|雪|雾|霜/.test(raw.liveWeather) || raw.humidity >= 85) {
    alerts.push({
      code: 'SLIP_FALL',
      title: hasOverpass ? '湿滑路况 × 天桥台阶高危跌倒预警' : '雨雪湿滑防跌倒预警',
      severity: hasOverpass ? 'critical' : 'high',
      detail: hasOverpass
        ? `当前天气「${raw.liveWeather}」（湿度 ${raw.humidity}%），而本小区周边存在人行天桥/地下通道，台阶湿滑跌倒风险激增。`
        : `当前天气「${raw.liveWeather}」（湿度 ${raw.humidity}%），人行道地砖与斑马线湿滑。`,
      action: '建议暂停独自步行外出；如必须配药或就医，优先打车或由家属/社区网格员代跑。',
    });
  }

  if (maxWind >= 5) {
    alerts.push({
      code: 'HIGH_WIND',
      title: '大风站立平衡风险提示',
      severity: maxWind >= 7 ? 'critical' : 'moderate',
      detail: `当前 ${raw.windDirection}风 ${raw.windPower} 级，高楼间狭管风易影响慢行/拄杖老人平衡。`,
      action: '避开高大建筑风口与临时围挡，缩短户外停留时间。',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      code: 'COMFORT_GREEN',
      title: '气象条件适宜户外康养活动',
      severity: 'low',
      detail: `当前 ${raw.city} ${raw.liveWeather} ${raw.liveTemp}℃，湿度 ${raw.humidity}%，体感舒适，适宜「${persona.name}」进行 15 分钟生活圈慢走。`,
      action: freshAudit
        ? `推荐上午 9:00–11:00 步行前往「${freshAudit.targetName}」（适老等效约 ${freshAudit.elderEquivalentMinutes} 分钟）。`
        : '推荐上午 9:00–11:00 前往附近公园晒太阳与适度步行。',
    });
  }

  const forecasts: WeatherForecastDay[] = raw.forecasts.slice(0, 4).map((f) => {
    const assessed = classifyDayRisk(f.dayTemp, f.nightTemp, f.dayWeather, f.dayWindPower);
    return {
      ...f,
      riskLevel: assessed.risk,
      recommendedWindow: assessed.window,
      careTip: assessed.tip,
    };
  });

  const severityOrder: RiskSeverity[] = ['low', 'moderate', 'high', 'critical'];
  const overallRisk = alerts.reduce<RiskSeverity>((acc, item) => {
    return severityOrder.indexOf(item.severity) > severityOrder.indexOf(acc)
      ? item.severity
      : acc;
  }, 'low');

  const topAlert = alerts[0];
  const familyShareCard = `【银龄康养护航提醒｜${raw.city}】今日 ${raw.liveWeather} ${raw.liveTemp}℃（${raw.windDirection}风${raw.windPower}级）。针对「${persona.name}」提示：${topAlert.title}——${topAlert.action}（明日预报：${forecasts[1]?.dayWeather ?? raw.liveWeather} ${forecasts[1]?.nightTemp ?? raw.liveTemp}~${forecasts[1]?.dayTemp ?? raw.liveTemp}℃）`;

  return {
    city: raw.city,
    adcode: raw.adcode,
    reportTime: raw.reportTime,
    liveWeather: raw.liveWeather,
    liveTemp: raw.liveTemp,
    humidity: raw.humidity,
    windDirection: raw.windDirection,
    windPower: raw.windPower,
    overallRisk,
    alerts,
    forecasts,
    familyShareCard,
  };
}
