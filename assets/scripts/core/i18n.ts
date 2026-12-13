import { BiText, Lang } from './types';

/**
 * Zero-dependency 3-language i18n Engine for Chronicle Polis
 * Compatible with both Cocos Creator 3.8 (TikTok Minis) and Vite Web Preview.
 * Default language: English ('en'), with full Simplified Chinese ('zh') & Spanish ('es').
 */

export const DEFAULT_LANG: Lang = 'en';
export const SUPPORTED_LANGS: readonly Lang[] = ['en', 'zh', 'es'] as const;

let globalLang: Lang = DEFAULT_LANG;

export function normalizeLang(input?: string | null): Lang {
  if (!input) return DEFAULT_LANG;
  const lower = String(input).trim().toLowerCase();
  if (lower === 'zh' || lower.startsWith('zh-') || lower.startsWith('zh_')) return 'zh';
  if (lower === 'es' || lower.startsWith('es-') || lower.startsWith('es_')) return 'es';
  return 'en';
}

export function setGlobalLang(lang: Lang): void {
  globalLang = normalizeLang(lang);
}

export function getGlobalLang(): Lang {
  return globalLang;
}

/**
 * Resolves a BiText object or plain string into the active language.
 * Resolution chain:
 *  - 'es' -> es -> en -> zh
 *  - 'en' -> en -> zh
 *  - 'zh' -> zh -> en
 */
export function t(text: BiText | string | null | undefined, lang?: Lang): string {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  const active = lang ? normalizeLang(lang) : globalLang;
  if (active === 'es') {
    return text.es && text.es.length > 0 ? text.es : text.en || text.zh || '';
  }
  if (active === 'zh') {
    return text.zh && text.zh.length > 0 ? text.zh : text.en || '';
  }
  return text.en && text.en.length > 0 ? text.en : text.zh || '';
}

export type UiStringEntry = {
  en: string;
  zh: string;
  es: string;
};

export const UI_STRINGS: Record<string, UiStringEntry> = {
  // === Title Screen & App Branding ===
  'app.kicker': { en: 'CHRONICLE POLIS', zh: 'CHRONICLE POLIS', es: 'CHRONICLE POLIS' },
  'app.title': { en: 'Chronicle Polis', zh: '文明群星', es: 'Chronicle Polis' },
  'app.version': { en: 'v1.0 · Release', zh: 'v1.0 · 正式版', es: 'v1.0 · Estreno' },
  'app.tagline': {
    en: 'Miniature Continent Epic · Legends of Humanity',
    zh: '微缩大陆史诗 · 人类群星卡池',
    es: 'Épica Continental en Miniatura · Leyendas de la Humanidad',
  },
  'title.settings': { en: 'Settings', zh: '设置', es: 'Ajustes' },
  'title.save_ready': { en: '● Save Ready', zh: '● 存档就绪', es: '● Partida lista' },
  'title.save_meta': { en: '{age} · Year {year}', zh: '{age} · 第 {year} 年', es: '{age} · Año {year}' },
  'title.save_detail': {
    en: '{cities} Cities · Pop {pop} · Codex {heroes}',
    zh: '{cities} 座重镇 · 人口 {pop} · 图鉴 {heroes} 位',
    es: '{cities} Ciudades · Pob. {pop} · Códice {heroes}',
  },
  'title.continue': { en: 'CONTINUE REALM', zh: '继 续 文 明', es: 'CONTINUAR REINO' },
  'title.new_game': { en: 'Start New Era', zh: '开启新纪元', es: 'Iniciar Nueva Era' },
  'title.start': { en: 'BEGIN YOUR CIVILIZATION', zh: '开 启 文 明 之 旅', es: 'INICIAR CIVILIZACIÓN' },
  'title.storage_note': {
    en: '{platform} · Auto-Save Enabled',
    zh: '{platform} · 自动保存进度',
    es: '{platform} · Guardado automático',
  },

  // === Storage Platform Display Names ===
  'storage.tt': { en: 'TikTok Minis Storage', zh: '抖音/TT 小游戏本地缓存', es: 'Almacenamiento TikTok Minis' },
  'storage.qq': { en: 'QQ Mini-Game Storage', zh: 'QQ 小游戏云/本地缓存', es: 'Almacenamiento QQ' },
  'storage.wx': { en: 'WeChat Mini-Game Storage', zh: '微信小游戏本地缓存', es: 'Almacenamiento WeChat' },
  'storage.web': { en: 'Web Local Storage', zh: '浏览器本地持久化缓存', es: 'Almacenamiento local web' },

  // === Top HUD, Seasons & Home Dock ===
  'hud.city_year': { en: '{cities}C · Y{year}', zh: '{cities}城 · {year}年', es: '{cities}C · A{year}' },
  'hud.settings_short': { en: 'SET', zh: '设置', es: 'AJUST.' },
  'hud.settings_title': { en: 'Settings', zh: '设置', es: 'Ajustes' },
  'hud.pop': { en: 'POP', zh: '人口', es: 'POB' },
  'hud.gold': { en: 'GOLD', zh: '金币', es: 'ORO' },
  'hud.sci': { en: 'SCI', zh: '科技', es: 'CIE' },
  'hud.army': { en: 'ARMY', zh: '军力', es: 'EJÉR' },
  'season.spring': { en: 'SPR', zh: '春', es: 'PRI' },
  'season.summer': { en: 'SUM', zh: '夏', es: 'VER' },
  'season.autumn': { en: 'AUT', zh: '秋', es: 'OTO' },
  'season.winter': { en: 'WIN', zh: '冬', es: 'INV' },
  'season.spring_full': { en: 'Spring', zh: '春', es: 'Primavera' },
  'season.summer_full': { en: 'Summer', zh: '夏', es: 'Verano' },
  'season.autumn_full': { en: 'Autumn', zh: '秋', es: 'Otoño' },
  'season.winter_full': { en: 'Winter', zh: '冬', es: 'Invierno' },
  'dock.golden_age': { en: '✦ Golden Age {sec}s', zh: '✦ 黄金时代 {sec}s', es: '✦ Edad de Oro {sec}s' },
  'dock.era_score': { en: 'Era {score}/{target}', zh: '时代 {score}/{target}', es: 'Era {score}/{target}' },
  'dock.policy_btn': { en: '✦ 3 Policies', zh: '✦ 政体 3 槽', es: '✦ 3 Políticas' },
  'dock.claim_quest': { en: '+{packs}P Claim', zh: '+{packs}包 领奖', es: '+{packs}S Cobrar' },
  'dock.quest_go': { en: 'Go', zh: '前往', es: 'Ir' },
  'dock.quest_reward_pop': { en: '+{packs}P +{gold}G', zh: '+{packs}包 +{gold}G', es: '+{packs}S +{gold}G' },
  'fx.power_surge': { en: '✦ POWER ▲ +{delta}', zh: '✦ 战力飙升 ▲ +{delta}', es: '✦ PODER ▲ +{delta}' },
  'fx.star_breakthrough': { en: '✦ Star Up · All Stats +4', zh: '✦ 升星突破 · 全属性 +4', es: '✦ Ascenso · Todos +4' },
  'fx.train_pop': { en: 'Lv+1 All Stats +2', zh: 'Lv+1 全属性+2', es: 'Nv+1 Todos +2' },
  'fx.train_lv_pop': { en: 'Lv.{level} All Stats +2', zh: 'Lv.{level} 全属性+2', es: 'Nv.{level} Todos +2' },

  // === Bottom 5 Nav Tabs ===
  'nav.realm': { en: 'Realm', zh: '疆域', es: 'Reino' },
  'nav.council': { en: 'Council', zh: '朝堂', es: 'Consejo' },
  'nav.packs': { en: 'PACKS', zh: '抽卡', es: 'SOBRES' },
  'nav.tech': { en: 'Tech', zh: '科技', es: 'Tecnol.' },
  'nav.war': { en: 'War', zh: '征战', es: 'Guerra' },

  // === TikTok Minis Features: Add to Desktop, Sidebar, Day-2 Return, Ads & Safe Area ===
  'tt.desktop_pill': { en: 'Desktop +{packs}P', zh: '加桌面 +{packs}包', es: 'Inicio +{packs}S' },
  'tt.desktop_done': { en: 'Desktop ✓', zh: '已加桌面 ✓', es: 'Inicio ✓' },
  'tt.desktop_title': { en: 'Add to Home Screen', zh: '添加到桌面快捷方式', es: 'Añadir a Pantalla de Inicio' },
  'tt.desktop_desc': {
    en: 'Pin Chronicle Polis to your home screen for one-tap return and claim +{packs} Packs & +{gold} Gold!',
    zh: '将《文明群星》添加到手机桌面，随时一键回城并领取 +{packs} 卡包与 +{gold} 金币！',
    es: 'Ancla Chronicle Polis a tu pantalla de inicio para volver al instante y reclama +{packs} sobres y +{gold} de oro.',
  },
  'tt.desktop_cta': { en: 'Add to Desktop', zh: '立即添加到桌面', es: 'Añadir al inicio' },
  'tt.desktop_claim': { en: 'Claim +{packs} Packs', zh: '领取 +{packs} 卡包', es: 'Reclamar +{packs} sobres' },
  'tt.desktop_claimed_toast': {
    en: '✦ Desktop Shortcut Bonus Claimed!',
    zh: '✦ 桌面快捷奖励已领取！',
    es: '✦ ¡Bono de acceso directo reclamado!',
  },
  'tt.desktop_cancel': { en: 'Shortcut creation cancelled', zh: '已取消添加桌面', es: 'Acceso directo cancelado' },
  'tt.desktop_unsupported': {
    en: 'Desktop shortcut requires the TikTok app',
    zh: '请在 TikTok 客户端内使用桌面快捷方式',
    es: 'El acceso directo requiere la app de TikTok',
  },

  'tt.sidebar_pill': { en: 'Sidebar +{packs}P', zh: '侧边栏 +{packs}包', es: 'Barra +{packs}S' },
  'tt.sidebar_ready': { en: 'Claim Sidebar!', zh: '领侧边栏奖!', es: '¡Cobrar Barra!' },
  'tt.sidebar_done': { en: 'Sidebar ✓', zh: '侧边栏已领 ✓', es: 'Barra ✓' },
  'tt.sidebar_title': { en: 'TikTok Sidebar Revisit Bonus', zh: '侧边栏回访专属豪礼', es: 'Bono de Barra Lateral' },
  'tt.sidebar_desc': {
    en: 'Re-enter Chronicle Polis from the TikTok Sidebar to claim +{packs} Humanity Packs & +{gold} Gold every day!',
    zh: '从 TikTok 侧边栏入口重新进入游戏，每日可领取 +{packs} 全人类卡包与 +{gold} 金币！',
    es: 'Entra desde la barra lateral de TikTok para reclamar +{packs} sobres y +{gold} de oro cada día.',
  },
  'tt.sidebar_go': { en: 'Go to Sidebar', zh: '前往侧边栏入口', es: 'Ir a barra lateral' },
  'tt.sidebar_claim': { en: 'Claim Daily Sidebar Reward', zh: '领取今日侧边栏奖励', es: 'Reclamar bono diario' },
  'tt.sidebar_claimed_toast': {
    en: '✦ Sidebar Revisit Bonus Claimed!',
    zh: '✦ 侧边栏回访奖励已到账！',
    es: '✦ ¡Bono de barra lateral reclamado!',
  },
  'tt.sidebar_hint': {
    en: 'Reopen Chronicle Polis from TikTok Profile Sidebar to unlock today’s reward',
    zh: '请从 TikTok 个人主页侧边栏再次进入游戏以解锁今日奖励',
    es: 'Vuelve a abrir Chronicle Polis desde la barra lateral de tu perfil de TikTok',
  },
  'tt.sidebar_step1': {
    en: '1. Tap "Go to Sidebar" to open TikTok Profile Sidebar',
    zh: '1. 点击「前往侧边栏入口」跳转至个人主页侧边栏',
    es: '1. Toca "Ir a barra lateral" para abrir la barra del perfil',
  },
  'tt.sidebar_step2': {
    en: '2. Reopen Chronicle Polis from TikTok Minis to claim +{packs}P & +{gold}G',
    zh: '2. 在侧边栏 TikTok Minis 中重新打开游戏即可领 +{packs}包 与 +{gold}金币',
    es: '2. Vuelve a abrir Chronicle Polis en TikTok Minis y reclama +{packs}S y +{gold}G',
  },
  'tt.sidebar_unsupported': {
    en: 'Sidebar entry requires the latest TikTok app — open from Profile → TikTok Minis',
    zh: '请升级 TikTok 客户端，或从个人主页侧边栏 TikTok Minis 进入',
    es: 'Actualiza TikTok o abre el juego desde Perfil → TikTok Minis',
  },

  'tt.day2_pill': { en: 'Day-2 Gift', zh: '次日豪礼', es: 'Regalo Día 2' },
  'tt.day2_ready': { en: 'Claim Day-2!', zh: '领次日礼!', es: '¡Cobrar Día 2!' },
  'tt.day2_done': { en: 'Day-2 ✓', zh: '次日已领 ✓', es: 'Día 2 ✓' },
  'tt.day2_title': { en: 'Day-2 Return Milestone', zh: '第二天回来领豪华大礼', es: 'Recompensa de Regreso Día 2' },
  'tt.day2_desc_locked': {
    en: 'Return tomorrow to claim +{packs} Humanity Packs & +{gold} Gold — watch a short video to double it!',
    zh: '明天回到文明大陆即可领取 +{packs} 卡包与 +{gold} 金币，看激励视频更可双倍领取！',
    es: 'Vuelve mañana para reclamar +{packs} sobres y +{gold} de oro. ¡Mira un anuncio para duplicarlo!',
  },
  'tt.day2_desc_ready': {
    en: 'Welcome back on Day 2! Claim +{packs} Packs & +{gold} Gold, or watch an ad for 2× rewards!',
    zh: '欢迎次日重返大陆！立即领取 +{packs} 卡包与 +{gold} 金币，观看激励视频直接翻倍！',
    es: '¡Bienvenido en tu Día 2! Reclama +{packs} sobres y +{gold} de oro, o mira un anuncio para 2×.',
  },
  'tt.day2_claim': { en: 'Claim +{packs}P & +{gold}G', zh: '直接领取 +{packs}包 · +{gold}G', es: 'Reclamar +{packs}S y +{gold}G' },
  'tt.day2_claim_2x': { en: '2× via Ad (+{packs}P)', zh: '看视频双倍领 (+{packs}包)', es: '2× con Anuncio (+{packs}S)' },
  'tt.day2_tomorrow': { en: 'Unlocks Tomorrow', zh: '明日解锁领取', es: 'Disponible mañana' },
  'tt.day2_claimed_toast': {
    en: '✦ Day-2 Return Gift Claimed!',
    zh: '✦ 次日回归豪礼已领取！',
    es: '✦ ¡Regalo del Día 2 reclamado!',
  },

  'tt.ad_title': { en: 'TIKTOK MINIS REWARDED AD', zh: 'TIKTOK MINIS 激励视频', es: 'ANUNCIO CON RECOMPENSA TIKTOK' },
  'tt.ad_playing': { en: 'Playing Ad · {secs}s', zh: '激励视频播放中 · {secs}s', es: 'Viendo anuncio · {secs}s' },
  'tt.ad_unavailable': {
    en: 'Ad unavailable right now, please try again shortly',
    zh: '激励视频暂不可用，请稍后再试',
    es: 'Anuncio no disponible ahora, inténtalo pronto',
  },
  'tt.capsule_guide_label': { en: 'TT Capsule Frame', zh: 'TT 胶囊安全区参考框', es: 'Guía Cápsula TT' },
  'tt.capsule_guide_sub': {
    en: 'Preview top-right TikTok capsule safe area',
    zh: '在桌面预览显示右上角胶囊避让区',
    es: 'Muestra la zona segura de la cápsula de TikTok',
  },

  // === Settings Modal ===
  'settings.title': { en: 'SETTINGS & SAVE', zh: '游戏设置与存档', es: 'AJUSTES Y GUARDADO' },
  'settings.group_pref': { en: 'Preferences', zh: '体验偏好', es: 'Preferencias' },
  'settings.sfx': { en: 'Sound Effects', zh: '游戏音效', es: 'Efectos de sonido' },
  'settings.sfx_sub': {
    en: 'Packs, building, battles & UI cues',
    zh: '抽卡、城建、战争与交互音效',
    es: 'Sobres, construcción, batallas e interfaz',
  },
  'settings.on': { en: 'On', zh: '开启', es: 'Sí' },
  'settings.off': { en: 'Mute', zh: '静音', es: 'No' },
  'settings.speed': { en: 'Time Speed', zh: '时间流速', es: 'Velocidad' },
  'settings.speed_sub': {
    en: 'Controls year passage & hero aging',
    zh: '控制年份与人物成长速度',
    es: 'Controla el paso de años y la edad',
  },
  'settings.zoom': { en: 'Continent View', zh: '大陆视野', es: 'Vista del mapa' },
  'settings.zoom_sub': {
    en: 'Close-up models or wide 8-city view',
    zh: '近景细看模型或全景纵览八城',
    es: 'Primer plano o vista panorámica de 8 ciudades',
  },
  'settings.zoom_near': { en: 'Close', zh: '近景', es: 'Cerca' },
  'settings.zoom_far': { en: 'Wide', zh: '全景', es: 'Amplia' },
  'settings.seasons': { en: 'Seasonal Cycle', zh: '四季轮转', es: 'Ciclo estacional' },
  'settings.season_auto': { en: 'Auto', zh: '自动', es: 'Auto' },
  'settings.language': { en: 'Language', zh: '界面语言', es: 'Idioma' },
  'settings.group_save': { en: 'Save Data · {platform}', zh: '数据存档 · {platform}', es: 'Guardado · {platform}' },
  'settings.autosave': { en: 'Auto-Save Persistence', zh: '自动持久化存档', es: 'Guardado automático' },
  'settings.last_saved': { en: 'Last auto-saved {time}', zh: '最近自动保存 {time}', es: 'Último guardado {time}' },
  'settings.saved_at': { en: '✓ Saved at {time}', zh: '✓ 已保存于 {time}', es: '✓ Guardado a las {time}' },
  'settings.save_now': { en: 'Save Now', zh: '立即保存', es: 'Guardar' },
  'settings.export_code': { en: 'Export Code', zh: '导出备份码', es: 'Exportar código' },
  'settings.import_code': { en: 'Import Save', zh: '导入恢复', es: 'Importar' },
  'settings.code_placeholder': {
    en: 'Tap Export for a backup code, or paste CP1:... to restore',
    zh: '点击导出生成备份码，或粘贴 CP1:... 存档码恢复',
    es: 'Exporta un código de respaldo o pega CP1:... para restaurar',
  },
  'settings.code_copied': { en: '✓ Save code generated & copied', zh: '✓ 存档码已生成并复制', es: '✓ Código generado y copiado' },
  'settings.code_imported': { en: '✓ Save restored successfully!', zh: '✓ 存档导入恢复成功！', es: '✓ ¡Partida restaurada!' },
  'settings.code_invalid': {
    en: '✕ Invalid save code, please check full copy',
    zh: '✕ 存档码无效，请检查完整复制',
    es: '✕ Código inválido, revisa el texto completo',
  },
  'settings.group_progress': { en: 'Guide & Progress', zh: '引导与进度', es: 'Guía y progreso' },
  'settings.replay_tut': { en: 'Replay Tutorial', zh: '重温新手引导', es: 'Repetir tutorial' },
  'settings.go_title': { en: 'Title Screen', zh: '返回启动封面', es: 'Pantalla inicial' },
  'settings.reset_save': { en: 'Reset Save · Start New Era', zh: '清空存档 · 开启新纪元', es: 'Reiniciar · Nueva era' },
  'settings.reset_confirm': {
    en: 'Tap Again to Confirm Full Reset',
    zh: '再次点击确认清空存档并重启',
    es: 'Toca de nuevo para confirmar reinicio',
  },

  // === Offline Welcome Modal ===
  'offline.kicker': {
    en: '✦ WELCOME BACK TO THE CONTINENT',
    zh: '✦ 欢迎回到文明大陆',
    es: '✦ BIENVENIDO DE VUELTA AL CONTINENTE',
  },
  'offline.title': { en: 'Offline Earnings Ready', zh: '离线挂机收益已到账', es: 'Ganancias sin conexión listas' },
  'offline.desc': {
    en: 'Away for {duration} — your realm kept flourishing',
    zh: '离线时长 {duration}，城邦持续发展',
    es: 'Ausente {duration}: tu reino siguió prosperando',
  },
  'offline.dur_hm': { en: '{h}h {m}m', zh: '{h}小时{m}分', es: '{h}h {m}m' },
  'offline.dur_m': { en: '{m} min', zh: '{m}分钟', es: '{m} min' },
  'offline.gold': { en: 'Gold', zh: '金币', es: 'Oro' },
  'offline.science': { en: 'Science', zh: '科技', es: 'Ciencia' },
  'offline.pop': { en: 'Pop', zh: '人口', es: 'Pob.' },
  'offline.claim': { en: 'Claim Earnings', zh: '收下收益', es: 'Reclamar ganancias' },

  // === Pack Sanctum & 5-Card Reveal ===
  'pack.opening': { en: 'OPENING HUMANITY PACK…', zh: '正在撕开全人类卡包…', es: 'ABRIENDO SOBRE DE LA HUMANIDAD…' },
  'pack.paused': { en: 'PAUSED', zh: '时间暂停', es: 'PAUSA' },
  'pack.sanctum_lv': { en: 'Sanctum Lv.{level}', zh: '圣坛 Lv.{level}', es: 'Santuario Nv.{level}' },
  'pack.sanctum_rate': {
    en: '✦ Sanctum Lv.{level} · Hero Rate {rate}%',
    zh: '✦ 抽卡圣坛 Lv.{level} · 爆率 {rate}%',
    es: '✦ Santuario Nv.{level} · Tasa Héroe {rate}%',
  },
  'pack.multi_badge': { en: '{packs}× · {cards} Cards', zh: '{packs}连 · {cards}张', es: '{packs}× · {cards} Cartas' },
  'pack.jackpot': { en: '✦ GOLDEN JACKPOT!', zh: '✦ 金光暴击！', es: '✦ ¡PREMIO DORADO!' },
  'pack.jackpot_short': { en: '✦ Golden Jackpot', zh: '✦ 金光暴击', es: '✦ Premio Dorado' },
  'pack.jackpot_sub': {
    en: '2× Historical Hero Drop Rate',
    zh: '史诗名臣爆率翻倍',
    es: '2× Probabilidad de Héroes Históricos',
  },
  'pack.multi_settled': {
    en: '{count} others settled: Pop +{pop} Army +{soldiers} Gold +{gold}',
    zh: '其余{count}张入籍：人口+{pop} 兵+{soldiers} 金+{gold}',
    es: '{count} más reclutados: Pob +{pop} Ejér +{soldiers} Oro +{gold}',
  },
  'pack.new_ss_tap': { en: 'NEW SS · TAP!', zh: '传说 SS · 点击揭晓', es: '¡NUEVO SS · TOCA!' },
  'pack.new_s_tap': { en: 'NEW S · TAP!', zh: '历史名臣 S · 点击揭晓', es: '¡NUEVO S · TOCA!' },
  'pack.born_age0': { en: 'Born Age 0', zh: '0 岁肉身降世', es: 'Nace con 0 años' },
  'pack.reveal_all': { en: 'REVEAL ALL NEW S / SS', zh: '一键全部翻开 NEW S / SS', es: 'REVELAR TODOS S / SS' },
  'pack.close': { en: 'Close', zh: '收下返回', es: 'Cerrar' },
  'pack.again_1': { en: '1 Pack', zh: '再抽 1 包', es: '1 Sobre' },
  'pack.empty': { en: 'Empty', zh: '已用完', es: 'Vacío' },
  'pack.multi_rip': { en: '{count}× RIP ⚡', zh: '{count}连狂抽 ⚡', es: '{count}× RÁPIDO ⚡' },
  'pack.need_2': { en: 'Need 2+', zh: '不足2包', es: 'Req. 2+' },
  'pack.roster_pity': {
    en: '{count} Historical Figures · Pity {pity}/6',
    zh: '收录 {count} 位真实历史名臣 · 6 抽必出保底 {pity}/6',
    es: '{count} Figuras Históricas · Garantía {pity}/6',
  },
  'pack.open_1': { en: 'OPEN 1 PACK', zh: '撕开 1 包 · 5张', es: 'ABRIR 1 SOBRE' },
  'pack.no_packs': { en: 'NO PACKS', zh: '暂无卡包', es: 'SIN SOBRES' },
  'pack.open_multi': {
    en: '{count}× RAPID RIP · {cards} ⚡',
    zh: '{count}包连撕 · {cards}张 ⚡',
    es: '{count}× RÁPIDO · {cards} ⚡',
  },
  'pack.need_2_multi': { en: 'NEED 2+ PACKS', zh: '2包起连撕', es: 'REQ. 2+ SOBRES' },
  'pack.ad_supply': {
    en: 'Supply Drop: +4 Packs ({left} left)',
    zh: '紧急补给：+4 包全人类卡，剩 {left} 次',
    es: 'Suministros: +4 Sobres (quedan {left})',
  },
  'pack.online_title': {
    en: 'Online Supply · +1 Pack in {time}',
    zh: '在线补给充能 · {time} 后 +1 包',
    es: 'Suministro en línea · +1 Sobre en {time}',
  },
  'pack.online_full': {
    en: 'Online Supply Full · {ready}/{max} Ready',
    zh: '在线补给已存满 · {ready}/{max} 包待领取',
    es: 'Suministro lleno · {ready}/{max} listos',
  },
  'pack.online_claim': {
    en: 'CLAIM +{count}',
    zh: '领取 +{count} 包',
    es: 'RECLAMAR +{count}',
  },
  'pack.online_banked': {
    en: '{ready}/{max} stored',
    zh: '已存 {ready}/{max} 包',
    es: '{ready}/{max} guardados',
  },
  'pack.sources_hint': {
    en: 'Also earn packs via Battles · Upgrades · Eras · Daily Check-in',
    zh: '战斗胜利 · 圣所升级 · 时代晋升 · 每日签到均可获得卡包',
    es: 'También ganas sobres en Batallas · Mejoras · Eras · Bono diario',
  },
  'pack.ad_daily_done': { en: 'Daily Bonus Claimed', zh: '每日签到翻倍已领', es: 'Bono diario reclamado' },
  'pack.ad_daily': {
    en: 'Double Daily Check-in → +5 Packs',
    zh: '每日签到翻倍 · 再领 +5 包卡',
    es: 'Duplicar bono diario → +5 Sobres',
  },
  'pack.foil_label': { en: 'HUMANITY PACK', zh: 'HUMANITY PACK', es: 'SOBRE HUMANIDAD' },

  // === TCG Card & Character Dossier ===
  'card.spirit': { en: 'SPIRIT', zh: '英灵', es: 'ESPÍRITU' },
  'card.shard': { en: 'SHARD', zh: '碎片', es: 'FRAG.' },
  'card.shard_plus': { en: 'SHARD+1', zh: '碎片+1', es: 'FRAG.+1' },
  'card.eternal': { en: 'ETERNAL', zh: '永恒', es: 'ETERNO' },
  'card.peak_age': { en: '{age}y PEAK', zh: '{age}y 巅峰', es: '{age}a CIMA' },
  'card.dup_sub': { en: 'Empowerment Shard', zh: '自动转化为能力碎片', es: 'Fragmento de poder' },
  'card.eternal_spirit': { en: 'ETERNAL SPIRIT', zh: '永久英灵', es: 'ESPÍRITU ETERNO' },
  'card.era': { en: 'ERA', zh: '生卒年代', es: 'ÉPOCA' },
  'card.lifespan': { en: 'LIFESPAN', zh: '真实寿数', es: 'VIDA' },
  'card.lifespan_val': { en: '{years}y', zh: '享年 {years} 岁', es: '{years} años' },
  'card.origin': { en: 'ORIGIN', zh: '文明圈', es: 'ORIGEN' },
  'card.peak': { en: 'PEAK', zh: '成名巅峰', es: 'CIMA' },
  'card.peak_range': { en: '{start}–{end}y', zh: '{start}–{end}岁', es: '{start}–{end}a' },
  'card.milestone': { en: 'HISTORICAL MILESTONE', zh: '人生高光时刻', es: 'HITO HISTÓRICO' },
  'card.biography': { en: 'BIOGRAPHY', zh: '生平列传', es: 'BIOGRAFÍA' },
  'card.radar_legend': {
    en: '6-STAT RADAR · Bright = Peak · Gray = Current',
    zh: '六维雷达 · 实线为主属性巅峰，灰虚线为当前岁数战力',
    es: 'RADAR 6 ATRIBUTOS · Color = Cima · Gris = Actual',
  },
  'card.peak_curve_label': { en: 'PEAK {start}–{end}y', zh: '巅峰 {start}–{end}y', es: 'CIMA {start}–{end}a' },
  'card.train_title': {
    en: 'Gold Training · Lv.{cur} → Lv.{next}',
    zh: '金币历练升级 · Lv.{cur} → Lv.{next}',
    es: 'Entrenamiento · Nv.{cur} → Nv.{next}',
  },
  'card.train_sub': {
    en: 'Instantly adds +2 to all 6 peak stats!',
    zh: '立即提升全部六维上限 +2，战力与产出立涨',
    es: '¡Añade +2 inmediato a los 6 atributos máximos!',
  },
  'card.train_btn': { en: 'Train {cost}G', zh: '历练 {cost}G', es: 'Entr. {cost}G' },
  'card.train_need_gold': {
    en: 'Need {cost} Gold to train!',
    zh: '金币不足，需要 {cost} 金币方可历练！',
    es: '¡Necesitas {cost} de Oro para entrenar!',
  },
  'card.train_max': {
    en: 'Max level (Lv.30) reached!',
    zh: '已达满级 Lv.30！',
    es: '¡Nivel máximo (Nv.30) alcanzado!',
  },
  'card.star_title': {
    en: 'Star Up · Shards {cur}/{need}',
    zh: '碎片升星 · 强化碎片 {cur}/{need}',
    es: 'Ascenso · Fragmentos {cur}/{need}',
  },
  'card.star_btn': { en: 'STAR UP', zh: '升星', es: 'ASCENDER' },
  'card.star_short': { en: 'STAR', zh: '升星', es: 'SUBIR' },
  'card.star_need_shards': {
    en: 'Need {need} shards ({cur}/{need}) to Star Up!',
    zh: '强化碎片不足（当前 {cur}/{need}），重抽同英雄可得碎片！',
    es: '¡Faltan fragmentos ({cur}/{need}) para ascender!',
  },
  'card.extend_life': {
    en: 'Extend Lifespan +15y & Peak +10y',
    zh: '延年续命：寿命 +15 载，巅峰期 +10 载',
    es: 'Extender vida +15a y cima +10a',
  },
  'card.extend_limit': {
    en: 'No Extend Reign uses left today.',
    zh: '今日延年续命次数已用完。',
    es: 'Sin usos de extensión de vida restantes hoy.',
  },

  // === Council, Policies, Pantheon, Bonds & Codex ===
  'council.tab_living': { en: 'Living ({count})', zh: '朝堂名臣 ({count})', es: 'Vivos ({count})' },
  'council.tab_spirits': { en: 'Spirits ({count})', zh: 'SS 英灵 ({count})', es: 'Espíritus ({count})' },
  'council.tab_bonds': { en: 'Bonds ({active}/{total})', zh: '羁绊图鉴 ({active}/{total})', es: 'Vínculos ({active}/{total})' },
  'council.policy_label': { en: '✦ Government Policies', zh: '✦ 政体政策', es: '✦ Políticas de Gobierno' },
  'council.policy_swap': { en: 'Swap', zh: '换卡', es: 'Cambiar' },
  'council.six_seats': { en: 'Six Council Seats', zh: '六大官职', es: 'Seis Escaños del Consejo' },
  'council.auto_seat': { en: 'Auto-Seat', zh: '一键委任', es: 'Auto-asignar' },
  'council.tap_seat': { en: 'Tap Seat', zh: '点击委任', es: 'Asignar' },
  'council.living_roster': {
    en: 'Living Roster · Peak / Current',
    zh: '在世人物 · 巅峰/当前',
    es: 'Personajes Vivos · Cima / Actual',
  },
  'council.spirit_city': { en: 'Realm Blessing +{pct}%', zh: '发展护佑 +{pct}%', es: 'Bendición Civil +{pct}%' },
  'council.spirit_war': { en: 'War Blessing +{pct}%', zh: '战争护佑 +{pct}%', es: 'Bendición Bélica +{pct}%' },
  'council.codex_title': { en: '✦ Historical Figures Codex', zh: '✦ 历史名臣图鉴', es: '✦ Códice de Figuras Históricas' },
  'council.bond_active': { en: '✓ ACTIVE', zh: '✓ 已激活', es: '✓ ACTIVO' },
  'council.pick_seat_title': {
    en: 'Seat {seat} · Key: {stat}',
    zh: '委任：{seat} · 看重 {stat}',
    es: 'Asignar {seat} · Clave: {stat}',
  },
  'council.seat_btn': { en: 'SEAT', zh: '委任', es: 'ASIGNAR' },
  'policy.modal_title': { en: 'GOVERNMENT POLICY DECK', zh: '政体政策卡组 · 自由流派切换', es: 'MAZO DE POLÍTICAS' },
  'policy.slot_military': { en: 'Military Policy (Red)', zh: '军事政策槽 · 红卡', es: 'Política Militar (Roja)' },
  'policy.slot_economic': { en: 'Economic Policy (Yellow)', zh: '经济政策槽 · 黄卡', es: 'Política Económica (Amarilla)' },
  'policy.slot_science': { en: 'Science & Spirit Policy (Blue)', zh: '科文政策槽 · 蓝卡', es: 'Política Científica (Azul)' },
  'policy.active_tag': { en: '✓ Active', zh: '✓ 生效中', es: '✓ Activa' },
  'policy.equipped': { en: 'Equipped', zh: '当前装配', es: 'Equipada' },
  'policy.equip': { en: 'Equip', zh: '点击换上', es: 'Equipar' },
  'policy.unlock_age': { en: 'Unlocks Age {age}', zh: '第{age}纪元解锁', es: 'Desbl. Era {age}' },

  // === Tech Tree & Eurekas ===
  'tech.lane_civic': { en: 'Civic & Cities', zh: '民生扩城', es: 'Civismo' },
  'tech.lane_science': { en: 'Science', zh: '科文奇观', es: 'Ciencia' },
  'tech.lane_military': { en: 'Military', zh: '军事要塞', es: 'Militar' },
  'tech.eureka_badge': { en: '✦ Eureka -40%', zh: '✦ 尤里卡减费', es: '✦ Eureka -40%' },
  'tech.built': { en: '✓ BUILT', zh: '✓ 已建于大陆', es: '✓ CONSTRUIDO' },
  'tech.age_req': { en: 'Req {pop} Pop · {tech} Tech', zh: '需人口 {pop} · 科技 {tech}', es: 'Req. {pop} Pob. · {tech} Tecn.' },
  'tech.discovery_kicker': {
    en: 'TECH DISCOVERY · +4 ERA SCORE',
    zh: '科技突破 · 时代分 +4',
    es: 'AVANCE TECNOLÓGICO · +4 ERA',
  },
  'tech.view_map': { en: 'VIEW ON CONTINENT MAP', zh: '前往大陆地图观看特效', es: 'VER EN EL MAPA' },

  // === War Map, Formations & Diorama Battle ===
  'war.battlefield_title': { en: 'HD-2D PIXEL BATTLEFIELD', zh: 'HD-2D 像素沙盘战场', es: 'CAMPO DE BATALLA HD-2D' },
  'war.ally': { en: 'ALLY', zh: '我军', es: 'ALIADO' },
  'war.foe': { en: 'FOE', zh: '敌军', es: 'RIVAL' },
  'war.wave_1': { en: 'WAVE 1 · VANGUARD', zh: '第一波 · 先锋交锋', es: 'OLEADA 1 · VANGUARDIA' },
  'war.wave_2': { en: 'WAVE 2 · SURGE!', zh: '第二波 · 敌将强袭！', es: 'OLEADA 2 · ¡ASALTO!' },
  'war.ult_fired': { en: 'ULTIMATE!', zh: '奥义释放！', es: '¡DEFINITIVA!' },
  'war.ult_charging': { en: 'Charging Rage…', zh: '怒气充能中…', es: 'Cargando furia…' },
  'war.ult_ready_cta': {
    en: '✦ ULT READY! TAP NOW (Auto {sec}s)',
    zh: '✦ 怒气已满！点击释放（{sec}s 自动）',
    es: '✦ ¡LISTA! TOCA AHORA (Auto {sec}s)',
  },
  'war.perfect_counter_tag': {
    en: 'PERFECT COUNTER! 1.6×',
    zh: '完美破招！1.6× 暴击',
    es: '¡CONTRAGOLPE 1.6×!',
  },
  'war.perfect_counter_cta': {
    en: '⚡ PERFECT COUNTER! TAP (1.6× + STUN)',
    zh: '⚡ 完美破招！打断敌将大招（1.6× + 眩晕）',
    es: '⚡ ¡CONTRAGOLPE PERFECTO! (1.6× + ATURDE)',
  },
  'war.great_empire_tag': {
    en: 'GREAT EMPIRE',
    zh: '霸主帝国',
    es: 'GRAN IMPERIO',
  },
  'war.great_empire_map_tag': {
    en: '★ EMPIRE',
    zh: '👑 霸主帝国',
    es: '★ IMPERIO',
  },
  'war.enemy_general_prefix': {
    en: 'General',
    zh: '敌将',
    es: 'General',
  },
  'war.enemy_skill_prefix': {
    en: 'Enemy Ult',
    zh: '敌将技',
    es: 'Hab. Rival',
  },
  'war.enemy_ult_fired': {
    en: 'ENEMY ULTIMATE!',
    zh: '敌将绝技爆发！',
    es: '¡DEFINITIVA RIVAL!',
  },
  'war.enemy_ult_bar': {
    en: 'Enemy Ult: {skill}',
    zh: '敌将大招：{skill}',
    es: 'Ult. Rival: {skill}',
  },
  'war.no_spirit_banner': {
    en: 'No Battle Spirit Yet · First SS Legend awakens an Eternal Battle Skill at end of life',
    zh: '尚无出战英灵 · 首位 SS 名臣寿终觉醒后可携专属英灵技参战',
    es: 'Sin Espíritu de Batalla · Tu primera leyenda SS despierta una habilidad eterna al ascender',
  },
  'war.no_spirit_locked': {
    en: 'No Spirit Awakened · Mortal officials have no battle skill',
    zh: '英灵未觉醒 · 普通名臣无战斗技',
    es: 'Sin Espíritu · Los mortales no tienen habilidad bélica',
  },
  'war.spirit_general_label': {
    en: 'SS Battle Spirit',
    zh: '出战 SS 英灵',
    es: 'Espíritu SS',
  },
  'war.counter_ult_hint': {
    en: 'Tap on red charge = 1.6× Counter',
    zh: '敌将红圈蓄力点大招 1.6× 破招',
    es: 'Usa en carga roja = 1.6×',
  },
  'war.live_active': { en: '● Active', zh: '● 当前阵型', es: '● Activa' },
  'war.live_active_counter': { en: '✦ Counter +35%', zh: '✦ 克制 +35%', es: '✦ Ventaja +35%' },
  'war.live_switch_counter': { en: '▲ Switch +35%!', zh: '▲ 切阵克制 +35%', es: '▲ ¡Cambiar +35%!' },
  'war.live_switch': { en: 'Switch', zh: '切换阵型', es: 'Cambiar' },
  'war.diff_easy': { en: 'Advantage', zh: '优势', es: 'Ventaja' },
  'war.diff_balanced': { en: 'Even Match', zh: '激战', es: 'Parejo' },
  'war.diff_boss': { en: 'Tough Boss', zh: '强敌', es: 'Jefe' },
  'war.living_leads': {
    en: 'Living Strategos leads the clash!',
    zh: '当前由在世大将军率军冲阵！',
    es: '¡Tu Estratega vivo lidera la carga!',
  },
  'war.victory': { en: 'VICTORY!', zh: '远征大捷！', es: '¡VICTORIA!' },
  'war.defeat': { en: 'DEFEAT', zh: '远征惜败', es: 'DERROTA' },
  'war.return': { en: 'RETURN', zh: '返回周边战场', es: 'VOLVER' },
  'war.counter_win': { en: '▲ Counter +{pct}%', zh: '▲ 克制 +{pct}%', es: '▲ Ventaja +{pct}%' },
  'war.counter_lose': { en: '▼ Weak -25%', zh: '▼ 被克 -25%', es: '▼ Débil -25%' },
  'war.counter_even': { en: '• Neutral', zh: '• 均势', es: '• Neutro' },
  'war.foe_power': { en: 'FOE', zh: '敌方战力', es: 'PODER' },
  'war.reward_line': {
    en: '+{gold}G · +{packs}P · +{tribute}G/s',
    zh: '+{gold}G · +{packs}包 · +{tribute}G/s',
    es: '+{gold}G · +{packs}S · +{tribute}G/s',
  },
  'war.conquered': { en: 'DONE', zh: '已征服', es: 'HECHO' },
  'war.fight': { en: 'FIGHT', zh: '出征', es: 'ATACAR' },
  'war.power_head': {
    en: 'POWER · COUNCIL STRATEGOS & SS BATTLE SPIRIT',
    zh: '当前军力 · 军务大臣与出战 SS 英灵',
    es: 'PODER · ESTRATEGA Y ESPÍRITU SS DE BATALLA',
  },
  'war.militia': { en: 'Militia', zh: '边防队长', es: 'Milicia' },
  'war.auto_cast_tag': { en: 'Auto-Cast', zh: '自动释放', es: 'Auto-lanzar' },
  'war.passive_blessing': { en: 'Passive SS War Blessing', zh: '暂无 SS 主动英灵技', es: 'Bendición bélica pasiva SS' },
  'war.orders': { en: 'Orders {cur}/{max}', zh: '军令 {cur}/{max}', es: 'Órdenes {cur}/{max}' },
  'war.orders_regen': { en: '+1 in {sec}s', zh: '{sec}秒后 +1', es: '+1 en {sec}s' },
  'war.orders_full': { en: 'Full', zh: '已满', es: 'Lleno' },
  'war.map_hint': {
    en: 'TAP MAP STRONGHOLD OR CARD TO ATTACK',
    zh: '点击上方战区据点或下方敌邦直接出征',
    es: 'TOCA UNA FORTALEZA O TARJETA PARA ATACAR',
  },
  'war.scout': { en: 'Scout ({left})', zh: '侦察 ({left})', es: 'Explorar ({left})' },
  'war.ad_orders': { en: '+3 Orders', zh: '+3 军令', es: '+3 Órdenes' },
  'war.ad_refresh': { en: 'Refresh', zh: '刷新敌邦', es: 'Renovar' },
  'war.your_realm_map': { en: 'YOUR REALM', zh: '我方王都', es: 'TU REINO' },

  // === Crisis / Opportunity Modal ===
  'crisis.header': {
    en: 'MAJOR CRISIS · CHECK SEAT',
    zh: '重大危机 · 请核对负责官职属性',
    es: 'CRISIS MAYOR · REVISA EL ESCAÑO',
  },
  'crisis.header_good': {
    en: 'CONTINENTAL EVENT · CHECK SEAT',
    zh: '大陆奇遇 · 请核对负责官职属性',
    es: 'EVENTO CONTINENTAL · REVISA EL ESCAÑO',
  },
  'crisis.chance': { en: '{chance}% Chance', zh: '成功率 {chance}%', es: '{chance}% Éxito' },
  'crisis.check_line': {
    en: 'Check: {seat} [{stat}] · Now {holder} {score} / Need {req}',
    zh: '检定岗位：【{seat}】的【{stat}】 · 当前：{holder} {score} / 需达 {req}',
    es: 'Prueba: {seat} [{stat}] · Actual {holder} {score} / Req. {req}',
  },
  'crisis.vacant': { en: 'Vacant', zh: '空缺', es: 'Vacante' },
  'crisis.outcome_line': {
    en: 'Win: +{gold}G +{packs}P | Fail: -{pop}% Pop, -{goldLoss}% Gold',
    zh: '成功：+{gold}G +{packs}包 ｜ 失败：损失 {pop}% 人口与 {goldLoss}% 金币',
    es: 'Éxito: +{gold}G +{packs}S | Fallo: -{pop}% Pob., -{goldLoss}% Oro',
  },
  'crisis.execute': { en: 'EXECUTE', zh: '立即执行', es: 'EJECUTAR' },
  'crisis.risk_it': { en: 'RISK IT', zh: '强行执行 · 高风险', es: 'ARRIESGAR' },
  'crisis.swap_official': { en: 'Swap Official', zh: '先换官员', es: 'Cambiar' },
  'crisis.ad_aid': {
    en: 'Emergency Aid: 100% Resolve +1 Pack',
    zh: '紧急援助：看广告 100% 平息并获赠 1 卡包',
    es: 'Ayuda de emergencia: 100% éxito +1 Sobre',
  },

  // === Settlement Expansion & Wonders Modal ===
  'settlement.expand_title': {
    en: '▲ City Expansion Lv.{cur}{arrow}',
    zh: '▲ 重镇扩建 Lv.{cur}{arrow}',
    es: '▲ Expansión Urbana Nv.{cur}{arrow}',
  },
  'settlement.expand_sub': {
    en: 'Larger scale · Higher output',
    zh: '规模扩大 · 产出跃升',
    es: 'Mayor escala · Más producción',
  },
  'settlement.wonder_kicker': { en: 'CITY WORLD WONDER', zh: '城市专属世界奇观', es: 'MARAVILLA MUNDIAL' },
  'settlement.wonder_built': { en: 'BUILT', zh: '已建成', es: 'HECHA' },
  'settlement.wonder_build': { en: 'BUILD', zh: '建造奇观', es: 'CONSTRUIR' },
  'settlement.seat_vacant': {
    en: 'Seat currently vacant. Assign an official in their prime.',
    zh: '该重镇主官空缺，建议委任处于巅峰期的官员。',
    es: 'Escaño vacante. Asigna un oficial en su apogeo.',
  },
  'settlement.assign_seat': { en: 'Assign Seat', zh: '委任主官', es: 'Asignar' },
  'settlement.tech_tree': { en: 'Tech Tree', zh: '查看科技树', es: 'Tecnologías' },

  // === 6-Step Interactive Tutorial + First-Pull Hero Dossier Tutorial ===
  'tut.badge': {
    en: 'Chief Chronicler · {step} / {total}',
    zh: '首席史官引导 · {step} / {total}',
    es: 'Guía del Cronista · {step} / {total}',
  },
  'tut.skip': { en: 'Skip', zh: '跳过', es: 'Omitir' },
  'tut.next': { en: 'Next →', zh: '下一步 →', es: 'Siguiente →' },
  'tut.finish': { en: 'Begin Journey', zh: '开始征程', es: 'Comenzar' },
  'tut.gift_pop': { en: '+2 Starter Packs!', zh: '+2 新手启程卡包！', es: '¡+2 Sobres iniciales!' },

  'tut.step1_title': {
    en: 'Welcome to Your Miniature Continent',
    zh: '欢迎执掌微缩文明大陆',
    es: 'Bienvenido a tu Continente en Miniatura',
  },
  'tut.step1_body': {
    en: 'Drag across the sunlit map to explore 8 distinct 3D cities. Tap fields or bubbles for Gold, Pop & Science, and tap cities to expand or build Wonders.',
    zh: '拖动屏幕可自由巡游 8 座风貌各异的 3D 城邦，轻点草地或气泡即可收获金币、人口与科技；点击城镇还可扩建规模与建造奇观。',
    es: 'Arrastra el mapa para explorar 8 ciudades 3D. Toca el terreno o las burbujas para obtener oro, población y ciencia, y toca las ciudades para expandirlas o construir Maravillas.',
  },
  'tut.step2_title': {
    en: 'Tear Open Humanity Packs',
    zh: '核心爽点 · 撕开全人类卡包',
    es: 'Abre Sobres de la Humanidad',
  },
  'tut.step2_body': {
    en: 'Tap golden PACKS to recruit {count} real historical legends and millions of procedural citizens. Enjoy 5× Rapid Rips, Golden Jackpots, and permanent Sanctum rate upgrades!',
    zh: '点击金色「抽卡」招募 {count} 位真实历史名臣与千万种乐高平民。支持 5 包连撕与随机金光暴击，每抽 1 张牌圣坛都会升级永久涨爆率！',
    es: 'Toca SOBRES para reclutar {count} leyendas históricas reales y millones de ciudadanos. Disfruta de aperturas 5×, Premios Dorados y mejoras permanentes del Santuario.',
  },
  'tut.step3_title': {
    en: 'Council Seats, Training & Bonds',
    zh: '朝堂委任、历练与历史羁绊',
    es: 'Consejo, Entrenamiento y Vínculos',
  },
  'tut.step3_body': {
    en: 'Newly drawn heroes are born at Age 0 and grow into their historical prime. Seat 6 Council officials, train them with Gold, and unlock Historical Bonds to power up your realm!',
    zh: '新抽出的历史人物 0 岁降生、随年份步入巅峰。在「朝堂」委任六大官职、花金币历练升级，点亮名臣羁绊还能永久强化帝国！',
    es: 'Los héroes nacen con 0 años y crecen hasta su apogeo histórico. Asigna 6 escaños, entrénalos con oro y activa Vínculos Históricos para fortalecer tu reino.',
  },
  'tut.step4_title': {
    en: '3-Lane Tech Tree & City Evolution',
    zh: '三轨科技与城镇二阶进化',
    es: 'Tecnología en 3 Vías y Evolución',
  },
  'tut.step4_body': {
    en: 'Research Civic, Science, and Military milestones in Tech. Trigger Eurekas for -40% costs and evolve your towns into grand Tier-2 landmarks right on the map!',
    zh: '在「科技」点亮民生、科文、军事里程碑，达成尤里卡条件费用立减 40%，让西原风车、观星学城、北隘堡与海港进化为宏伟二阶建筑！',
    es: 'Investiga hitos cívicos, científicos y militares en Tecnología. Activa Eurekas con -40% de coste y evoluciona tus ciudades a monumentos de nivel 2 en el mapa.',
  },
  'tut.step5_title': {
    en: 'Formation Counters & 3D Diorama War',
    zh: '阵型克制与 3D 沙盘征战',
    es: 'Formaciones y Batallas en Diorama 3D',
  },
  'tut.step5_body': {
    en: 'Counter rival strongholds and Great Empires with Shield Wall, Cavalry, or Volley. Ordinary mortals have no combat skills — only ascended SS Eternal Spirits deploy with active Ultimates!',
    zh: '在「征战」用重盾、铁骑、弓炮克制敌邦与霸主帝国赢取卡包。普通在世人物无战斗技能，唯有寿终觉醒的 SS 英灵可携专属英灵技参战！',
    es: 'Contrarresta rivales y Grandes Imperios con Muro, Caballería o Descarga. Los mortales no tienen habilidades de combate: ¡solo los Espíritus Eternos SS luchan con habilidades definitivas!',
  },
  'tut.step6_title': {
    en: 'Settings, Seasons & Auto-Save',
    zh: '一切设置与跨端自动存档',
    es: 'Ajustes, Estaciones y Guardado',
  },
  'tut.step6_body': {
    en: 'Follow milestone quests below the map for steady Packs. Speed, audio, seasons, language (EN / ZH / ES), and cloud/local saves live inside Settings.',
    zh: '地图下方连环目标随时送卡包；倍速、音效、四季切换、多语言、重温引导与本地/小游戏存档都在「⚙ 设置」里。',
    es: 'Completa objetivos bajo el mapa para ganar sobres. Velocidad, audio, estaciones, idioma (EN / ZH / ES) y guardado viven en Ajustes.',
  },
  'tut.step6_cta': {
    en: 'Claim +2 Packs & Start ✦',
    zh: '领取 +2 卡包启程 ✦',
    es: 'Reclamar +2 Sobres ✦',
  },

  'tut.dossier_badge': {
    en: '✦ Chronicler’s Secret · Legend Discovered',
    zh: '✦ 史官秘录 · 发现历史名臣',
    es: '✦ Crónica Secreta · Leyenda Descubierta',
  },
  'tut.dossier_title': {
    en: 'Tap to inspect {name}’s Dossier',
    zh: '轻点查看【{name}】生平档案',
    es: 'Toca para ver el archivo de {name}',
  },
  'tut.dossier_body': {
    en: 'Every historical legend and citizen features a full-body portrait, real era dates, milestone biography, 6-stat radar, and life peak curve. Tap the highlighted card to explore!',
    zh: '每位历史名臣与随机平民都藏有专属全身立绘、真实生卒年代、人生高光列传、六维雷达与成长巅峰曲线，直接点击高亮卡牌即可翻阅！',
    es: 'Cada leyenda y ciudadano incluye retrato completo, época real, hito histórico, radar de 6 atributos y curva de apogeo. ¡Toca la carta resaltada para explorar!',
  },
  'tut.dossier_skip': { en: 'Later', zh: '稍后再看', es: 'Más tarde' },
  'tut.dossier_open': { en: 'Open Dossier →', zh: '翻阅档案 →', es: 'Ver archivo →' },

  // === Settings TikTok Shortcuts Card & Quiet Footer ===
  'settings.group_tt': {
    en: 'TikTok Minis Shortcuts',
    zh: 'TikTok 小游戏福利',
    es: 'Atajos de TikTok Minis',
  },
  'settings.tt_desktop': {
    en: 'Add to Desktop',
    zh: '添加到桌面',
    es: 'Añadir al inicio',
  },
  'settings.tt_desktop_sub': {
    en: 'One-tap home shortcut · +2 Packs',
    zh: '一键直达文明大陆 · 领 +2 卡包',
    es: 'Acceso directo · +2 Sobres',
  },
  'settings.tt_desktop_btn': {
    en: '+2 Packs',
    zh: '+2 卡包',
    es: '+2 Sobres',
  },
  'settings.tt_desktop_done': {
    en: 'Added ✓',
    zh: '已添加 ✓',
    es: 'Añadido ✓',
  },
  'settings.tt_sidebar': {
    en: 'Pin to Sidebar',
    zh: '收藏到侧边栏',
    es: 'Fijar en barra lateral',
  },
  'settings.tt_sidebar_sub': {
    en: 'Re-enter from Sidebar daily · +2 Packs',
    zh: '从侧边栏回访每日领 +2 卡包',
    es: 'Entra desde la barra lateral · +2 Sobres',
  },
  'settings.tt_sidebar_btn': {
    en: '+2 Packs',
    zh: '+2 卡包',
    es: '+2 Sobres',
  },
  'settings.tt_sidebar_claim': {
    en: 'Claim +2P',
    zh: '领取 +2 包',
    es: 'Cobrar +2S',
  },
  'settings.tt_sidebar_done': {
    en: 'Claimed ✓',
    zh: '已领取 ✓',
    es: 'Cobrado ✓',
  },
  'settings.version_footer': {
    en: 'Chronicle Polis · v1.0',
    zh: '文明群星 · v1.0',
    es: 'Chronicle Polis · v1.0',
  },

  // === Tech Breakthrough Optional Map Jump ===
  'tech.stay_here': {
    en: 'Stay Here',
    zh: '留在科技树',
    es: 'Quedarse aquí',
  },

  // === Rewarded Ad Result Bottom Sheet ===
  'ad_result.success_title': {
    en: '✦ Ad Reward Claimed!',
    zh: '✦ 广告奖励已到账',
    es: '✦ ¡Recompensa recibida!',
  },
  'ad_result.success_sub': {
    en: 'Thank you for watching. Your rewards have been added to your realm!',
    zh: '感谢完整观看激励视频，奖励已立即发放至你的城邦！',
    es: 'Gracias por ver el anuncio. ¡Tus recompensas ya están en tu reino!',
  },
  'ad_result.success_cta': {
    en: 'Awesome',
    zh: '收下',
    es: '¡Genial!',
  },
  'ad_result.cancelled_title': {
    en: 'Ad Closed Early',
    zh: '未完整观看广告',
    es: 'Anuncio cerrado antes',
  },
  'ad_result.cancelled_body': {
    en: 'Please watch the full video to completion to unlock your reward.',
    zh: '需完整观看激励视频才能获得奖励，随时可重新观看。',
    es: 'Mira el anuncio completo hasta el final para recibir la recompensa.',
  },
  'ad_result.cancelled_retry': {
    en: 'Watch Again',
    zh: '重新观看',
    es: 'Ver de nuevo',
  },
  'ad_result.failed_title': {
    en: 'Ad Unavailable',
    zh: '广告加载失败',
    es: 'Anuncio no disponible',
  },
  'ad_result.failed_body': {
    en: 'No video ad could be loaded right now. Check your connection and try again.',
    zh: '当前暂无可用广告，请检查网络后稍后重试。',
    es: 'No se pudo cargar el anuncio ahora. Comprueba tu conexión e inténtalo de nuevo.',
  },
  'ad_result.failed_busy': {
    en: 'Another ad is already loading. Please try again in a moment.',
    zh: '广告正在加载中，请稍候片刻再试。',
    es: 'Ya se está cargando otro anuncio. Inténtalo en un momento.',
  },
  'ad_result.failed_retry': {
    en: 'Retry',
    zh: '重试',
    es: 'Reintentar',
  },
  'ad_result.close': {
    en: 'Close',
    zh: '关闭',
    es: 'Cerrar',
  },
  'ad_result.cancel': {
    en: 'Close',
    zh: '取消',
    es: 'Cerrar',
  },
  'ad_reward.extra_packs': {
    en: '+4 Humanity Packs',
    zh: '+4 全人类卡包',
    es: '+4 Sobres Humanidad',
  },
  'ad_reward.daily_double': {
    en: '+5 Bonus Packs',
    zh: '+5 翻倍卡包',
    es: '+5 Sobres extra',
  },
  'ad_reward.offline_2x': {
    en: '2× Offline Earnings',
    zh: '2× 双倍离线收益',
    es: '2× Ganancias sin conexión',
  },
  'ad_reward.crisis_resolved': {
    en: 'Crisis Resolved 100%',
    zh: '100% 平息危机',
    es: 'Crisis resuelta 100%',
  },
  'ad_reward.plus_1_pack': {
    en: '+1 Pack',
    zh: '+1 卡包',
    es: '+1 Sobre',
  },
  'ad_reward.extend_reign': {
    en: '+15y Lifespan · +10y Peak',
    zh: '寿命 +15 载 · 巅峰 +10 载',
    es: '+15a Vida · +10a Cima',
  },
  'ad_reward.war_orders': {
    en: '+3 War Orders',
    zh: '+3 出征军令',
    es: '+3 Órdenes de guerra',
  },
  'ad_reward.scout_refresh': {
    en: 'Rivals Refreshed',
    zh: '刷新全部敌邦',
    es: 'Rivales renovados',
  },
  'ad_reward.checkin_2x': {
    en: '2× Daily Check-In Reward',
    zh: '2× 双倍签到奖励',
    es: '2× Bono de asistencia',
  },

  // === 7-Day Daily Check-In Bottom Sheet ===
  'checkin.kicker': {
    en: '✦ 7-DAY CHRONICLE CHECK-IN',
    zh: '✦ 七日文明签到',
    es: '✦ ASISTENCIA DE 7 DÍAS',
  },
  'checkin.title': {
    en: 'Daily Check-In Success!',
    zh: '次日签到成功！',
    es: '¡Asistencia diaria lista!',
  },
  'checkin.title_day1': {
    en: 'Daily Check-In Ready',
    zh: '今日签到领豪礼',
    es: 'Bono diario disponible',
  },
  'checkin.title_sidebar': {
    en: 'Sidebar Return Check-In!',
    zh: '侧边栏回归签到成功！',
    es: '¡Regreso desde barra lateral!',
  },
  'checkin.sub': {
    en: 'Day {day} of 7 · Return every day for escalating Packs & Gold',
    zh: '第 {day}/7 天 · 连续签到解锁丰厚卡包与金币',
    es: 'Día {day} de 7 · Vuelve cada día para mejores premios',
  },
  'checkin.day_short': {
    en: 'D{day}',
    zh: '第{day}天',
    es: 'D{day}',
  },
  'checkin.today': {
    en: 'TODAY',
    zh: '今日',
    es: 'HOY',
  },
  'checkin.claim': {
    en: 'Claim +{packs}P & +{gold}G',
    zh: '领取 +{packs}包 · +{gold}G',
    es: 'Cobrar +{packs}S y +{gold}G',
  },
  'checkin.claim_2x': {
    en: '2× Reward via Ad (+{packs}P · +{gold}G)',
    zh: '看视频双倍领 (+{packs}包 · +{gold}G)',
    es: '2× con Anuncio (+{packs}S · +{gold}G)',
  },
  'checkin.done': {
    en: 'Checked In Today ✓',
    zh: '今日已签到 ✓',
    es: 'Completado hoy ✓',
  },
  'checkin.hud_ready': {
    en: 'Day {day} Gift!',
    zh: '第{day}日签到!',
    es: '¡Día {day}!',
  },
  'checkin.hud_done': {
    en: 'Check-In ✓',
    zh: '已签到 ✓',
    es: 'Día ✓',
  },

  // === Top-Level Realm HUD Perks & Daily Pack Showcase ===
  'perk.desktop_label': { en: 'Desktop', zh: '加桌面', es: 'Inicio' },
  'perk.desktop_badge': { en: '+{packs}P', zh: '+{packs}包', es: '+{packs}S' },
  'perk.desktop_done': { en: 'Desktop', zh: '已加桌', es: 'Inicio' },
  'perk.sidebar_label': { en: 'Sidebar', zh: '侧边栏', es: 'Barra' },
  'perk.sidebar_badge': { en: '+{packs}P', zh: '+{packs}包', es: '+{packs}S' },
  'perk.sidebar_ready': { en: 'Claim', zh: '领奖励', es: 'Cobrar' },
  'perk.sidebar_done': { en: 'Sidebar', zh: '侧边栏', es: 'Barra' },
  'perk.daily_label': { en: 'Daily Packs', zh: '每日领卡包', es: 'Sobres Hoy' },
  'perk.daily_done': { en: 'Claimed', zh: '已领卡包', es: 'Cobrado' },

  // === Daily First-Launch Perk Spotlight Gesture Guide ===
  'perk_guide.badge': {
    en: '✦ Daily Perk Guide',
    zh: '✦ 每日专属福利引导',
    es: '✦ Guía de Bono Diario',
  },
  'perk_guide.desktop_title': {
    en: 'Add to Desktop · Free +2 Packs!',
    zh: '添加到桌面 · 免费领 +2 卡包！',
    es: '¡Añade al Inicio · +2 Sobres!',
  },
  'perk_guide.desktop_body': {
    en: 'Add Chronicle Polis to your home screen for one-tap access and claim +2 Humanity Packs & +250 Gold right away!',
    zh: '添加到桌面，免费领 +2 全人类卡包与 +250 金币，下次从桌面一键秒开文明大陆！',
    es: 'Añade Chronicle Polis a tu pantalla de inicio para volver en un toque y reclamar +2 sobres y +250 de oro.',
  },
  'perk_guide.sidebar_title': {
    en: 'Pin to Sidebar · Free +2 Packs!',
    zh: '收藏到侧边栏 · 免费领 +2 卡包！',
    es: '¡Fija en Barra · +2 Sobres!',
  },
  'perk_guide.sidebar_body': {
    en: 'Pin Chronicle Polis to your TikTok Sidebar for instant one-tap revisit and claim +2 Humanity Packs & +250 Gold!',
    zh: '收藏到侧边栏，下次一键秒开领 +2 全人类卡包与 +250 金币！',
    es: 'Guarda Chronicle Polis en la barra lateral de TikTok para volver al instante y reclamar +2 sobres y +250 de oro.',
  },
  'perk_guide.cta': {
    en: 'Add Now ✦',
    zh: '立即去添加 ✦',
    es: 'Añadir ya ✦',
  },
  'perk_guide.later': {
    en: 'Later',
    zh: '以后再说',
    es: 'Luego',
  },

  // === Celebratory Daily Pack Claim Hero Banner ===
  'checkin.hero_kicker': {
    en: '✦ DAY {day} FREE PACK GIFT',
    zh: '✦ 第 {day} 天每日领卡包',
    es: '✦ REGALO DÍA {day}',
  },
  'checkin.hero_kicker_sidebar': {
    en: '✦ SIDEBAR BONUS · DAY {day}',
    zh: '✦ 侧边栏回归 · 第 {day} 天',
    es: '✦ BONO BARRA · DÍA {day}',
  },
  'checkin.hero_headline': {
    en: 'FREE +{packs} HUMANITY PACKS!',
    zh: '免费领 +{packs} 全人类卡包！',
    es: '¡+{packs} SOBRES GRATIS!',
  },
  'checkin.hero_claimed_headline': {
    en: 'TODAY’S +{packs} PACKS CLAIMED!',
    zh: '今日 +{packs} 全人类卡包已到账！',
    es: '¡+{packs} SOBRES COBRADOS HOY!',
  },
  'checkin.hero_gold_pill': {
    en: '+{gold}G BONUS',
    zh: '加赠 +{gold}G 金币',
    es: '+{gold}G EXTRA',
  },
  'checkin.day_progress': {
    en: 'Day {day}/7',
    zh: '第 {day}/7 天',
    es: 'Día {day}/7',
  },
  'checkin.ready_tag': {
    en: 'READY',
    zh: '可领',
    es: 'LISTO',
  },
  'checkin.claim_big': {
    en: 'CLAIM +{packs} PACKS',
    zh: '立即领取 +{packs} 卡包',
    es: 'COBRAR +{packs} SOBRES',
  },
  'checkin.claim_big_sub': {
    en: 'Includes +{gold} Gold Bonus',
    zh: '同步到账 +{gold} 金币',
    es: 'Incluye +{gold} de Oro',
  },
  'checkin.claim_2x_big': {
    en: 'AD 2× Claim (+{packs} Packs · +{gold}G)',
    zh: 'AD 双倍领取 (+{packs} 卡包 · +{gold}G)',
    es: 'AD 2× Cobrar (+{packs} Sobres · +{gold}G)',
  },

  // === Unified SS-Spirit-Only Skill Copy (Dossier & Council Pantheon) ===
  'card.council_trait_kicker': {
    en: 'COUNCIL TRAIT · NO COMBAT SKILL',
    zh: '治国特性 · 普通人物无战斗技能',
    es: 'RASGO DE CONSEJO · SIN HABILIDAD DE COMBATE',
  },
  'card.ss_trait_kicker': {
    en: 'SS LEGACY TRAIT · ASCENDS AT END OF LIFE',
    zh: 'SS 传奇特性 · 寿终后化作永恒英灵',
    es: 'RASGO LEGADO SS · ASCIENDE AL FINAL DE LA VIDA',
  },
  'card.spirit_trait_kicker': {
    en: '✦ ETERNAL SPIRIT BLESSING',
    zh: '✦ 永恒英灵永久护佑',
    es: '✦ BENDICIÓN DE ESPÍRITU ETERNO',
  },
  'card.spirit_skill_locked': {
    en: '✦ Spirit Skill (Unlocks on Ascension): {skill}',
    zh: '✦ 英灵技（寿终化灵后解锁参战）：{skill}',
    es: '✦ Habilidad de Espíritu (al Ascender): {skill}',
  },
  'card.spirit_skill_active': {
    en: '⚔ Active Spirit Ultimate · Ready for War: {skill}',
    zh: '⚔ 已觉醒英灵技 · 可率军出征：{skill}',
    es: '⚔ Habilidad Activa · Lista para Batalla: {skill}',
  },
  'council.spirit_only_war_rule': {
    en: '⚔ ONLY SS Eternal Spirits deploy into War with active Combat Skills',
    zh: '⚔ 唯有 SS 永恒英灵可携专属英灵技率军出征 · 普通人物无战斗技',
    es: '⚔ SOLO los Espíritus Eternos SS combaten con Habilidades Activas',
  },
  'council.pantheon_empty_title': {
    en: 'The Pantheon Awaits Its First Spirit',
    zh: '英灵殿虚位以待',
    es: 'El Panteón Espera su Primer Espíritu',
  },
  'council.pantheon_empty_body': {
    en: 'When your first living SS Legend completes their mortal lifespan, they ascend here as an Eternal Spirit and unlock their Battle Ultimate!',
    zh: '当你的第一位 SS 传奇人物寿终正寝后，将化作永恒英灵入驻此殿，解锁专属战斗英灵技并亲自率军出征！',
    es: 'Cuando tu primera leyenda SS complete su vida mortal, ascenderá aquí como Espíritu Eterno y desbloqueará su habilidad definitiva de batalla.',
  },

  // === First Eternal Spirit Ascension Guidance Bottom Sheet ===
  'spirit_guide.sheet_title': {
    en: 'ETERNAL SPIRIT AWAKENED',
    zh: '首位英灵觉醒指引',
    es: 'ESPÍRITU ETERNO DESPERTADO',
  },
  'spirit_guide.awakened_badge': {
    en: 'ETERNAL SPIRIT AWAKENED',
    zh: '英灵觉醒 · 永驻英灵殿',
    es: 'ESPÍRITU ETERNO DESPERTADO',
  },
  'spirit_guide.lifespan_sub': {
    en: 'Lived {years}y · Ascended into an Eternal Spirit',
    zh: '享年 {years} 载 · 寿终正寝 · 化作永恒英灵',
    es: 'Vivió {years} años · Ascendió a Espíritu Eterno',
  },
  'spirit_guide.card1_title': {
    en: 'Mortal Life Ends, Spirit Endures',
    zh: '寿命已尽，英灵永存',
    es: 'La Vida Termina, el Espíritu Perdura',
  },
  'spirit_guide.card1_body': {
    en: 'When mortal years end, your SS Legend never disappears — they ascend to the Pantheon as an Eternal Spirit blessing your entire realm forever.',
    zh: '寿终正寝后人物不会消失，将化作永恒 SS 英灵永驻英灵殿，永久庇佑全大陆发展与征战。',
    es: 'Al terminar su vida mortal, tu leyenda SS no desaparece: asciende al Panteón como Espíritu Eterno que bendice tu reino para siempre.',
  },
  'spirit_guide.card2_title': {
    en: 'Only Spirits Fight with Skills',
    zh: '唯有英灵可携技参战',
    es: 'Solo los Espíritus Luchan con Habilidades',
  },
  'spirit_guide.card2_body': {
    en: 'Ordinary living figures govern Council seats and have NO combat skills. Only awakened SS Eternal Spirits can lead armies into War with skills!',
    zh: '普通在世人物仅负责治国理政、没有战斗技能；唯有觉醒的 SS 英灵才能亲自率军出征、释放大招！',
    es: 'Los personajes vivos solo gobiernan el Consejo y no tienen habilidades de combate. ¡Solo los Espíritus Eternos SS lideran batallas con habilidades!',
  },
  'spirit_guide.card3_title': {
    en: 'Signature Spirit Ultimate Unlocked',
    zh: '专属英灵技已解锁',
    es: 'Habilidad Definitiva de Espíritu Desbloqueada',
  },
  'spirit_guide.counter_tip': {
    en: 'Perfect Counter: 1.6× Crit & Stun',
    zh: '完美破招 1.6× 暴击眩晕',
    es: 'Contragolpe perfecto: 1.6× Crítico y Aturde',
  },
  'spirit_guide.btn_pantheon': {
    en: 'View Pantheon',
    zh: '查看英灵殿',
    es: 'Ver Panteón',
  },
  'spirit_guide.btn_battle': {
    en: 'Battle with Spirit ⚔',
    zh: '携英灵出征 ⚔',
    es: 'Batallar con Espíritu ⚔',
  },
  'war.att_vassal': { en: 'Vassal', zh: '附庸', es: 'Vasallo' },
  'war.att_friendly': { en: 'Friendly', zh: '友好', es: 'Amistoso' },
  'war.att_hostile': { en: 'Hostile', zh: '敌对', es: 'Hostil' },
  'war.att_guarded': { en: 'Guarded', zh: '戒备', es: 'Receloso' },
  'war.dip_trade_on': { en: '✓ Trade', zh: '✓ 商队中', es: '✓ Ruta' },
  'war.dip_trade': { en: 'Trade {cur}/{max}', zh: '商队 {cur}/{max}', es: 'Ruta {cur}/{max}' },
  'war.dip_pact_on': { en: '✓ +16% Sci', zh: '✓ 科研+16%', es: '✓ +16% Cie' },
  'war.dip_pact': { en: 'Pact {cost}G', zh: '协定 {cost}G', es: 'Pacto {cost}G' },
  'war.dip_tribute': { en: 'Tribute +1P', zh: '索贡 +1包', es: 'Tributo +1S' },
  'policy.mastered': { en: '★ MASTERED', zh: '★ 圆满', es: '★ DOMINADA' },
  'policy.adopted': { en: '✓ ACTIVE', zh: '✓ 已采纳', es: '✓ ACTIVA' },
  'policy.auto_finisher': { en: 'AUTO', zh: '圆满赠予', es: 'AUTO' },
  'policy.locked': { en: 'LOCKED', zh: '前置未启', es: 'BLOQ.' },
  'pack.new_tag': { en: '✦ NEW {rarity} ✦', zh: '✦ 全新 {rarity} ✦', es: '✦ NUEVO {rarity} ✦' },
  'pack.new_banner': { en: '✦ NEW {rarity} · {name} ✦', zh: '✦ 全新 {rarity} · {name} ✦', es: '✦ NUEVO {rarity} · {name} ✦' },
  'war.spirit_switch': { en: 'Switch ({count}) ▾', zh: '切换英灵 ({count}) ▾', es: 'Cambiar ({count}) ▾' },
  'war.spirit_picker_title': { en: 'SELECT BATTLE SPIRIT', zh: '选择出战英灵', es: 'ELEGIR ESPÍRITU DE BATALLA' },
  'war.spirit_picker_sub': {
    en: 'Tap any Spirit card to inspect full skills & 6-Stat Radar, or deploy for War.',
    zh: '点击英灵卡查看完整技能与六维图，或直接设为出战。',
    es: 'Toca un Espíritu para ver habilidades y radar, o despliégalo en guerra.',
  },
  'war.spirit_deployed': { en: '✓ DEPLOYED', zh: '✓ 已出战', es: '✓ ACTIVO' },
  'war.spirit_deploy_btn': { en: 'DEPLOY ⚔', zh: '设为出战 ⚔', es: 'DESPLEGAR ⚔' },
  'war.spirit_detail_btn': { en: 'Details ›', zh: '详情 ›', es: 'Detalle ›' },
  'war.spirit_dmg_pill': { en: '⚔ DMG {pct}%', zh: '⚔ 伤害 {pct}%', es: '⚔ DAÑO {pct}%' },
  'war.spirit_heal_pill': { en: '✚ HEAL +{pct}%', zh: '✚ 回血 +{pct}%', es: '✚ CURA +{pct}%' },
  'war.spirit_counter_pill': { en: '⚡ Counter 1.6×', zh: '⚡ 破招 1.6×', es: '⚡ Contra 1.6×' },
  'war.spirit_combo_tag': { en: '⚡ Combo +{pct}% · {partner}', zh: '⚡ 合击 +{pct}% · {partner}', es: '⚡ Combo +{pct}% · {partner}' },
  'war.spirit_empty': {
    en: 'No SS Eternal Spirits yet — SS legends awaken into the Pantheon when their mortal reign ends.',
    zh: '英灵殿尚无已觉醒的 SS 英灵，在世 SS 名臣寿终后将化作永恒英灵解锁战斗绝技。',
    es: 'Aún no hay Espíritus Eternos SS: las leyendas SS ascienden al Panteón al concluir su vida mortal.',
  },
  'war.spirit_badge': { en: '⚔ WAR', zh: '⚔ 出战', es: '⚔ BAT.' },
  'trait.eff_army_bonus': { en: 'War Power', zh: '战争战力', es: 'Poder Bélico' },
  'trait.eff_sci_bonus': { en: 'City Science', zh: '城邦科技', es: 'Ciencia' },
  'trait.eff_gold_bonus': { en: 'Trade Gold', zh: '商贸金币', es: 'Oro Comercial' },
  'trait.eff_pop_bonus': { en: 'Pop Cap', zh: '人口上限', es: 'Límite Pob.' },
  'trait.eff_crisis_shield': { en: 'Crisis Shield', zh: '危机减损', es: 'Escudo Crisis' },
  'trait.eff_build_speed': { en: 'Realm Growth', zh: '疆域建设', es: 'Crecimiento' },
  'card.deploy_spirit_title': { en: 'War Battle Spirit', zh: '征战出战英灵', es: 'Espíritu de Batalla' },
  'card.deploy_spirit_sub_on': { en: 'Currently leading your armies in War', zh: '当前正率军出征，战斗中释放专属绝技', es: 'Liderando actualmente tus ejércitos en Guerra' },
  'card.deploy_spirit_sub_off': { en: 'Assign to lead battles with signature Ultimate', zh: '设为出战后将在征战中亲自率军并施放大招', es: 'Asigna para liderar batallas con su Definitiva' },
  'card.spirit_blessing_active': { en: 'Active Lv.{lv} Blessing: {eff} +{pct}%', zh: '当前 Lv.{lv} 生效：{eff} +{pct}%', es: 'Bendición Nv.{lv}: {eff} +{pct}%' },
  'war.spirit_stat_scale': { en: '{stat} {val} → {dmg}% DMG', zh: '{stat}{val} 加成 · 伤害 {dmg}%', es: '{stat} {val} → {dmg}% DAÑO' },
  'war.boss_counter_match': { en: '✓ Boss Counter', zh: '✓ 克制霸主', es: '✓ Contrarresta' },
  'war.status_shield': { en: '🛡 Shield', zh: '🛡 圣盾', es: '🛡 Escudo' },
  'war.status_aura': { en: '👑 Mandate', zh: '👑 御阵', es: '👑 Mandato' },
  'war.status_sunder': { en: '💥 Sunder', zh: '💥 破甲', es: '💥 Fractura' },
  'war.status_burn': { en: '🔥 Burn', zh: '🔥 灼烧', es: '🔥 Fuego' },
  'war.status_slow': { en: '❄ Slow', zh: '❄ 迟缓', es: '❄ Lento' },
  'war.status_frenzy': { en: '💢 Frenzy', zh: '💢 狂暴', es: '💢 Frenesí' },
  'war.status_barrier': { en: '❖ Barrier', zh: '❖ 符盾', es: '❖ Barrera' },
  'ideology.tab': { en: 'Ideology', zh: '意识形态', es: 'Ideología' },
  'ideology.sub': {
    en: 'Choose 1 exclusive Imperial Ideology from Age III onward. Switching costs Culture.',
    zh: '第 3 纪元解锁 · 三大意识形态互斥只能择一，切换需消耗文化。',
    es: 'Desde Era III elige 1 Ideología exclusiva. Cambiar cuesta Cultura.',
  },
  'ideology.locked': {
    en: 'Unlocks at Age III (Classical Kingdom)',
    zh: '第 3 纪元「古典王国」解锁意识形态抉择',
    es: 'Se desbloquea en Era III (Reino Clásico)',
  },
  'ideology.active': { en: '✓ ADOPTED', zh: '✓ 当前国策', es: '✓ ACTIVA' },
  'ideology.adopt': { en: 'Adopt Free', zh: '免费确立', es: 'Adoptar' },
  'ideology.switch': { en: 'Switch ({cost} ✦)', zh: '改制 ({cost} ✦)', es: 'Cambiar ({cost} ✦)' },
  'origin.modal_title': { en: 'CHOOSE CIVILIZATION ORIGIN', zh: '选择文明起源', es: 'ELIGE TU ORIGEN' },
  'origin.modal_sub': {
    en: 'Each origin reshapes your strategy with unique strengths & trade-offs.',
    zh: '每个文明起源都拥有独特流派优势与代价，决定你的立国路线。',
    es: 'Cada origen define tu estrategia con ventajas y costes únicos.',
  },
  'origin.dynasty_sub': {
    en: 'Dynasty {num}: Carry top 3 SS Spirits & Codex into a tougher era (+{pct}% Legacy)!',
    zh: '第 {num} 周目轮回：保留最强 3 位 SS 英灵与图鉴，全产出 +{pct}% 且强敌升级！',
    es: 'Dinastía {num}: conservas tus 3 mejores Espíritus SS y Códice (+{pct}% Legado).',
  },
  'origin.start_btn': { en: 'Found Civilization ▶', zh: '以此起源立国 ▶', es: 'Fundar Civilización ▶' },
  'origin.dynasty_start_btn': { en: 'Ascend Dynasty ▶', zh: '开启新王朝轮回 ▶', es: 'Ascender Dinastía ▶' },
  'dynasty.card_title': { en: '✦ Dynasty Ascension (New Game+)', zh: '✦ 王朝轮回 · 开启高难新周目', es: '✦ Ascenso Dinástico (Nueva Partida+)' },
  'dynasty.card_sub': {
    en: 'Keep top 3 SS Spirits, Codex & Sanctum · Gain permanent +15% Legacy & stronger Empires.',
    zh: '保留最强 3 位 SS 英灵、图鉴与圣坛等级，永久追加 +15% 遗产并提升强敌挑战。',
    es: 'Conserva 3 Espíritus SS, Códice y Santuario · +15% Legado y rivales más fuertes.',
  },
  'dynasty.locked': {
    en: 'Claim 1 Victory or reach Age VI to unlock Dynasty Ascension',
    zh: '达成任意 1 项史诗胜利或步入第 6 纪元即可解锁王朝轮回',
    es: 'Logra 1 Victoria o alcanza Era VI para desbloquear el Ascenso',
  },
  'dynasty.btn': { en: 'Ascend →', zh: '开启轮回 →', es: 'Ascender →' },
  'hud.upkeep_label': { en: 'Upkeep -{val}/s', zh: '维护 -{val}/s', es: 'Mant. -{val}/s' },
};

/**
 * Translates a UI dictionary key with optional `{param}` interpolation.
 * Falls back cleanly: activeLang -> en -> key.
 */
export function tr(key: string, params?: Record<string, string | number>, lang?: Lang): string {
  const active = lang ? normalizeLang(lang) : globalLang;
  const entry = UI_STRINGS[key];
  let out = entry ? entry[active] || entry.en || key : key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      out = out.split(`{${k}}`).join(String(v));
    }
  }
  return out;
}
