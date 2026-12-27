(() => {
'use strict';

// ===== 1. 真实步速与障碍加时口径 (源自 shared/src/scoring.ts) =====
const PERSONAS = {
  active_elder: {
    id:'active_elder', name:'轻松步行', short:'轻松走', icon:'🚶',
    speed:0.90, overpass:3.5, underpass:3.0, stairs:2.0, wheelchairBlock:false,
    desc:'步速 0.90 m/s · 偶有膝盖不适'
  },
  slow_cane: {
    id:'slow_cane', name:'慢行拄杖', short:'慢行拄杖', icon:'🦯',
    speed:0.65, overpass:6.0, underpass:5.5, stairs:4.0, wheelchairBlock:false,
    desc:'步速 0.65 m/s · 优先避开台阶'
  },
  wheelchair_assisted: {
    id:'wheelchair_assisted', name:'轮椅助行', short:'轮椅助行', icon:'♿',
    speed:0.55, overpass:12.0, underpass:11.0, stairs:8.0, wheelchairBlock:true,
    desc:'步速 0.55 m/s · 高差标为需核实'
  },
  cardio_priority: {
    id:'cardio_priority', name:'就医优先', short:'就医优先', icon:'❤️',
    speed:0.72, overpass:5.0, underpass:4.5, stairs:3.5, wheelchairBlock:false,
    desc:'步速 0.72 m/s · 更关注医院车程'
  }
};
const PERSONA_ORDER = ['active_elder','slow_cane','wheelchair_assisted','cardio_priority'];

const CAT_META = {
  fresh_market:     { label:'买菜',     elderLabel:'去买菜',     color:'#1D7A52', bg:'#E5F5ED', glyph:'菜' },
  pharmacy:         { label:'买药',     elderLabel:'去买药',     color:'#2563EB', bg:'#E9F0FF', glyph:'药' },
  community_clinic: { label:'社区医疗', elderLabel:'社区医院',   color:'#C2410C', bg:'#FFEEE5', glyph:'医' },
  elder_care:       { label:'养老助餐', elderLabel:'长者食堂',   color:'#7C3AED', bg:'#F1EAFE', glyph:'餐' },
  park:             { label:'散步',     elderLabel:'出门散步',   color:'#0F766E', bg:'#E4F5F3', glyph:'园' }
};
const CAT_ORDER = ['fresh_market','pharmacy','community_clinic','elder_care','park'];

// ===== 2. 真实 5 个预设社区数据 (源自 shared/src/presets.ts) =====
const PRESETS = [
  {
    id:'hz-cuiyuan', name:'杭州翠苑一区', shortName:'翠苑一区',
    city:'杭州市', district:'西湖区',
    address:'杭州市西湖区翠苑一区',
    desc:'平地街区、老年食堂与社区医疗密集，无天桥阻断',
    origin:{ lng:120.1258, lat:30.2815 },
    weather:{ live:'多云转小雨', temp:7, humidity:82, wind:'北风3级', tip:'小雨地面略滑，出门带折叠伞与防滑鞋。' },
    hospitals:[
      { name:'浙江省立同德医院(翠苑院区)', level:'三甲综合', driveMin:5.5, driveM:1650 },
      { name:'浙江省新华医院', level:'三甲综合', driveMin:9.0, driveM:3680 }
    ],
    routes:[
      {
        id:'hz1-m1', category:'fresh_market', name:'翠苑一区农贸市场', meters:340, stdSec:270,
        loc:{ lng:120.1282, lat:30.2829 },
        steps:[
          { instruction:'沿翠苑社区内部平缓人行道向东步行210米', road:'翠苑社区步道', distance:210 },
          { instruction:'右转沿翠柏路步行130米到达翠苑一区农贸市场', road:'翠柏路', distance:130 }
        ]
      },
      {
        id:'hz1-p1', category:'pharmacy', name:'海王星辰健康药房(翠苑24h店)', meters:310, stdSec:250,
        loc:{ lng:120.1235, lat:30.2804 },
        steps:[
          { instruction:'向西沿小区林荫道步行180米', road:'翠苑南路', distance:180 },
          { instruction:'沿文一路人行道步行130米到达药房', road:'文一路', distance:130 }
        ]
      },
      {
        id:'hz1-c1', category:'community_clinic', name:'西湖区翠苑街道社区卫生服务中心', meters:520, stdSec:410,
        loc:{ lng:120.1294, lat:30.2793 },
        steps:[
          { instruction:'沿社区步道向南步行260米', road:'翠苑二路', distance:260 },
          { instruction:'经斑马线穿过翠柏路，沿学院路步行260米到达', road:'学院路', distance:260, assist:'人行横道' }
        ]
      },
      {
        id:'hz1-e1', category:'elder_care', name:'翠苑一区老年食堂(幸福颐养院)', meters:165, stdSec:130,
        loc:{ lng:120.1269, lat:30.2821 },
        steps:[
          { instruction:'小区内无障碍平缓步道直行165米到达老年食堂', road:'社区内路', distance:165 }
        ]
      },
      {
        id:'hz1-pk1', category:'park', name:'翠苑公园', meters:590, stdSec:460,
        loc:{ lng:120.1302, lat:30.2836 },
        steps:[
          { instruction:'沿文一路北侧林荫人行道向东步行420米', road:'文一路', distance:420 },
          { instruction:'左转步行170米进入翠苑公园南门', road:'翠苑公园步道', distance:170 }
        ]
      }
    ]
  },
  {
    id:'hz-liangzhu', name:'杭州良渚文化村', shortName:'良渚文化村',
    city:'杭州市', district:'余杭区',
    address:'杭州市余杭区良渚文化村白鹭郡',
    desc:'远郊低密公园盘，但跨主干道天桥与较长驾车时间明显',
    origin:{ lng:120.0294, lat:30.3698 },
    weather:{ live:'小雨', temp:5, humidity:88, wind:'西北风4级', tip:'湿冷有风且含坡道天桥，建议结伴慢行。' },
    hospitals:[
      { name:'杭州市余杭区第一人民医院(良渚院区)', level:'二级医院', driveMin:12.0, driveM:5400 },
      { name:'浙江医院(三墩院区)', level:'三甲综合', driveMin:15.0, driveM:8600 }
    ],
    routes:[
      {
        id:'hz2-m1', category:'fresh_market', name:'良渚食街生鲜集市', meters:1180, stdSec:940,
        loc:{ lng:120.0368, lat:30.3712 },
        steps:[
          { instruction:'沿白鹭郡丘陵缓坡步道向东步行380米', road:'白鹭郡南路', distance:380, assist:'坡道台阶' },
          { instruction:'通过人行天桥横跨古墩路延伸大道步行260米', road:'古墩路大道', distance:260, assist:'人行天桥' },
          { instruction:'沿玉鸟路步行540米到达良渚食街生鲜集市', road:'玉鸟路', distance:540 }
        ]
      },
      {
        id:'hz2-p1', category:'pharmacy', name:'老百姓大药房(良渚文化村店)', meters:1050, stdSec:840,
        loc:{ lng:120.0359, lat:30.3704 },
        steps:[
          { instruction:'出小区东门沿坡道向东步行340米', road:'白鹭郡路', distance:340 },
          { instruction:'走人行天桥横跨主干道继续步行710米到达药房', road:'古墩路大道', distance:710, assist:'人行天桥' }
        ]
      },
      {
        id:'hz2-c1', category:'community_clinic', name:'良渚文化村诊所(浙医一院合作点)', meters:920, stdSec:740,
        loc:{ lng:120.0345, lat:30.3665 },
        steps:[
          { instruction:'向南沿缓坡道步行510米，穿过马路至滨河路', road:'滨河路', distance:510, assist:'斑马线' },
          { instruction:'向东步行410米到达社区诊所', road:'滨河路', distance:410 }
        ]
      },
      {
        id:'hz2-pk1', category:'park', name:'大雄山森林公园步道', meters:480, stdSec:380,
        loc:{ lng:120.0258, lat:30.3714 },
        steps:[
          { instruction:'沿山脚林荫步道向西北步行480米到达公园入口', road:'大雄山绿道', distance:480 }
        ]
      }
    ]
  },
  {
    id:'bj-fangzhuang', name:'北京方庄芳城园', shortName:'方庄芳城园',
    city:'北京市', district:'丰台区',
    address:'北京市丰台区方庄芳城园一区',
    desc:'经典成熟养老社区，三甲医院近，局部需过蒲方路',
    origin:{ lng:116.4375, lat:39.8652 },
    weather:{ live:'晴', temp:-2, humidity:28, wind:'西北风5级', tip:'气温零下风大，注意防寒护膝与路口避风。' },
    hospitals:[
      { name:'北京中医药大学东方医院(三甲)', level:'三甲综合', driveMin:5.0, driveM:1600 },
      { name:'首都医科大学附属北京天坛医院', level:'三甲综合', driveMin:10.5, driveM:4400 }
    ],
    routes:[
      {
        id:'bj1-m1', category:'fresh_market', name:'方庄便民菜市场', meters:390, stdSec:310,
        loc:{ lng:116.4408, lat:39.8661 },
        steps:[
          { instruction:'沿芳城园一区平路向东步行390米到达便民菜市场', road:'芳城园路', distance:390 }
        ]
      },
      {
        id:'bj1-p1', category:'pharmacy', name:'同仁堂药店(方庄24h店)', meters:430, stdSec:340,
        loc:{ lng:116.4342, lat:39.8639 },
        steps:[
          { instruction:'向西步行210米经红绿灯过蒲方路', road:'蒲方路', distance:210, assist:'人行横道' },
          { instruction:'继续步行220米到达同仁堂24h药店', road:'蒲方路', distance:220 }
        ]
      },
      {
        id:'bj1-c1', category:'community_clinic', name:'方庄社区卫生服务中心', meters:740, stdSec:590,
        loc:{ lng:116.4331, lat:39.8615 },
        steps:[
          { instruction:'沿方庄路人行道向南步行420米', road:'方庄路', distance:420 },
          { instruction:'经斑马线穿过蒲方路，继续步行320米到达', road:'芳群园路', distance:320, assist:'斑马线' }
        ]
      },
      {
        id:'bj1-pk1', category:'park', name:'方庄体育公园', meters:680, stdSec:540,
        loc:{ lng:116.4368, lat:39.8602 },
        steps:[
          { instruction:'沿方庄路人行道向南直行680米进入方庄体育公园', road:'方庄路', distance:680 }
        ]
      }
    ]
  },
  {
    id:'bj-wangjing', name:'北京望京宏昌峻景', shortName:'望京宏昌峻景',
    city:'北京市', district:'朝阳区',
    address:'北京市朝阳区望京宏昌峻景(紧邻京密路)',
    desc:'大尺度宽马路+高架割裂，去菜场与公园需过天桥或地道',
    origin:{ lng:116.4892, lat:40.0028 },
    weather:{ live:'晴', temp:-3, humidity:25, wind:'西北风6级', tip:'强风低温，过天桥和地道务必扶稳栏杆。' },
    hospitals:[
      { name:'中国中医科学院望京医院(三甲)', level:'三甲综合', driveMin:9.5, driveM:3900 },
      { name:'北京地坛医院(三甲)', level:'三甲综合', driveMin:11.0, driveM:5200 }
    ],
    routes:[
      {
        id:'bj2-m1', category:'fresh_market', name:'望京新城生鲜超市', meters:1320, stdSec:1050,
        loc:{ lng:116.4812, lat:40.0012 },
        steps:[
          { instruction:'沿启阳路步行410米至广顺北大街路口', road:'启阳路', distance:410 },
          { instruction:'走人行天桥横跨广顺北大街主干道步行280米', road:'广顺北大街', distance:280, assist:'人行天桥' },
          { instruction:'向西绕行封闭商业广场630米到达生鲜超市', road:'望京街', distance:630 }
        ]
      },
      {
        id:'bj2-p1', category:'pharmacy', name:'金象大药房(望京店)', meters:890, stdSec:710,
        loc:{ lng:116.4841, lat:40.0052 },
        steps:[
          { instruction:'沿宏泰东街穿过双向六车道主干道步行450米', road:'宏泰东街大道', distance:450, assist:'穿过马路' },
          { instruction:'沿写字楼外围绕行440米到达药房', road:'望京东路', distance:440 }
        ]
      },
      {
        id:'bj2-pk1', category:'park', name:'大望京公园', meters:1240, stdSec:990,
        loc:{ lng:116.4948, lat:40.0061 },
        steps:[
          { instruction:'向东步行350米至京密路辅路', road:'京密路', distance:350 },
          { instruction:'经地下通道下穿京密快速路高架桥步行320米', road:'京密快速路', distance:320, assist:'地下通道' },
          { instruction:'向北绕行570米进入大望京公园西门', road:'公园西路', distance:570 }
        ]
      }
    ]
  },
  {
    id:'cd-yulin', name:'成都玉林小区', shortName:'玉林小区',
    city:'成都市', district:'武侯区',
    address:'成都市武侯区玉林东路玉林小区',
    desc:'小街区密路网标杆，5分钟菜市场，平缓膝盖友好',
    origin:{ lng:104.0668, lat:30.6318 },
    weather:{ live:'阴', temp:11, humidity:76, wind:'东北风2级', tip:'气温温和微阴，适合早晚短程散步。' },
    hospitals:[
      { name:'四川大学华西医院(本部三甲)', level:'三甲综合', driveMin:6.0, driveM:1780 },
      { name:'成都市第一人民医院', level:'三甲综合', driveMin:10.0, driveM:4850 }
    ],
    routes:[
      {
        id:'cd1-m1', category:'fresh_market', name:'玉林综合农贸市场', meters:260, stdSec:210,
        loc:{ lng:104.0689, lat:30.6326 },
        steps:[
          { instruction:'沿玉林东路树荫步道向东平缓步行260米到达市场', road:'玉林东路', distance:260 }
        ]
      },
      {
        id:'cd1-p1', category:'pharmacy', name:'太极大药房(玉林24h店)', meters:245, stdSec:195,
        loc:{ lng:104.0649, lat:30.6309 },
        steps:[
          { instruction:'沿玉林中路人行道向西南步行245米到达药房', road:'玉林中路', distance:245 }
        ]
      },
      {
        id:'cd1-c1', category:'community_clinic', name:'武侯区玉林社区卫生服务中心', meters:440, stdSec:350,
        loc:{ lng:104.0661, lat:30.6352 },
        steps:[
          { instruction:'沿玉林北街平路向北步行440米到达社区医院', road:'玉林北街', distance:440 }
        ]
      },
      {
        id:'cd1-pk1', category:'park', name:'玉林小游园绿地', meters:375, stdSec:300,
        loc:{ lng:104.0638, lat:30.6331 },
        steps:[
          { instruction:'沿玉林四巷慢行街区步行375米到达小游园', road:'玉林四巷', distance:375 }
        ]
      }
    ]
  }
];

const CHECKLIST_DEF = [
  { id:'entrance', q:'从小区门口到家门能全程不爬台阶吗？', why:'试走坡道，检查门槛、电梯门宽和轿厢空间。' },
  { id:'crossing', q:'沿途路口与红绿灯时长够老人过街吗？', why:'确认路缘石高度、非机动车占道及有无电梯替代天桥。' },
  { id:'vehicle',  q:'楼栋入口容易找，车辆能顺畅靠近吗？', why:'核实消防通道及接送停车位置，遇急症请拨 120。' },
  { id:'rest',     q:'买菜、取药沿途有可歇脚座椅和遮雨处吗？', why:'观察阴凉处长椅间隔与无障碍公厕位置。' },
  { id:'night',    q:'夜间照明足够清晰、家里开窗安静吗？', why:'晚上再走一趟，听周边交通与商铺声响。' }
];

// ===== 3. 精确计算函数 (源自 barrierParser.ts & scoring.ts) =====
function fmtMin(raw) {
  const r = Math.round(raw * 10) / 10;
  return raw > 15 && r <= 15 ? 15.1 : r;
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function getPreset(id) {
  return PRESETS.find(p => p.id === id) || PRESETS[0];
}
function getEffectiveSpeed() {
  return state.customSpeed || PERSONAS[state.persona].speed;
}
function getPersona() {
  return PERSONAS[state.persona];
}
function parseStepBarriers(step, persona) {
  const txt = `${step.instruction || ''} ${step.assist || ''}`
    .replace(/(?:无需|不用|避开|绕开|不走|没有|没|无)(?:经过|通过|走|一座|一处|任何)?(?:人行天桥|天桥|地下通道|地道|台阶|楼梯|阶梯|陡坡)/g, '')
    .replace(/天桥(?:路|街|区|站|东里|南里)/g, '');
  const road = step.road || '';
  const list = [];
  if (/天桥|过街桥|人行桥/.test(txt)) {
    list.push({ type:'overpass', label:'人行天桥', penalty:persona.overpass });
  }
  if (/地下通道|地道|下穿/.test(txt)) {
    list.push({ type:'underpass', label:'地下通道', penalty:persona.underpass });
  }
  const stairTxt = txt.replace(/(?:天桥|过街桥|地下通道|地道)(?:上|下)?(?:自带|附带|有|的)?(?:楼梯|台阶|阶梯)/g, '');
  if (/楼梯|台阶|阶梯|陡坡/.test(stairTxt)) {
    list.push({ type:'stairs', label:'台阶/陡坡', penalty:persona.stairs });
  }
  if (!list.some(b => b.type==='overpass' || b.type==='underpass') && /穿过马路|过马路|斑马线|人行横道|过街|横穿/.test(txt)) {
    const isArterial = /大道|快速路|高架|环路|主干道/.test(road) || /大道|主干道/.test(txt);
    list.push({
      type: isArterial ? 'arterial_crossing' : 'crossing',
      label: isArterial ? '主干道过街' : '普通过街',
      penalty: isArterial ? 2.2 : 0.8
    });
  }
  if (/环岛|立交|调头/.test(txt)) {
    list.push({ type:'complex', label:'复杂路口', penalty:1.8 });
  }
  return list;
}

function getRouteLog(presetId, routeId) {
  return state.logs[`${presetId}::${routeId}`] || null;
}

function calcRoute(preset, route, restOverride) {
  const persona = getPersona();
  const speed = getEffectiveSpeed();
  const restMin = restOverride !== undefined ? restOverride : (state.rest3 ? 3 : 0);
  const barriers = [];
  route.steps.forEach((st, idx) => {
    const bs = parseStepBarriers(st, persona);
    bs.forEach(b => {
      if (['overpass','underpass','stairs'].includes(b.type)) {
        const prevHad = idx > 0 && parseStepBarriers(route.steps[idx - 1], persona).some(pb => pb.type === b.type);
        if (prevHad) return;
      }
      barriers.push(b);
    });
  });
  const barrierMinutes = barriers.reduce((s, b) => s + b.penalty, 0);
  const walkMinutes = route.meters / speed / 60;
  const totalRaw = walkMinutes + barrierMinutes + restMin;
  const totalMin = fmtMin(totalRaw);
  const hasHighDiff = barriers.some(b => b.type==='overpass' || b.type==='underpass' || b.type==='stairs');
  const needsLift = !!(persona.wheelchairBlock && hasHighDiff);
  const log = getRouteLog(preset.id, route.id);
  const isBlocked = log && log.status === 'blocked';
  const within15 = !isBlocked && !needsLift && totalRaw <= 15;
  return {
    route, barriers, hasHighDiff, needsLift, isBlocked, log,
    walkMin: Math.round(walkMinutes * 10) / 10,
    barrierMin: Math.round(barrierMinutes * 10) / 10,
    restMin,
    totalRaw, totalMin, within15
  };
}

function calcPresetSummary(preset, restOverride) {
  const items = preset.routes.map(r => calcRoute(preset, r, restOverride));
  const reached = items.filter(i => i.within15);
  const blocked = items.filter(i => i.isBlocked);
  const verify = items.filter(i => i.needsLift);
  const bestHosp = [...preset.hospitals].sort((a,b) => a.driveMin - b.driveMin)[0];
  return { items, reached, blocked, verify, bestHosp, totalRoutes: items.length };
}

function getBlockedAlerts(preset) {
  return preset.routes
    .map(r => ({ route:r, log:getRouteLog(preset.id, r.id) }))
    .filter(x => x.log && x.log.status === 'blocked');
}

// ===== 4. 统一共享状态 =====
const STORAGE_KEY = 'silver_fused_proto_v1';
const defaultState = {
  onboarding: true,
  mode: 'B',          // 'B' 标准地图版 | 'C' 长辈极简版
  tab: 'home',        // 'home' | 'compare' | 'check'
  coachStep: 0,       // 0 关闭 | 1 | 2 | 3
  elderTipClosed: false,
  presetId: 'hz-cuiyuan',
  compareA: 'hz-cuiyuan',
  compareB: 'bj-wangjing',
  persona: 'slow_cane',
  customSpeed: null,  // null 表示使用画像默认步速
  speedPanelOpen: false,
  rest3: false,
  drawerExpanded: false,
  selectedRouteId: 'hz1-c1',
  modal: null,        // null | 'search' | 'detail' | 'share' | 'assistant' | 'calc'
  detailRouteId: null,
  detailRest: 0,
  detailLogMode: null, // null | 'pass' | 'blocked'
  searchQuery: '',
  checks: {},         // `${presetId}::${checkId}`: true
  logs: {},           // `${presetId}::${routeId}`: { status, actualMin?, reason?, time }
  chat: [],           // { role:'user'|'bot'|'emergency', html, action? }
  lastChatRoute: null,// { presetId, routeId, catLabel, targetName }
  calc: { meters:450, bridges:1, tunnels:0, stairs:0, crossings:0, rest:3 },
  toast: ''
};

let state = loadState();
let toastTimer = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaultState, ...parsed, modal:null, toast:'', speedPanelOpen:false };
    }
  } catch (e) {}
  return { ...defaultState, chat:[initBotGreeting()] };
}
function saveState() {
  try {
    const toSave = {
      onboarding:state.onboarding, mode:state.mode, tab:state.tab,
      presetId:state.presetId, compareA:state.compareA, compareB:state.compareB,
      persona:state.persona, customSpeed:state.customSpeed, rest3:state.rest3,
      checks:state.checks, logs:state.logs, elderTipClosed:state.elderTipClosed
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch (e) {}
}
function initBotGreeting() {
  return {
    role:'bot',
    html:'您好，我是本机护航助手。可直接问去买菜/社区医院要多久、歇 5 分钟来得及吗，或说「走 450 米，有一座天桥，歇 3 分钟」我帮您算。<strong>突发急症请直接拨打 120。</strong>'
  };
}
function showToast(msg) {
  state.toast = msg;
  render();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = ''; renderToastOnly(); }, 2100);
}
function renderToastOnly() {
  const el = document.getElementById('toastBox');
  if (el) el.remove();
  if (state.toast) {
    const scr = document.getElementById('phoneScreen');
    if (scr) {
      const d = document.createElement('div');
      d.id = 'toastBox';
      d.className = 'toast';
      d.textContent = state.toast;
      scr.appendChild(d);
    }
  }
}

// ===== 5. 内置 SVG 图标 =====
const ICONS = {
  pin: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  map: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3Z"/><path d="M9 3v15M15 6v15"/></svg>',
  compare: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M12 2v20"/></svg>',
  check: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.8-5"/></svg>',
  chat: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z"/></svg>',
  search: '<svg class="ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
  warn: '<svg class="ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v4M12 17h.01"/></svg>',
  share: '<svg class="ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
  chevR: '<svg class="ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>'
};

// ===== 6. 交互式 SVG 空间地图 (方案 B) =====
function buildMapSvg(preset, summary) {
  const W = 332, H = state.drawerExpanded ? 156 : 284;
  const cx = W * 0.5, cy = H * 0.53;
  const speed = getEffectiveSpeed();
  const restMin = state.rest3 ? 3 : 0;
  const effWalkMin = Math.max(2, 15 - restMin);
  const maxRefMeters = 900; // 统一比例尺，切换步速/歇脚时圈明显缩放
  const isochroneMeters = Math.round(speed * effWalkMin * 60);
  const pxPerMeter = (Math.min(W * 0.42, H * 0.40)) / (0.90 * 15 * 60) * 1.18;
  const isoR = Math.max(28, Math.min(Math.min(W, H) * 0.46, isochroneMeters * pxPerMeter));
  const halfR = Math.max(18, isoR * 0.5);

  // 将真实经纬度投影到画布
  const cosLat = Math.cos(preset.origin.lat * Math.PI / 180);
  const proj = loc => {
    const dx = (loc.lng - preset.origin.lng) * 111320 * cosLat;
    const dy = -(loc.lat - preset.origin.lat) * 111320;
    const scale = pxPerMeter * 1.12;
    return {
      x: Math.max(26, Math.min(W - 26, cx + dx * scale)),
      y: Math.max(66, Math.min(H - 36, cy + dy * scale))
    };
  };

  // 背景街区路网（柔和底图纹理）
  let bg = `
    <rect width="${W}" height="${H}" fill="#EAEFE8"/>
    <path d="M0 ${H*0.28} L${W} ${H*0.33} M0 ${H*0.68} L${W} ${H*0.62} M${W*0.22} 0 L${W*0.26} ${H} M${W*0.76} 0 L${W*0.71} ${H}" stroke="#FFFFFF" stroke-width="5" opacity="0.85"/>
    <path d="M0 ${H*0.48} L${W} ${H*0.46} M${W*0.48} 0 L${W*0.52} ${H}" stroke="#FFFFFF" stroke-width="7.5" opacity="0.92"/>
    <rect x="${W*0.56}" y="${H*0.14}" width="62" height="36" rx="8" fill="#D5E8D4" opacity="0.65"/>
    <rect x="${W*0.08}" y="${H*0.56}" width="52" height="40" rx="8" fill="#D5E8D4" opacity="0.58"/>
    <rect x="${W*0.78}" y="${H*0.64}" width="46" height="32" rx="8" fill="#D4E4EE" opacity="0.5"/>
  `;

  // 等时圈（随步速和歇脚动态变化）
  const isoColor = state.rest3 ? '#C26A14' : '#135D4B';
  const isoFill = state.rest3 ? 'rgba(217,119,6,.08)' : 'rgba(19,93,75,.08)';
  const rings = `
    <circle cx="${cx}" cy="${cy}" r="${isoR.toFixed(1)}" fill="${isoFill}" stroke="${isoColor}" stroke-width="2" stroke-dasharray="6 4"/>
    <circle cx="${cx}" cy="${cy}" r="${halfR.toFixed(1)}" fill="none" stroke="${isoColor}" stroke-width="1" stroke-dasharray="3 4" opacity="0.4"/>
    <rect x="${(cx - 56).toFixed(1)}" y="${Math.max(40, cy - isoR - 18).toFixed(1)}" width="112" height="17" rx="8.5" fill="#FFFFFF" stroke="${isoColor}" stroke-width="1"/>
    <text x="${cx}" y="${Math.max(52, cy - isoR - 6.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${isoColor}">
      15分圈≈${isochroneMeters}m${state.rest3 ? '(已歇3分)' : ''}
    </text>
  `;

  // 选中路线折线与耗时气泡
  const selItem = summary.items.find(i => i.route.id === state.selectedRouteId) || summary.items[0];
  let selLine = '';
  let nodes = '';
  let floatTip = '';

  summary.items.forEach(item => {
    const r = item.route;
    const cm = CAT_META[r.category];
    const p = proj(r.loc);
    const isSel = selItem && selItem.route.id === r.id;
    const midX = (cx + p.x) / 2 + (p.y - cy) * 0.14;
    const midY = (cy + p.y) / 2 - (p.x - cx) * 0.14;
    if (isSel) {
      const strokeC = item.isBlocked ? '#B91C1C' : (item.within15 ? cm.color : '#B45309');
      selLine = `
        <path d="M${cx.toFixed(1)} ${cy.toFixed(1)} Q${midX.toFixed(1)} ${midY.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}"
          fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity="0.9"/>
        <path d="M${cx.toFixed(1)} ${cy.toFixed(1)} Q${midX.toFixed(1)} ${midY.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}"
          fill="none" stroke="${strokeC}" stroke-width="3.6" stroke-linecap="round" ${item.within15 ? '' : 'stroke-dasharray="6 4"'}/>
      `;
      if (item.barriers.length) {
        const hasHi = item.hasHighDiff;
        floatTip += `
          <g transform="translate(${midX.toFixed(1)},${midY.toFixed(1)})">
            <circle r="8.5" fill="${hasHi ? '#B91C1C' : '#B45309'}" stroke="#fff" stroke-width="1.5"/>
            <text y="3.5" text-anchor="middle" font-size="9" font-weight="900" fill="#fff">!</text>
          </g>`;
      }
      if (!state.drawerExpanded) {
        const label = item.isBlocked ? '已记走不通' : (item.needsLift ? '先核实电梯' : `${cm.label} ${item.totalMin}分`);
        const bw = label.length * 10 + 16;
        const bx = Math.max(8, Math.min(W - bw - 8, p.x - bw / 2));
        const by = p.y - 34 < 66 ? p.y + 18 : p.y - 34;
        floatTip += `
          <g data-action="open-detail" data-route-id="${r.id}" style="cursor:pointer">
            <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="20" rx="10" fill="#182B25" opacity="0.95"/>
            <text x="${(bx + bw/2).toFixed(1)}" y="${(by + 13.5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">${escapeHtml(label)}</text>
          </g>`;
      }
    }
    const dotC = item.isBlocked ? '#B91C1C' : (item.needsLift ? '#B45309' : (item.within15 ? cm.color : '#9A6324'));
    nodes += `
      <g data-action="select-map-route" data-route-id="${r.id}" style="cursor:pointer" role="button" aria-label="${escapeHtml(cm.label)}">
        ${isSel ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="17" fill="${dotC}" opacity="0.18"/>` : ''}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isSel ? 12.5 : 10.5}" fill="${dotC}" stroke="#FFFFFF" stroke-width="2.2"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y + 3.8).toFixed(1)}" text-anchor="middle" font-size="${isSel ? 10.5 : 9.5}" font-weight="800" fill="#FFFFFF">${cm.glyph}</text>
      </g>`;
  });

  const originPin = `
    <g>
      <circle cx="${cx}" cy="${cy}" r="11" fill="#135D4B" opacity="0.2"/>
      <circle cx="${cx}" cy="${cy}" r="6.5" fill="#135D4B" stroke="#FFFFFF" stroke-width="2.2"/>
      <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1E2421">起点</text>
    </g>`;

  return `<svg class="map-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${bg}${rings}${selLine}${nodes}${originPin}${floatTip}</svg>`;
}

// ===== 7. 视图渲染：引导 + 模式B + 模式C + 对比 + 核查 =====
function renderOnboarding() {
  return `
    <div class="onboarding" role="dialog" aria-label="选择使用模式">
      <div class="ob-head">
        <div class="ob-badge">银龄生活圈</div>
        <h1 class="ob-title">15 分钟，能走到哪儿？</h1>
        <p class="ob-sub">选一种更顺手的界面，随时可一键切换</p>
      </div>
      <div class="ob-cards">
        <button class="ob-card" data-action="start-mode" data-mode="B">
          <div class="ob-card-top">
            <div class="ob-emoji">🏡</div>
            <div>
              <div class="ob-card-title">标准地图版</div>
              <div class="ob-card-tag">替父母看房 · 会玩手机的家人</div>
            </div>
          </div>
          <p class="ob-card-desc">看 15 分钟步行圈与路线高亮，支持微调步速、两地对比，并生成大字卡发家庭群。</p>
          <span class="ob-card-cta">开始使用地图版</span>
        </button>

        <button class="ob-card elder-card" data-action="start-mode" data-mode="C">
          <div class="ob-card-top">
            <div class="ob-emoji">🧓</div>
            <div>
              <div class="ob-card-title">长辈极简版</div>
              <div class="ob-card-tag">长辈自己查出门 · 大字更清楚</div>
            </div>
          </div>
          <p class="ob-card-desc">自动大字高对比，一句大白话看清买菜和门诊要走多久，点一下就能直接问助手。</p>
          <span class="ob-card-cta">开启长辈大字版</span>
        </button>
      </div>
      <div class="ob-foot">仅查公共小区名，不填门牌、年龄或病历；遇急症请直接拨打 <strong>120</strong>。</div>
      <button class="ob-skip" data-action="skip-onboarding">先跳过引导，直接看看</button>
    </div>`;
}

function renderCoachBubble() {
  if (state.onboarding || state.mode !== 'B' || state.tab !== 'home' || !state.coachStep) return '';
  if (state.coachStep === 1) {
    return `
      <div class="coach-card pos-top" role="status">
        <div class="coach-step">轻引导 1 / 3 · 看地图等时圈</div>
        <div>虚线圈是按您当前步速画出的 <strong>15 分钟步行圈</strong>；点地图圆点或下方列表就能切换高亮路线。</div>
        <div class="coach-actions">
          <button class="coach-btn ghost" data-action="coach-skip">跳过</button>
          <button class="coach-btn primary" data-action="coach-next">下一步</button>
        </div>
      </div>`;
  }
  if (state.coachStep === 2) {
    return `
      <div class="coach-card pos-mid" role="status">
        <div class="coach-step">轻引导 2 / 3 · 试试路上歇脚</div>
        <div>点「试一下」会自动开启 <strong>+ 歇 3 分钟</strong>，看看等时圈缩小、社区医疗从 14.1 分变成 17.1 分超时！</div>
        <div class="coach-actions">
          <button class="coach-btn ghost" data-action="coach-skip">跳过</button>
          <button class="coach-btn primary" data-action="coach-try-rest">试一下 +歇3分</button>
        </div>
      </div>`;
  }
  return `
    <div class="coach-card pos-right" role="status">
      <div class="coach-step">轻引导 3 / 3 · 随时切模式 / 换小区</div>
      <div>点右上角「<strong>切长辈版</strong>」可一键给父母看超大字卡；点左上角搜索框可换小区或手算路线。</div>
      <div class="coach-actions">
        <button class="coach-btn primary" data-action="coach-skip">我知道了</button>
      </div>
    </div>`;
}

function renderModeBHome(preset, summary) {
  const persona = getPersona();
  const effSpeed = getEffectiveSpeed();
  const sec100m = Math.round(100 / effSpeed);
  const blocked = getBlockedAlerts(preset);

  const alertHtml = blocked.length ? `
    <div class="alert-banner">
      <span>${ICONS.warn}</span>
      <div><strong>${escapeHtml(blocked.map(b => CAT_META[b.route.category].label).join('、'))}已记「未走通」</strong>（${escapeHtml(blocked[0].log.reason || '现场障碍')}），不计入可达数。</div>
      <button class="banner-link" data-action="open-detail" data-route-id="${blocked[0].route.id}">查看</button>
    </div>` : '';

  const rowsHtml = summary.items.map(item => {
    const r = item.route;
    const cm = CAT_META[r.category];
    const isSel = r.id === state.selectedRouteId;
    const statusTag = item.isBlocked
      ? `<span class="tag tag-danger">⚠️ 已记未走通</span>`
      : item.needsLift
        ? `<span class="tag tag-warn">需核实电梯/坡道</span>`
        : item.within15
          ? `<span class="tag tag-ok">15分内可达</span>`
          : `<span class="tag tag-warn">超出15分钟</span>`;
    const barrierTag = item.hasHighDiff
      ? `<span class="tag tag-warn">${escapeHtml(item.barriers.find(b => ['overpass','underpass','stairs'].includes(b.type)).label)}</span>`
      : (item.barriers.length ? `<span class="tag tag-sample">${escapeHtml(item.barriers[0].label)}</span>` : '');
    const logTag = item.log && item.log.status === 'pass'
      ? `<span class="tag tag-info">实走${item.log.actualMin}分</span>` : '';
    const minCls = item.isBlocked ? 'blocked' : (item.within15 ? 'ok' : 'slow');

    return `
      <button class="route-row ${isSel ? 'selected' : ''} ${item.isBlocked ? 'blocked' : ''}"
        data-action="tap-route-row" data-route-id="${r.id}">
        <div class="route-ico" style="background:${cm.bg};color:${cm.color};font-weight:900;">${cm.glyph}</div>
        <div class="route-main">
          <div class="route-name-line">
            <span class="route-cat">${cm.label}</span>
            <span style="font-size:11px;color:var(--ink-3);">${r.meters}m</span>
          </div>
          <div class="route-target">${escapeHtml(r.name)}</div>
          <div class="route-meta">${statusTag}${barrierTag}${logTag}</div>
        </div>
        <div class="route-right">
          <div class="route-min ${minCls}">${item.isBlocked ? '受阻' : `${item.totalMin}分`}</div>
          <div class="route-min-sub">${isSel ? '再点看详情 ›' : (item.restMin ? `含歇${item.restMin}分` : '单程估时')}</div>
        </div>
      </button>`;
  }).join('');

  return `
    <div class="mode-b-wrap">
      <div class="map-pane ${state.drawerExpanded ? 'compact' : ''}">
        ${buildMapSvg(preset, summary)}
        <div class="map-top-bar">
          <button class="search-pill" data-action="open-search" aria-label="搜索或切换小区">
            ${ICONS.search}
            <span class="pill-text">${escapeHtml(preset.shortName)}</span>
            <span class="tag tag-sample">样例</span>
          </button>
          <button class="mode-switch-pill" data-action="switch-mode" data-mode="C">切长辈版</button>
        </div>
        <div class="map-weather">🌤 ${escapeHtml(preset.weather.live)} ${preset.weather.temp}°C · ${escapeHtml(preset.weather.wind)}</div>
        <div class="map-legend">
          <span><i class="dot" style="background:#135D4B"></i> 起点</span>
          <span><i class="dot" style="background:#B45309"></i> 障碍/超时</span>
          <span><i class="dot" style="background:#B91C1C"></i> 受阻</span>
        </div>
        <button class="fab-assistant" data-action="open-assistant">${ICONS.chat}<span>问助手</span></button>
      </div>

      <div class="drawer">
        <button class="drawer-handle-btn" data-action="toggle-drawer" aria-label="展开或收起抽屉">
          <span class="drawer-bar"></span>
        </button>
        <div class="drawer-head">
          <div>
            <div class="drawer-title">15 分钟可达 <span class="num">${summary.reached.length} / ${summary.totalRoutes}</span> 处</div>
            <div class="drawer-sub">最近${summary.bestHosp.level}：普通车程约 <strong>${summary.bestHosp.driveMin} 分钟</strong>（非急救时效）</div>
          </div>
          <button class="drawer-expand-btn" data-action="toggle-drawer">${state.drawerExpanded ? '看大图' : '展开列表'}</button>
        </div>

        <div class="chips-row">
          <button class="chip ${state.rest3 ? 'rest-on' : ''}" data-action="toggle-rest3">${state.rest3 ? '✓ 已歇 3 分钟' : '+ 歇 3 分钟'}</button>
          <button class="chip speed-btn" data-action="toggle-speed-panel">调步速 ${effSpeed.toFixed(2)}m/s</button>
          ${PERSONA_ORDER.map(pid => {
            const p = PERSONAS[pid];
            return `<button class="chip ${state.persona === pid && !state.customSpeed ? 'active' : ''}" data-action="set-persona" data-persona="${pid}">${p.icon} ${p.short}</button>`;
          }).join('')}
        </div>

        ${state.speedPanelOpen ? `
          <div class="speed-panel">
            <div class="speed-panel-top">
              <span>步速微调：<strong>${effSpeed.toFixed(2)} m/s</strong></span>
              <span style="color:var(--brand);">100米约 ${sec100m} 秒</span>
            </div>
            <input type="range" id="speedSlider" min="0.40" max="1.15" step="0.01" value="${effSpeed.toFixed(2)}" />
            <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-3);">
              <span>更慢 0.40</span>
              <button data-action="reset-speed" style="color:var(--brand);font-weight:700;">恢复${persona.name}(${persona.speed})</button>
              <span>较快 1.15</span>
            </div>
          </div>` : ''}

        ${alertHtml}
        <div class="route-list">${rowsHtml}</div>
      </div>
      ${renderCoachBubble()}
    </div>`;
}

function renderModeCHome(preset, summary) {
  const persona = getPersona();
  const blocked = getBlockedAlerts(preset);
  const reachedNames = summary.reached.map(i => CAT_META[i.route.category].label);
  const verdictMain = summary.reached.length
    ? `出门 15 分钟内，<em>${summary.reached.length} 件事</em>能走到：${reachedNames.join('、')}`
    : `按当前走法，暂无 15 分钟内轻松走到的去处`;

  const alertHtml = blocked.length ? `
    <div class="alert-banner elder">
      <span style="font-size:18px;">⚠️</span>
      <div><strong>注意：${escapeHtml(blocked.map(b => CAT_META[b.route.category].elderLabel).join('、'))}暂时走不通</strong><br/>原因：${escapeHtml(blocked[0].log.reason || '现场记录有障碍')}</div>
      <button class="banner-link" style="font-size:14px;" data-action="open-detail" data-route-id="${blocked[0].route.id}">查看</button>
    </div>` : '';

  const tipHtml = !state.elderTipClosed ? `
    <div class="elder-tip">
      <span>💡 点下面任意大块，可看路线和标记「走不通」；数字已按「${persona.name}」估算。</span>
      <button data-action="close-elder-tip" aria-label="关闭提示">×</button>
    </div>` : '';

  const tilesHtml = summary.items.map(item => {
    const r = item.route;
    const cm = CAT_META[r.category];
    const isPark = r.category === 'park';
    const cls = item.isBlocked ? 'blocked' : ((item.needsLift || !item.within15) ? 'warn' : 'ok');
    const humanLabel = item.isBlocked
      ? '⚠️ 走不通'
      : item.needsLift
        ? '先核实电梯'
        : item.within15
          ? '15分内能到'
          : '要多走一会';
    const minText = item.isBlocked ? '暂不通' : `${item.totalMin} 分钟`;

    return `
      <button class="elder-tile ${isPark ? 'wide' : ''} ${cls}" data-action="open-detail" data-route-id="${r.id}">
        <div class="elder-tile-top">
          <span style="width:28px;height:28px;border-radius:9px;background:${cm.bg};color:${cm.color};display:inline-flex;align-items:center;justify-content:center;font-weight:900;">${cm.glyph}</span>
          <span>${cm.elderLabel}</span>
        </div>
        ${isPark ? `<div style="flex:1;min-width:0;"><div class="elder-tile-sub">${escapeHtml(r.name)} · ${r.meters}米</div><div class="elder-tile-label ${cls}">${humanLabel}</div></div><div class="elder-tile-min">${minText}</div>`
        : `<div class="elder-tile-min">${minText}</div><div class="elder-tile-label ${cls}">${humanLabel}</div><div class="elder-tile-sub">${escapeHtml(r.name)}</div>`}
      </button>`;
  }).join('');

  return `
    <div class="mode-c-wrap">
      <div class="elder-top">
        <button class="elder-loc-btn" data-action="open-search">
          <span style="flex:0 0 auto;">📍</span>
          <span>${escapeHtml(preset.shortName)}</span>
          <span style="flex:0 0 auto;font-size:13px;color:var(--ink-3);">▾</span>
        </button>
        <button class="elder-mode-btn" data-action="switch-mode" data-mode="B">🗺️ 地图版</button>
      </div>
      ${alertHtml}
      <div class="elder-scroll">
        <div class="elder-verdict">
          <p class="elder-verdict-text">${verdictMain}</p>
          <div class="elder-verdict-sub">🌤 ${escapeHtml(preset.weather.live)} ${preset.weather.temp}°C · 医院普通车程约 ${summary.bestHosp.driveMin} 分钟（非急救）</div>
          <div class="elder-two-btns">
            <button class="elder-btn persona" data-action="cycle-persona">${persona.icon} 换走法：${persona.short}</button>
            <button class="elder-btn ${state.rest3 ? 'active' : ''}" data-action="toggle-rest3">${state.rest3 ? '✓ 已歇 3 分钟' : '+ 路上歇 3 分钟'}</button>
          </div>
        </div>
        ${tipHtml}
        <div class="elder-grid">${tilesHtml}</div>
        <button class="elder-ask-cta" data-action="open-assistant-hospital">💬 问助手：去医院歇 5 分钟来得及吗？</button>
      </div>
    </div>`;
}

function renderCompareTab() {
  const isC = state.mode === 'C';
  const pA = getPreset(state.compareA);
  const pB = getPreset(state.compareB);
  const sA = calcPresetSummary(pA);
  const sB = calcPresetSummary(pB);
  const bA = getBlockedAlerts(pA);
  const bB = getBlockedAlerts(pB);

  const alertHtml = (bA.length || bB.length) ? `
    <div class="alert-banner ${isC ? 'elder' : ''}">
      <span>${ICONS.warn}</span>
      <div>
        ${bA.length ? `<div><strong>${escapeHtml(pA.shortName)}</strong>：${escapeHtml(bA.map(x => CAT_META[x.route.category].label).join('、'))}已记「未走通」</div>` : ''}
        ${bB.length ? `<div><strong>${escapeHtml(pB.shortName)}</strong>：${escapeHtml(bB.map(x => CAT_META[x.route.category].label).join('、'))}已记「未走通」</div>` : ''}
      </div>
    </div>` : '';

  const opts = selId => PRESETS.map(p => `<option value="${p.id}" ${p.id === selId ? 'selected' : ''}>${escapeHtml(p.shortName)}</option>`).join('');

  const rowsHtml = CAT_ORDER.map(cat => {
    const cm = CAT_META[cat];
    const iA = sA.items.find(i => i.route.category === cat);
    const iB = sB.items.find(i => i.route.category === cat);
    const maxV = Math.max(20, iA ? iA.totalMin : 0, iB ? iB.totalMin : 0);
    const sideHtml = (item, color) => {
      if (!item) return `<div class="cmp-side"><div class="cmp-val">暂无样例路线</div></div>`;
      const pct = Math.min(100, Math.round((item.totalMin / maxV) * 100));
      const fill = item.isBlocked ? '#B91C1C' : (item.within15 ? color : '#B45309');
      const txt = item.isBlocked ? '⚠️ 未走通' : `${item.totalMin}分${item.needsLift ? '(核实电梯)' : ''}`;
      return `<div class="cmp-side">
        <div class="cmp-bar-bg"><div class="cmp-bar-fill" style="width:${item.isBlocked ? 100 : pct}%;background:${fill};"></div></div>
        <div class="cmp-val">${txt} · ${item.route.meters}m</div>
      </div>`;
    };
    const diff = (iA && iB && !iA.isBlocked && !iB.isBlocked)
      ? (() => {
          const d = Math.round((iA.totalMin - iB.totalMin) * 10) / 10;
          if (Math.abs(d) < 0.2) return '耗时接近';
          return d < 0 ? `${pA.shortName}快 ${Math.abs(d)}分` : `${pB.shortName}快 ${Math.abs(d)}分`;
        })()
      : '单侧缺项或受阻';

    return `
      <div class="cmp-row">
        <div class="cmp-row-head"><span>${cm.glyph} ${cm.label}</span><span style="color:var(--brand);font-size:11.5px;">${escapeHtml(diff)}</span></div>
        <div class="cmp-bars">${sideHtml(iA, '#135D4B')}${sideHtml(iB, '#2563EB')}</div>
      </div>`;
  }).join('');

  return `
    <div class="view-scroll">
      <div class="page-pad">
        <div class="card">
          <div class="card-title ${isC ? 'elder' : ''}">
            <span>${isC ? '比一比两个小区' : '两地同条件对比'}</span>
            <button class="tag tag-brand" data-action="switch-mode" data-mode="${isC ? 'B' : 'C'}">${isC ? '地图版' : '长辈版'}</button>
          </div>
          <div class="compare-pickers">
            <select class="pick-select" id="cmpSelectA" aria-label="选择地点A">${opts(state.compareA)}</select>
            <button class="swap-btn" data-action="swap-compare" title="交换两地" aria-label="交换两地">⇄</button>
            <select class="pick-select" id="cmpSelectB" aria-label="选择地点B">${opts(state.compareB)}</select>
          </div>
          <div style="margin-top:8px;font-size:${isC ? '14px' : '11.5px'};color:var(--ink-2);">
            当前口径：${getPersona().name}（${getEffectiveSpeed().toFixed(2)} m/s）${state.rest3 ? ' · 含歇3分钟' : ''}
          </div>
        </div>
        ${alertHtml}
        <div class="card" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:center;">
          <div style="padding:8px;border-radius:12px;background:var(--brand-soft);">
            <div style="font-size:12px;font-weight:700;color:var(--brand);">${escapeHtml(pA.shortName)}</div>
            <div style="font-size:21px;font-weight:900;color:var(--brand);margin:2px 0;">${sA.reached.length}/${sA.totalRoutes}</div>
            <div style="font-size:11px;color:var(--ink-2);">15分可达 · 车程${sA.bestHosp.driveMin}分</div>
          </div>
          <div style="padding:8px;border-radius:12px;background:var(--info-soft);">
            <div style="font-size:12px;font-weight:700;color:var(--info);">${escapeHtml(pB.shortName)}</div>
            <div style="font-size:21px;font-weight:900;color:var(--info);margin:2px 0;">${sB.reached.length}/${sB.totalRoutes}</div>
            <div style="font-size:11px;color:var(--ink-2);">15分可达 · 车程${sB.bestHosp.driveMin}分</div>
          </div>
        </div>
        <div class="card">${rowsHtml}</div>
        <button class="btn-primary" data-action="open-share">${ICONS.share}<span>生成大字对比/出行分享卡</span></button>
      </div>
    </div>`;
}

function renderCheckTab(preset) {
  const isC = state.mode === 'C';
  const doneCount = CHECKLIST_DEF.filter(c => state.checks[`${preset.id}::${c.id}`]).length;
  const presetLogs = Object.entries(state.logs)
    .filter(([k]) => k.startsWith(`${preset.id}::`))
    .map(([k, v]) => {
      const routeId = k.split('::')[1];
      const route = preset.routes.find(r => r.id === routeId);
      return { key:k, route, log:v };
    });

  return `
    <div class="view-scroll">
      <div class="page-pad">
        <div class="card">
          <div class="card-title ${isC ? 'elder' : ''}">
            <span>现场核查 · ${escapeHtml(preset.shortName)}</span>
            <span class="tag tag-brand">已查 ${doneCount}/${CHECKLIST_DEF.length}</span>
          </div>
          <div style="font-size:12px;color:var(--ink-2);margin-bottom:4px;">地图未提示台阶 ≠ 确认无障碍，请实地勾选 5 项要点：</div>
          ${CHECKLIST_DEF.map(c => {
            const done = !!state.checks[`${preset.id}::${c.id}`];
            return `
              <button class="check-item ${done ? 'done' : ''}" data-action="toggle-check" data-check-id="${c.id}">
                <span class="check-box">${done ? '✓' : ''}</span>
                <div>
                  <div class="check-q" style="${isC ? 'font-size:15.5px;' : ''}">${escapeHtml(c.q)}</div>
                  <div class="check-why">${escapeHtml(c.why)}</div>
                </div>
              </button>`;
          }).join('')}
        </div>

        <div class="card">
          <div class="card-title ${isC ? 'elder' : ''}">
            <span>已记实走 / 未走通记录</span>
            ${presetLogs.length ? `<button class="tag tag-danger" data-action="clear-logs">清空</button>` : ''}
          </div>
          ${presetLogs.length ? `<div style="display:flex;flex-direction:column;gap:7px;">
            ${presetLogs.map(({ key, route, log }) => `
              <div class="log-item ${log.status === 'blocked' ? 'blocked' : ''}">
                <div>
                  <div style="font-size:13px;font-weight:800;">${log.status === 'blocked' ? '⚠️ 未走通' : '✓ 能走通'} · ${route ? CAT_META[route.category].label : '路线'}</div>
                  <div style="font-size:11.5px;color:var(--ink-2);">${route ? escapeHtml(route.name) : ''} · ${log.status === 'blocked' ? escapeHtml(log.reason || '现场障碍') : `实走 ${log.actualMin} 分钟`}</div>
                </div>
                <button class="log-del" data-action="del-log" data-log-key="${escapeHtml(key)}">删除</button>
              </div>`).join('')}
          </div>` : `<div style="font-size:12.5px;color:var(--ink-3);padding:6px 0;">暂无记录。点首页任意路线详情即可记录实走时间或标记走不通。</div>`}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn-secondary" data-action="open-calc">🧮 路线手算器</button>
          <button class="btn-secondary" data-action="reopen-onboarding">🔄 重看引导</button>
        </div>
      </div>
    </div>`;
}

// ===== 8. 弹窗渲染（换小区 / 路线详情 / 大字分享卡 / 手算器 / 护航助手） =====
function renderModal(preset) {
  if (!state.modal) return '';
  if (state.modal === 'search') return renderSearchModal(preset);
  if (state.modal === 'detail') return renderDetailModal(preset);
  if (state.modal === 'share') return renderShareModal(preset);
  if (state.modal === 'calc') return renderCalcModal();
  if (state.modal === 'assistant') return renderAssistantModal(preset);
  return '';
}

function renderSearchModal(preset) {
  const q = state.searchQuery.trim().toLowerCase();
  const matched = PRESETS.filter(p => !q || `${p.name} ${p.city} ${p.district} ${p.address} ${p.desc}`.toLowerCase().includes(q));
  return `
    <div class="sheet-backdrop" data-action="close-modal-bg">
      <div class="sheet" role="dialog" aria-label="切换小区">
        <div class="sheet-head">
          <div class="sheet-title">搜索 / 切换小区</div>
          <button class="sheet-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="sheet-body">
          <input class="field-input" id="searchInput" type="search" placeholder="搜小区名，如：翠苑、望京、玉林、良渚" value="${escapeHtml(state.searchQuery)}" />
          ${matched.length ? matched.map(p => {
            const s = calcPresetSummary(p);
            const active = p.id === preset.id;
            return `
              <button class="route-row ${active ? 'selected' : ''}" data-action="pick-preset" data-preset-id="${p.id}">
                <div class="route-main">
                  <div class="route-name-line">
                    <span class="route-cat">${escapeHtml(p.name)}</span>
                    <span class="tag tag-sample">${escapeHtml(p.city)}</span>
                    ${active ? '<span class="tag tag-brand">当前</span>' : ''}
                  </div>
                  <div class="route-target">${escapeHtml(p.desc)}</div>
                </div>
                <div class="route-right">
                  <div class="route-min ok">${s.reached.length}/${s.totalRoutes}</div>
                  <div class="route-min-sub">15分可达</div>
                </div>
              </button>`;
          }).join('') : `
            <div class="card" style="background:var(--warn-soft);border-color:var(--warn-line);">
              <div style="font-size:14px;font-weight:800;color:var(--warn);margin-bottom:4px;">未收录「${escapeHtml(state.searchQuery)}」</div>
              <div style="font-size:12.5px;color:var(--ink-2);line-height:1.45;margin-bottom:10px;">暂不拿其他样例小区冒充，也不给综合分。您可以直接用「路线手算器」按实际米数和障碍估算。</div>
              <button class="btn-primary" data-action="open-calc">打开路线手算器</button>
            </div>`}
          <button class="btn-secondary" data-action="open-calc">🧮 输入任意距离 / 天桥手算</button>
        </div>
      </div>
    </div>`;
}

function renderDetailModal(preset) {
  const route = preset.routes.find(r => r.id === state.detailRouteId) || preset.routes[0];
  const item = calcRoute(preset, route, state.detailRest);
  const cm = CAT_META[route.category];
  const statusBadge = item.isBlocked
    ? `<span class="tag tag-danger">⚠️ 已记未走通</span>`
    : item.needsLift
      ? `<span class="tag tag-warn">需核实电梯/坡道</span>`
      : item.within15
        ? `<span class="tag tag-ok">15分内可达</span>`
        : `<span class="tag tag-warn">超出15分钟</span>`;

  return `
    <div class="sheet-backdrop" data-action="close-modal-bg">
      <div class="sheet" role="dialog" aria-label="路线详情">
        <div class="sheet-head">
          <div class="sheet-title">${cm.label} · ${escapeHtml(route.name)}</div>
          <button class="sheet-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="sheet-body">
          <div class="card" style="background:${item.isBlocked ? '#FFF5F5' : 'var(--bg)'};border-color:${item.isBlocked ? 'var(--danger-line)' : 'var(--line)'};">
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
              <div>
                <div style="font-size:26px;font-weight:900;color:${item.isBlocked ? 'var(--danger)' : (item.within15 ? 'var(--brand)' : 'var(--warn)')};line-height:1.1;">
                  ${item.isBlocked ? '已标记走不通' : `${item.totalMin} 分钟`}
                </div>
                <div style="font-size:12px;color:var(--ink-2);margin-top:3px;">
                  步行 ${item.walkMin}分 + 障碍加时 ${item.barrierMin}分 + 歇脚 ${item.restMin}分 · 共 ${route.meters}米
                </div>
              </div>
              ${statusBadge}
            </div>
            ${item.isBlocked ? `<div style="margin-top:7px;font-size:12px;color:var(--danger);font-weight:700;">现场记录原因：${escapeHtml(item.log.reason || '障碍受阻')}（该路线已从首页可达数剔除）</div>` : ''}
            ${item.log && item.log.status === 'pass' ? `<div style="margin-top:7px;font-size:12px;color:var(--info);font-weight:700;">已记录实走：${item.log.actualMin} 分钟（能走通）</div>` : ''}
          </div>

          <div>
            <div class="field-label">路上歇脚试算（实时重算）</div>
            <div class="rest-bar">
              <button class="rest-pill ${state.detailRest === 0 ? 'active' : ''}" data-action="set-detail-rest" data-rest="0">不歇脚</button>
              <button class="rest-pill ${state.detailRest === 3 ? 'active' : ''}" data-action="set-detail-rest" data-rest="3">歇 3 分钟</button>
              <button class="rest-pill ${state.detailRest === 5 ? 'active' : ''}" data-action="set-detail-rest" data-rest="5">歇 5 分钟</button>
              <button class="rest-step" data-action="adj-detail-rest" data-delta="-1" aria-label="减少1分钟">−</button>
              <span style="font-size:13px;font-weight:800;min-width:34px;text-align:center;">${state.detailRest}分</span>
              <button class="rest-step" data-action="adj-detail-rest" data-delta="1" aria-label="增加1分钟">+</button>
            </div>
          </div>

          <div>
            <div class="field-label">分段步骤与障碍提示</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${route.steps.map((s, idx) => {
                const bs = parseStepBarriers(s, getPersona());
                return `<div class="step-card">
                  <strong>${idx + 1}.</strong> ${escapeHtml(s.instruction)}
                  ${bs.length ? `<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;">${bs.map(b => `<span class="tag tag-warn">${escapeHtml(b.label)} +${b.penalty}分</span>`).join('')}</div>` : ''}
                </div>`;
              }).join('')}
            </div>
            <div style="font-size:11.5px;color:var(--ink-3);margin-top:6px;">⚠️ 提示：地图未提示台阶 ≠ 确认无障碍，请首次出门时留意路缘与坡道。</div>
          </div>

          <div>
            <div class="field-label">现场快捷记录（同步首页告警、对比与助手）</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button class="btn-secondary" data-action="open-log-form" data-log-mode="pass">✓ 记能走通</button>
              <button class="btn-danger-outline" data-action="open-log-form" data-log-mode="blocked">⚠️ 标记走不通</button>
            </div>
            ${state.detailLogMode === 'pass' ? `
              <div class="card" style="margin-top:8px;background:var(--ok-soft);border-color:#B5DEC8;">
                <label class="field-label">实际走了多少分钟？</label>
                <div style="display:flex;gap:6px;">
                  <input class="field-input" id="logPassMin" type="number" min="1" max="120" value="${Math.round(item.totalMin)}" />
                  <button class="btn-primary" style="width:96px;flex-shrink:0;" data-action="save-log-pass" data-route-id="${route.id}">保存</button>
                </div>
              </div>` : ''}
            ${state.detailLogMode === 'blocked' ? `
              <div class="card" style="margin-top:8px;background:var(--danger-soft);border-color:var(--danger-line);">
                <label class="field-label">记录障碍原因（同步告警）</label>
                <input class="field-input" id="logBlockReason" type="text" placeholder="如：施工封闭 / 无电梯天桥 / 台阶过高" value="台阶过高且无坡道/电梯" />
                <button class="btn-primary" style="background:var(--danger);margin-top:8px;" data-action="save-log-blocked" data-route-id="${route.id}">确认标记走不通</button>
              </div>` : ''}
          </div>

          <button class="btn-primary" data-action="open-share">${ICONS.share}<span>生成大字分享卡（发家人群）</span></button>
        </div>
      </div>
    </div>`;
}

function renderShareModal(preset) {
  const sNoRest = calcPresetSummary(preset, 0);
  const sRest3 = calcPresetSummary(preset, 3);
  const blocked = getBlockedAlerts(preset);
  return `
    <div class="sheet-backdrop" data-action="close-modal-bg">
      <div class="sheet" role="dialog" aria-label="大字分享卡">
        <div class="sheet-head">
          <div class="sheet-title">家人大字分享卡（可截图）</div>
          <button class="sheet-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="sheet-body">
          <div class="share-poster">
            <div class="share-poster-head">
              <div class="share-poster-loc">${escapeHtml(preset.name)}</div>
              <div class="share-poster-meta">口径：${getPersona().name}（${getEffectiveSpeed().toFixed(2)} m/s）· 来源：预设样例</div>
            </div>
            <div style="display:flex;align-items:baseline;justify-content:space-between;">
              <div>
                <div style="font-size:12px;color:var(--ink-2);font-weight:700;">不歇脚 15 分钟可达</div>
                <div class="share-poster-num">${sNoRest.reached.length} / ${sNoRest.totalRoutes} 处</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:12px;color:var(--warn);font-weight:700;">歇 3 分钟后可达</div>
                <div style="font-size:21px;font-weight:900;color:var(--warn);">${sRest3.reached.length} / ${sRest3.totalRoutes} 处</div>
              </div>
            </div>
            ${sNoRest.items.map(i => `
              <div class="share-poster-row">
                <span>${CAT_META[i.route.category].label}</span>
                <span style="color:${i.isBlocked ? 'var(--danger)' : (i.within15 ? 'var(--brand)' : 'var(--warn)')};">
                  ${i.isBlocked ? '⚠️ 未走通' : `${i.totalMin}分${i.needsLift ? '(核实电梯)' : ''}`}
                </span>
              </div>`).join('')}
            ${blocked.length ? `<div style="background:var(--danger-soft);border:1px solid var(--danger-line);border-radius:10px;padding:7px 9px;font-size:12.5px;color:var(--danger);font-weight:700;">⚠️ 未走通提醒：${escapeHtml(blocked.map(b => `${CAT_META[b.route.category].label}(${b.log.reason || '障碍'})`).join('、'))}</div>` : ''}
            <div style="font-size:11px;color:var(--ink-3);">医院普通车程约 ${sNoRest.bestHosp.driveMin} 分钟（非急救时效）。遇急症请立即拨打 120。</div>
          </div>
          <button class="btn-primary" data-action="copy-share-text">一键复制大字群消息文字</button>
        </div>
      </div>
    </div>`;
}

function renderCalcModal() {
  const c = state.calc;
  const p = getPersona();
  const speed = getEffectiveSpeed();
  const walk = c.meters / speed / 60;
  const extra = c.bridges * p.overpass + c.tunnels * p.underpass + c.stairs * p.stairs + c.crossings * 0.8;
  const totalRaw = walk + extra + c.rest;
  const total = fmtMin(totalRaw);
  const verify = p.wheelchairBlock && (c.bridges + c.tunnels + c.stairs > 0);
  const within = !verify && totalRaw <= 15;

  return `
    <div class="sheet-backdrop" data-action="close-modal-bg">
      <div class="sheet" role="dialog" aria-label="路线手算器">
        <div class="sheet-head">
          <div class="sheet-title">🧮 路线手算器（兜底估算）</div>
          <button class="sheet-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="sheet-body">
          <div class="card" style="background:${within ? 'var(--ok-soft)' : 'var(--warn-soft)'};border-color:${within ? '#B4DEC7' : 'var(--warn-line)'};text-align:center;">
            <div style="font-size:12px;color:var(--ink-2);font-weight:700;">按 ${p.name}（${speed.toFixed(2)} m/s）单程估算</div>
            <div style="font-size:30px;font-weight:900;color:${within ? 'var(--brand)' : 'var(--warn)'};margin:3px 0;">${total} 分钟</div>
            <div style="font-size:12.5px;font-weight:700;color:var(--ink-2);">
              ${verify ? '含高差设施：请先核实电梯/坡道' : (within ? '✓ 估计 15 分钟内可达' : '超出 15 分钟舒适圈')}
            </div>
            <div style="font-size:11px;color:var(--ink-3);margin-top:3px;">步行 ${walk.toFixed(1)}分 + 障碍 ${extra.toFixed(1)}分 + 歇脚 ${c.rest}分</div>
          </div>
          <div class="field-row">
            <div><label class="field-label">步行距离（米）</label><input class="field-input" data-calc="meters" type="number" min="50" max="5000" step="10" value="${c.meters}" /></div>
            <div><label class="field-label">中途歇脚（分钟）</label><input class="field-input" data-calc="rest" type="number" min="0" max="60" value="${c.rest}" /></div>
          </div>
          <div class="field-row">
            <div><label class="field-label">人行天桥（处）</label><input class="field-input" data-calc="bridges" type="number" min="0" max="10" value="${c.bridges}" /></div>
            <div><label class="field-label">地下通道（处）</label><input class="field-input" data-calc="tunnels" type="number" min="0" max="10" value="${c.tunnels}" /></div>
          </div>
          <div class="field-row">
            <div><label class="field-label">独立台阶/陡坡（处）</label><input class="field-input" data-calc="stairs" type="number" min="0" max="10" value="${c.stairs}" /></div>
            <div><label class="field-label">普通过街路口（处）</label><input class="field-input" data-calc="crossings" type="number" min="0" max="10" value="${c.crossings}" /></div>
          </div>
        </div>
      </div>
    </div>`;
}

function renderAssistantModal(preset) {
  const quickQs = [
    '去社区医院要多久？',
    '路上歇 5 分钟呢？',
    '对比这两个小区',
    '突然胸痛能走着去医院吗？'
  ];
  return `
    <div class="sheet-backdrop" data-action="close-modal-bg">
      <div class="sheet" role="dialog" aria-label="护航助手" style="height:84%;">
        <div class="sheet-head">
          <div class="sheet-title">💬 本机护航助手（${escapeHtml(preset.shortName)}）</div>
          <button class="sheet-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="sheet-body" id="chatBody">
          <div class="chips-row" style="padding:0;">
            ${quickQs.map(q => `<button class="chip" data-action="ask-quick" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join('')}
          </div>
          <div class="chat-list">
            ${state.chat.map(m => `
              <div class="bubble ${m.role}">
                ${m.html}
                ${m.role === 'emergency' ? `<a class="emergency-call" href="tel:120">📞 立即拨打 120 急救</a>` : ''}
                ${m.action ? `<button class="chip active" style="margin-top:7px;" data-action="open-detail-rest" data-route-id="${m.action.routeId}" data-rest="${m.action.rest}">${escapeHtml(m.action.label)}</button>` : ''}
              </div>`).join('')}
          </div>
        </div>
        <form class="chat-input-row" id="chatForm" style="padding:8px 12px 10px;">
          <input class="field-input" id="chatInput" type="text" placeholder="试试：走450米，有一座天桥，歇3分钟" />
          <button type="submit" class="btn-primary" style="width:68px;min-height:40px;flex-shrink:0;">发送</button>
        </form>
      </div>
    </div>`;
}

// ===== 9. 护航助手规则引擎（120守卫 / 连续追问 / 否定句手算） =====
function parseCnNum(s) {
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const map = { '零':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'半':0.5 };
  if (map[s] !== undefined) return map[s];
  if (s === '半小时') return 30;
  return null;
}
function handleAssistantQuery(rawQ) {
  const q = String(rawQ || '').trim();
  if (!q) return;
  state.chat.push({ role:'user', html:escapeHtml(q) });

  // 1) 急症 120 守卫（最高优先级，绝不给步行建议）
  if (/胸痛|胸闷|心绞痛|呼吸困难|喘不过气|晕倒|昏迷|噎住|中风|口歪眼斜|大出血|急救|救护车|120/.test(q)) {
    state.chat.push({
      role:'emergency',
      html:'<strong>⚠️ 疑似急症，请勿步行前往！</strong><br/>请立即让患者原地坐下或半卧休息，保持呼吸通畅，马上拨打 <strong>120</strong> 并告知所在小区与楼栋门牌（已收起步行路线按钮）。'
    });
    finishChat();
    return;
  }

  const preset = getPreset(state.presetId);
  const persona = getPersona();
  const speed = getEffectiveSpeed();

  // 2) 口语手算（正确处理「没天桥」「没有台阶」等否定句）
  const distMatch = q.match(/(\d{2,4})\s*米/);
  if (distMatch) {
    const meters = Math.min(20000, Math.max(10, Number(distMatch[1])));
    const cleaned = q
      .replace(/(?:没有|没|无|不走|避开|无需|不用)(?:经过|通过|走|一座|一处|任何)?(?:人行天桥|天桥|地下通道|地道|台阶|楼梯|阶梯|陡坡)/g, '');
    const bridges = /天桥/.test(cleaned) ? 1 : 0;
    const tunnels = /地下通道|地道/.test(cleaned) ? 1 : 0;
    const stairs = /台阶|楼梯|陡坡/.test(cleaned) ? 1 : 0;
    const restM = q.match(/歇\s*(\d+|半|[一二两三四五六七八九十]+)\s*(分钟|分|小时)/);
    let rest = 0;
    if (restM) {
      rest = restM[2] === '小时' ? (restM[1] === '半' ? 30 : (parseCnNum(restM[1]) || 1) * 60) : (parseCnNum(restM[1]) || 0);
    }
    const walk = meters / speed / 60;
    const extra = bridges * persona.overpass + tunnels * persona.underpass + stairs * persona.stairs;
    const total = fmtMin(walk + extra + rest);
    const verify = persona.wheelchairBlock && (bridges + tunnels + stairs > 0);
    const notes = [
      bridges ? `天桥 +${persona.overpass}分` : '',
      tunnels ? `地道 +${persona.underpass}分` : '',
      stairs ? `台阶 +${persona.stairs}分` : '',
      rest ? `歇脚 +${rest}分` : ''
    ].filter(Boolean).join('、') || '无额外障碍加时';
    state.chat.push({
      role:'bot',
      html:`按「<strong>${persona.name}</strong>」（${speed.toFixed(2)} m/s）口语手算：<br/>走 <strong>${meters}米</strong> 约步行 ${walk.toFixed(1)} 分钟（${notes}），单程共约 <strong>${total} 分钟</strong>。${verify ? '<br/>⚠️ 轮椅模式下含高差设施，需先核实电梯或坡道。' : (total <= 15 ? '<br/>✓ 15 分钟内可到。' : '<br/>超出 15 分钟，建议安排歇脚或结伴。')}`
    });
    finishChat();
    return;
  }

  // 3) 对比两地
  if (/对比|比较|哪个好|两个小区/.test(q)) {
    const pA = getPreset(state.compareA), pB = getPreset(state.compareB);
    const sA = calcPresetSummary(pA), sB = calcPresetSummary(pB);
    const warnA = sA.blocked.length ? `（⚠️ ${sA.blocked.map(i => CAT_META[i.route.category].label).join('、')}已记未走通）` : '';
    const warnB = sB.blocked.length ? `（⚠️ ${sB.blocked.map(i => CAT_META[i.route.category].label).join('、')}已记未走通）` : '';
    state.chat.push({
      role:'bot',
      html:`同口径（${persona.name}）对比：<br/>• <strong>${escapeHtml(pA.shortName)}</strong>：15分可达 ${sA.reached.length}/${sA.totalRoutes} 处，医院普通车程 ${sA.bestHosp.driveMin} 分${warnA}<br/>• <strong>${escapeHtml(pB.shortName)}</strong>：15分可达 ${sB.reached.length}/${sB.totalRoutes} 处，医院普通车程 ${sB.bestHosp.driveMin} 分${warnB}`
    });
    finishChat();
    return;
  }

  // 4) 查询具体目的地或连续追问休息分钟
  let targetCat = null;
  if (/买菜|菜场|市场|超市/.test(q)) targetCat = 'fresh_market';
  else if (/买药|药房|药店/.test(q)) targetCat = 'pharmacy';
  else if (/医院|社区医疗|诊所|卫生/.test(q)) targetCat = 'community_clinic';
  else if (/助餐|食堂|养老/.test(q)) targetCat = 'elder_care';
  else if (/散步|公园|绿地/.test(q)) targetCat = 'park';

  const restMatch = q.match(/歇\s*(半小时|(\d+|半|[一二两三四五六七八九十]+)\s*(分钟|分)?)/);
  const restAsk = restMatch
    ? (restMatch[1] === '半小时' ? 30 : (parseCnNum(restMatch[2]) ?? 5))
    : null;

  let route = targetCat ? preset.routes.find(r => r.category === targetCat) : null;
  if (!route && restAsk !== null && state.lastChatRoute && state.lastChatRoute.presetId === preset.id) {
    route = preset.routes.find(r => r.id === state.lastChatRoute.routeId);
  }
  if (!route && restAsk !== null) {
    route = preset.routes.find(r => r.category === 'community_clinic') || preset.routes[0];
  }

  if (route) {
    const restVal = restAsk !== null ? restAsk : (state.rest3 ? 3 : 0);
    const item = calcRoute(preset, route, restVal);
    state.lastChatRoute = { presetId:preset.id, routeId:route.id };
    const cm = CAT_META[route.category];
    state.chat.push({
      role:'bot',
      html:`${escapeHtml(preset.shortName)} → <strong>${cm.label}（${escapeHtml(route.name)}）</strong>：<br/>${item.isBlocked
        ? `⚠️ 该路线已被标记「<strong>未走通</strong>」（原因：${escapeHtml(item.log.reason || '现场障碍')}），不计入可达数。`
        : `共 ${route.meters}米，按「${persona.name}」${restVal ? `中途歇 ${restVal} 分钟` : '不歇脚'}估算约 <strong>${item.totalMin} 分钟</strong>（${item.needsLift ? '需核实电梯/坡道' : (item.within15 ? '15分内可达' : '超出15分钟')}）。`}`,
      action:{ routeId:route.id, rest:restVal, label:`打开路线详情（带歇 ${restVal} 分）` }
    });
    finishChat();
    return;
  }

  // 5) 兜底说明
  state.chat.push({
    role:'bot',
    html:'我可以帮您查当前小区 5 类路线耗时、追问「歇 5 分钟呢」、对比两个小区，或口语手算「走 450 米，没天桥，歇 3 分钟」。突发胸痛、呼吸困难等急症请直接拨打 <strong>120</strong>。'
  });
  finishChat();
}
function finishChat() {
  render();
  setTimeout(() => {
    const b = document.getElementById('chatBody');
    if (b) b.scrollTop = b.scrollHeight;
  }, 20);
}

// ===== 10. 宽屏评审操控台 (右侧面板，移动端自动隐藏) =====
function renderReviewPanel(preset, summary) {
  const el = document.getElementById('reviewPanel');
  if (!el) return;
  const blockedCount = getBlockedAlerts(preset).length;
  el.innerHTML = `
    <div class="rp-head">
      <h2 class="rp-title">移动端双模式交互原型</h2>
      <p class="rp-desc">标准地图版（方案 B）与长辈极简版（方案 C）融合原型，内置五城固定样例，共享同一套步速与障碍口径。窄屏手机打开自动全屏。</p>
      <a class="rp-home-link" href="/">← 返回高德实时检索主站</a>
    </div>

    <div class="rp-section">
      <div class="rp-label">快速切模式</div>
      <div class="rp-grid">
        <button class="rp-btn ${state.onboarding ? 'active' : ''}" data-action="reopen-onboarding">新手引导</button>
        <button class="rp-btn ${!state.onboarding && state.mode === 'B' ? 'active' : ''}" data-action="switch-mode" data-mode="B">方案B 地图</button>
        <button class="rp-btn ${!state.onboarding && state.mode === 'C' ? 'active' : ''}" data-action="switch-mode" data-mode="C">方案C 长辈</button>
      </div>
    </div>

    <div class="rp-section">
      <div class="rp-label">当前共享状态摘要</div>
      <div class="rp-stats">
        <div class="rp-stat"><div class="rp-stat-k">当前小区</div><div class="rp-stat-v">${escapeHtml(preset.shortName)}</div></div>
        <div class="rp-stat"><div class="rp-stat-k">15分钟可达</div><div class="rp-stat-v">${summary.reached.length} / ${summary.totalRoutes} 处</div></div>
        <div class="rp-stat"><div class="rp-stat-k">出行画像</div><div class="rp-stat-v">${getPersona().name}</div></div>
        <div class="rp-stat"><div class="rp-stat-k">歇脚 / 告警</div><div class="rp-stat-v">${state.rest3 ? '歇3分' : '不歇脚'} · ${blockedCount}受阻</div></div>
      </div>
    </div>

    <div class="rp-section">
      <div class="rp-label">一键演示场景</div>
      <div class="rp-list">
        <button class="rp-action" data-action="demo-rest-toggle"><span>${state.rest3 ? '✓ 关闭 +歇3分钟（还原14.1分）' : '▶ 开启 +歇3分钟（看14.1→17.1分）'}</span><span>›</span></button>
        <button class="rp-action" data-action="demo-block-clinic"><span>⚠️ 模拟记录「社区医疗走不通」</span><span>›</span></button>
        <button class="rp-action" data-action="demo-share"><span>🪪 打开家人大字分享卡</span><span>›</span></button>
        <button class="rp-action danger" data-action="demo-emergency"><span>🚨 模拟急症 120 守卫触发</span><span>›</span></button>
        <button class="rp-action" data-action="demo-reset"><span>↺ 重置所有演示数据</span><span>›</span></button>
      </div>
    </div>

    <div class="rp-note">
      <strong>真实口径验证：</strong>翠苑一区 · 慢行拄杖(0.65 m/s) 去社区医疗 520m + 斑马线 0.8分 = <strong>14.1 分</strong>；开启「+歇 3 分钟」后变为 <strong>17.1 分</strong>（超时）。数据源自 <code>presets.ts</code> 与 <code>scoring.ts</code>。
    </div>
  `;
}

// ===== 11. 主渲染与事件委托 =====
function render() {
  const scr = document.getElementById('phoneScreen');
  if (!scr) return;
  const preset = getPreset(state.presetId);
  const summary = calcPresetSummary(preset);
  const isC = state.mode === 'C';
  const onMap = !state.onboarding && state.mode === 'B' && state.tab === 'home';

  let mainHtml = '';
  if (state.tab === 'home') mainHtml = isC ? renderModeCHome(preset, summary) : renderModeBHome(preset, summary);
  else if (state.tab === 'compare') mainHtml = renderCompareTab();
  else mainHtml = renderCheckTab(preset);

  const tabBarHtml = `
    <nav class="tabbar" aria-label="主导航">
      <button class="tab-btn ${state.tab === 'home' ? 'active' : ''} ${isC ? 'elder' : ''}" data-action="switch-tab" data-tab="home">
        ${ICONS.map}<span>${isC ? '查出门' : '生活圈'}</span>
      </button>
      <button class="tab-btn ${state.tab === 'compare' ? 'active' : ''} ${isC ? 'elder' : ''}" data-action="switch-tab" data-tab="compare">
        ${ICONS.compare}<span>${isC ? '比小区' : '两地对比'}</span>
      </button>
      <button class="tab-btn ${state.tab === 'check' ? 'active' : ''} ${isC ? 'elder' : ''}" data-action="switch-tab" data-tab="check">
        ${ICONS.check}<span>${isC ? '我的记录' : '现场核查'}</span>
      </button>
    </nav>`;

  scr.innerHTML = `
    <div class="status-bar ${onMap ? 'on-map' : ''}">
      <span>9:41</span>
      <span class="status-icons">5G ▮▮▮ 100%</span>
    </div>
    <div class="app-body">${mainHtml}</div>
    ${tabBarHtml}
    ${state.onboarding ? renderOnboarding() : ''}
    ${renderModal(preset)}
    ${state.toast ? `<div id="toastBox" class="toast">${escapeHtml(state.toast)}</div>` : ''}
  `;
  renderReviewPanel(preset, summary);
}

// 统一事件委托（零内联 onclick）
document.addEventListener('click', e => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const act = target.dataset.action;

  if (act === 'close-modal-bg' && e.target !== target) return;

  switch (act) {
    case 'start-mode': {
      state.mode = target.dataset.mode;
      state.onboarding = false;
      state.tab = 'home';
      state.coachStep = state.mode === 'B' ? 1 : 0;
      saveState(); render();
      break;
    }
    case 'skip-onboarding':
      state.onboarding = false; state.coachStep = 0; saveState(); render();
      break;
    case 'reopen-onboarding':
      state.onboarding = true; state.modal = null; state.coachStep = 0; saveState(); render();
      break;
    case 'switch-mode': {
      const m = target.dataset.mode;
      state.mode = m; state.onboarding = false; state.coachStep = 0; state.modal = null;
      saveState(); render();
      showToast(m === 'C' ? '已切到长辈极简版（状态已同步）' : '已切到标准地图版（状态已同步）');
      break;
    }
    case 'switch-tab':
      state.tab = target.dataset.tab; state.modal = null; saveState(); render();
      break;
    case 'coach-next':
      state.coachStep = Math.min(3, state.coachStep + 1); render();
      break;
    case 'coach-skip':
      state.coachStep = 0; render();
      break;
    case 'coach-try-rest':
      state.rest3 = true;
      state.selectedRouteId = getPreset(state.presetId).routes.find(r => r.category === 'community_clinic')?.id || state.selectedRouteId;
      state.coachStep = 3;
      saveState(); render();
      showToast('已开启 +歇3分钟，等时圈已缩小');
      break;
    case 'toggle-drawer':
      state.drawerExpanded = !state.drawerExpanded; render();
      break;
    case 'toggle-rest3':
    case 'demo-rest-toggle':
      state.rest3 = !state.rest3; saveState(); render();
      showToast(state.rest3 ? '已加入途中歇 3 分钟' : '已恢复不歇脚估算');
      break;
    case 'toggle-speed-panel':
      state.speedPanelOpen = !state.speedPanelOpen; render();
      break;
    case 'reset-speed':
      state.customSpeed = null; saveState(); render();
      break;
    case 'set-persona':
      state.persona = target.dataset.persona; state.customSpeed = null; saveState(); render();
      break;
    case 'cycle-persona': {
      const idx = PERSONA_ORDER.indexOf(state.persona);
      state.persona = PERSONA_ORDER[(idx + 1) % PERSONA_ORDER.length];
      state.customSpeed = null; saveState(); render();
      showToast(`已切换走法：${getPersona().name}`);
      break;
    }
    case 'select-map-route':
      state.selectedRouteId = target.dataset.routeId; render();
      break;
    case 'tap-route-row': {
      const rid = target.dataset.routeId;
      if (state.selectedRouteId === rid) {
        state.detailRouteId = rid;
        state.detailRest = state.rest3 ? 3 : 0;
        state.detailLogMode = null;
        state.modal = 'detail';
      } else {
        state.selectedRouteId = rid;
      }
      render();
      break;
    }
    case 'open-detail':
      state.detailRouteId = target.dataset.routeId;
      state.selectedRouteId = target.dataset.routeId;
      state.detailRest = state.rest3 ? 3 : 0;
      state.detailLogMode = null;
      state.modal = 'detail';
      render();
      break;
    case 'open-detail-rest':
      state.detailRouteId = target.dataset.routeId;
      state.detailRest = Number(target.dataset.rest) || 0;
      state.detailLogMode = null;
      state.modal = 'detail';
      render();
      break;
    case 'set-detail-rest':
      state.detailRest = Number(target.dataset.rest) || 0; render();
      break;
    case 'adj-detail-rest':
      state.detailRest = Math.max(0, Math.min(60, state.detailRest + Number(target.dataset.delta))); render();
      break;
    case 'open-log-form':
      state.detailLogMode = target.dataset.logMode; render();
      break;
    case 'save-log-pass': {
      const rid = target.dataset.routeId;
      const val = Math.max(1, Number(document.getElementById('logPassMin')?.value || 10));
      state.logs[`${state.presetId}::${rid}`] = { status:'pass', actualMin:val, time:Date.now() };
      state.detailLogMode = null; saveState(); render();
      showToast('已记录能走通');
      break;
    }
    case 'save-log-blocked': {
      const rid = target.dataset.routeId;
      const reason = (document.getElementById('logBlockReason')?.value || '').trim() || '现场有障碍';
      state.logs[`${state.presetId}::${rid}`] = { status:'blocked', reason, time:Date.now() };
      state.detailLogMode = null; saveState(); render();
      showToast('已标记走不通，首页已同步告警');
      break;
    }
    case 'close-elder-tip':
      state.elderTipClosed = true; saveState(); render();
      break;
    case 'open-search':
      state.searchQuery = ''; state.modal = 'search'; render();
      setTimeout(() => document.getElementById('searchInput')?.focus(), 40);
      break;
    case 'pick-preset': {
      const pid = target.dataset.presetId;
      state.presetId = pid;
      state.compareA = pid;
      state.selectedRouteId = getPreset(pid).routes[0].id;
      state.modal = null; state.tab = 'home';
      saveState(); render();
      showToast(`已切换到 ${getPreset(pid).shortName}`);
      break;
    }
    case 'swap-compare': {
      const tmp = state.compareA; state.compareA = state.compareB; state.compareB = tmp;
      saveState(); render();
      break;
    }
    case 'toggle-check': {
      const k = `${state.presetId}::${target.dataset.checkId}`;
      state.checks[k] = !state.checks[k]; saveState(); render();
      break;
    }
    case 'del-log':
      delete state.logs[target.dataset.logKey]; saveState(); render();
      showToast('已删除该条记录');
      break;
    case 'clear-logs': {
      const prefix = `${state.presetId}::`;
      Object.keys(state.logs).forEach(k => { if (k.startsWith(prefix)) delete state.logs[k]; });
      saveState(); render();
      showToast('已清空当前小区记录');
      break;
    }
    case 'open-share':
    case 'demo-share':
      state.onboarding = false; state.modal = 'share'; render();
      break;
    case 'copy-share-text': {
      const p = getPreset(state.presetId);
      const s0 = calcPresetSummary(p, 0), s3 = calcPresetSummary(p, 3);
      const lines = [
        `【银龄生活圈·15分钟步行评估】${p.name}`,
        `口径：${getPersona().name}（${getEffectiveSpeed().toFixed(2)} m/s）`,
        `不歇脚可达：${s0.reached.length}/${s0.totalRoutes} 处；歇3分钟可达：${s3.reached.length}/${s3.totalRoutes} 处`,
        ...s0.items.map(i => `• ${CAT_META[i.route.category].label}：${i.isBlocked ? '⚠️ 未走通('+(i.log.reason||'障碍')+')' : i.totalMin+'分钟'}`),
        `最近医院普通车程约 ${s0.bestHosp.driveMin} 分钟（非急救时效），遇急症请拨 120。`
      ].join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lines).then(() => showToast('已复制大字群消息文字')).catch(() => showToast('已生成，可直接长按截图分享'));
      } else {
        showToast('可直接截图发送家庭群');
      }
      break;
    }
    case 'open-calc':
      state.modal = 'calc'; render();
      break;
    case 'open-assistant':
      state.modal = 'assistant'; finishChat();
      break;
    case 'open-assistant-hospital':
      state.modal = 'assistant';
      handleAssistantQuery('去社区医院歇 5 分钟来得及吗？');
      break;
    case 'ask-quick':
      handleAssistantQuery(target.dataset.q);
      break;
    case 'demo-block-clinic': {
      const p = getPreset(state.presetId);
      const clinic = p.routes.find(r => r.category === 'community_clinic') || p.routes[0];
      state.onboarding = false;
      state.logs[`${p.id}::${clinic.id}`] = { status:'blocked', reason:'人行天桥检修无电梯', time:Date.now() };
      state.modal = null; state.tab = 'home';
      saveState(); render();
      showToast(`已模拟记录「${CAT_META[clinic.category].label}」走不通`);
      break;
    }
    case 'demo-emergency':
      state.onboarding = false; state.modal = 'assistant';
      handleAssistantQuery('突然胸痛呼吸困难能走着去医院吗？');
      break;
    case 'demo-reset':
      state = { ...defaultState, chat:[initBotGreeting()] };
      try { localStorage.removeItem(STORAGE_KEY); } catch (err) {}
      render();
      showToast('已重置全部演示数据');
      break;
    case 'close-modal':
    case 'close-modal-bg':
      state.modal = null; render();
      break;
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'speedSlider') {
    state.customSpeed = Number(t.value);
    const panel = t.closest('.speed-panel');
    if (panel) {
      const top = panel.querySelector('.speed-panel-top');
      if (top) {
        top.innerHTML = `<span>步速微调：<strong>${state.customSpeed.toFixed(2)} m/s</strong></span><span style="color:var(--brand);">100米约 ${Math.round(100 / state.customSpeed)} 秒</span>`;
      }
    }
  } else if (t.id === 'searchInput') {
    state.searchQuery = t.value;
    const pos = t.selectionStart;
    render();
    const ni = document.getElementById('searchInput');
    if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (err) {} }
  } else if (t.dataset.calc) {
    const k = t.dataset.calc;
    const v = Math.max(k === 'meters' ? 10 : 0, Number(t.value) || 0);
    state.calc[k] = v;
    const pos = t.selectionStart;
    render();
    const ni = document.querySelector(`[data-calc="${k}"]`);
    if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (err) {} }
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'speedSlider') { state.customSpeed = Number(e.target.value); saveState(); render(); }
  if (e.target.id === 'cmpSelectA') { state.compareA = e.target.value; saveState(); render(); }
  if (e.target.id === 'cmpSelectB') { state.compareB = e.target.value; saveState(); render(); }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'chatForm') {
    e.preventDefault();
    const inp = document.getElementById('chatInput');
    if (inp && inp.value.trim()) {
      const val = inp.value;
      inp.value = '';
      handleAssistantQuery(val);
    }
  }
});

render();


})();
