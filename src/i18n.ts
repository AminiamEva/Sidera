import type { BodyId, Lang } from './types';

const en = {
  'common.apply': 'Apply',
  'common.close': 'Close',
  'chart.label': 'Star chart of the sky above the observer',
  'controls.label': 'Chart controls',
  'loc.title': 'Location',
  'loc.use': 'Use my location',
  'loc.searchLabel': 'Search a city',
  'loc.searchPlaceholder': 'City',
  'loc.latitude': 'Latitude',
  'loc.longitude': 'Longitude',
  'loc.elevation': 'Elevation (m)',
  'loc.privacy': 'Coordinates stay in this browser. Nothing is sent anywhere.',
  'loc.locating': 'Requesting your location…',
  'loc.auto': 'Automatic · {coords}',
  'loc.manual': 'Manual · {coords}',
  'loc.city': '{name} · {coords}',
  'loc.err.denied': 'Location permission was denied. Enter a place below.',
  'loc.err.unavailable': 'Your location is unavailable. Enter a place below.',
  'loc.err.timeout': 'Locating timed out. Enter a place below.',
  'loc.err.generic': 'Could not determine your location. Enter a place below.',
  'loc.err.invalid': 'Enter a latitude between −90 and 90 and a longitude between −180 and 180.',
  'time.title': 'Time',
  'time.localTime': 'Local date and time',
  'time.zone': 'Time zone',
  'time.now': 'Now',
  'time.live': 'Live',
  'time.rate': 'Rate',
  'time.liveStatus': 'Live · {time} · {offset}',
  'time.pausedStatus': 'Paused · {time} · {offset}',
  'time.rateStatus': '{rate}× · {time} · {offset}',
  'time.utcStatus': 'UTC {time}',
  'display.title': 'Display',
  'display.lines': 'Constellation lines',
  'display.names': 'Constellation names',
  'display.starNames': 'Star names',
  'display.solar': 'Solar system',
  'display.ecliptic': 'Ecliptic',
  'display.equator': 'Celestial equator',
  'display.hgrid': 'Horizontal grid',
  'display.eqgrid': 'Equatorial grid',
  'display.deepSky': 'Deep-sky objects',
  'display.limit': 'Limit magnitude',
  'display.language': 'Language',
  'display.reset': 'Reset settings',
  'display.licenses': 'Data & licenses',
  'info.ra': 'Right ascension',
  'info.dec': 'Declination',
  'info.alt': 'Altitude',
  'info.az': 'Azimuth',
  'info.mag': 'Magnitude',
  'info.dist': 'Distance',
  'info.type': 'Type',
  'info.illuminated': 'Illuminated',
  'info.epochJ2000': 'RA/Dec (J2000)',
  'info.epochOfDate': 'RA/Dec (of date)',
  'info.constellation': 'Constellation',
  'info.dsoType': 'Type',
  'info.dsoSize': 'Size',
  'info.dsoName': 'Name',
  'type.star': 'Star',
  'type.sun': 'Sun',
  'type.moon': 'Moon',
  'type.planet': 'Planet',
  'body.sun': 'Sun',
  'body.moon': 'Moon',
  'body.mercury': 'Mercury',
  'body.venus': 'Venus',
  'body.mars': 'Mars',
  'body.jupiter': 'Jupiter',
  'body.saturn': 'Saturn',
  'body.uranus': 'Uranus',
  'body.neptune': 'Neptune',
  'phase.new': 'New moon',
  'phase.waxingCrescent': 'Waxing crescent',
  'phase.firstQuarter': 'First quarter',
  'phase.waxingGibbous': 'Waxing gibbous',
  'phase.full': 'Full moon',
  'phase.waningGibbous': 'Waning gibbous',
  'phase.lastQuarter': 'Last quarter',
  'phase.waningCrescent': 'Waning crescent',
  'app.loading': 'Loading star catalogue…',
  'app.locating': 'Locating…',
  'app.locationHint': 'Location not set',
  'app.error': 'The star catalogue could not be loaded.',
  'unit.ly': 'ly',
  'unit.au': 'AU',
  'unit.km': 'km',
} as const;

export type MessageKey = keyof typeof en;

const zh: Record<MessageKey, string> = {
  'common.apply': '应用',
  'common.close': '关闭',
  'chart.label': '观测者上方的星图',
  'controls.label': '星图控制',
  'loc.title': '位置',
  'loc.use': '使用我的位置',
  'loc.searchLabel': '搜索城市',
  'loc.searchPlaceholder': '城市',
  'loc.latitude': '纬度',
  'loc.longitude': '经度',
  'loc.elevation': '海拔（米）',
  'loc.privacy': '坐标仅保存在此浏览器中，不会发送到任何地方。',
  'loc.locating': '正在获取位置…',
  'loc.auto': '自动定位 · {coords}',
  'loc.manual': '手动设置 · {coords}',
  'loc.city': '{name} · {coords}',
  'loc.err.denied': '定位权限被拒绝。请在下方输入地点。',
  'loc.err.unavailable': '无法获取你的位置。请在下方输入地点。',
  'loc.err.timeout': '定位超时。请在下方输入地点。',
  'loc.err.generic': '无法确定你的位置。请在下方输入地点。',
  'loc.err.invalid': '请输入 −90 到 90 之间的纬度，以及 −180 到 180 之间的经度。',
  'time.title': '时间',
  'time.localTime': '当地日期与时间',
  'time.zone': '时区',
  'time.now': '此刻',
  'time.live': '实时',
  'time.rate': '倍率',
  'time.liveStatus': '实时 · {time} · {offset}',
  'time.pausedStatus': '已暂停 · {time} · {offset}',
  'time.rateStatus': '{rate}× · {time} · {offset}',
  'time.utcStatus': 'UTC {time}',
  'display.title': '显示',
  'display.lines': '星座连线',
  'display.names': '星座名称',
  'display.starNames': '恒星名称',
  'display.solar': '太阳系天体',
  'display.ecliptic': '黄道',
  'display.equator': '天球赤道',
  'display.hgrid': '地平坐标网格',
  'display.eqgrid': '赤道坐标网格',
  'display.deepSky': '深空天体',
  'display.limit': '极限星等',
  'display.language': '语言',
  'display.reset': '恢复默认设置',
  'display.licenses': '数据与许可',
  'info.ra': '赤经',
  'info.dec': '赤纬',
  'info.alt': '高度角',
  'info.az': '方位角',
  'info.mag': '星等',
  'info.dist': '距离',
  'info.type': '类别',
  'info.illuminated': '被照亮',
  'info.epochJ2000': '赤经/赤纬（J2000）',
  'info.epochOfDate': '赤经/赤纬（当日）',
  'info.constellation': '星座',
  'info.dsoType': '类型',
  'info.dsoSize': '大小',
  'info.dsoName': '名称',
  'type.star': '恒星',
  'type.sun': '太阳',
  'type.moon': '月球',
  'type.planet': '行星',
  'body.sun': '太阳',
  'body.moon': '月球',
  'body.mercury': '水星',
  'body.venus': '金星',
  'body.mars': '火星',
  'body.jupiter': '木星',
  'body.saturn': '土星',
  'body.uranus': '天王星',
  'body.neptune': '海王星',
  'phase.new': '新月',
  'phase.waxingCrescent': '娥眉月',
  'phase.firstQuarter': '上弦月',
  'phase.waxingGibbous': '盈凸月',
  'phase.full': '满月',
  'phase.waningGibbous': '亏凸月',
  'phase.lastQuarter': '下弦月',
  'phase.waningCrescent': '残月',
  'app.loading': '正在载入星表…',
  'app.locating': '正在定位…',
  'app.locationHint': '尚未设置位置',
  'app.error': '无法载入星表。',
  'unit.ly': '光年',
  'unit.au': '天文单位',
  'unit.km': '千米',
};

const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, zh };

export function isMessageKey(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(en, key);
}

export function t(
  lang: Lang,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const template = dictionaries[lang][key] ?? en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

const BODY_KEYS: Record<BodyId, MessageKey> = {
  sun: 'body.sun',
  moon: 'body.moon',
  mercury: 'body.mercury',
  venus: 'body.venus',
  mars: 'body.mars',
  jupiter: 'body.jupiter',
  saturn: 'body.saturn',
  uranus: 'body.uranus',
  neptune: 'body.neptune',
};

export function bodyKey(id: BodyId): MessageKey {
  return BODY_KEYS[id];
}

export function applyTranslations(root: ParentNode, lang: Lang): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && isMessageKey(key)) el.textContent = t(lang, key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key && isMessageKey(key) && el instanceof HTMLInputElement) {
      el.placeholder = t(lang, key);
    }
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria;
    if (key && isMessageKey(key)) el.setAttribute('aria-label', t(lang, key));
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key && isMessageKey(key)) el.setAttribute('title', t(lang, key));
  });
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
