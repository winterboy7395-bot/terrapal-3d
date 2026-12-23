// TerraPal v3.1 — 게임 전역 설정, 상성표, 제작/건축 레시피, 에디션 프리셋
export const VERSION = 'v3.1';
export const SAVE_KEY = 'terrapal_save_v1_2';

export const WORLD_RADIUS = 115;
export const DAY_CYCLE_SEC = 90;

export const EDITION_PRESETS = {
  pc: {
    id: 'pc',
    label: 'PC 에디션',
    shadowMapSize: 1024,
    pixelRatioCap: 1.75,
    fov: 54,
    camDistDefault: 14,
    camDistMin: 6,
    camDistMax: 26,
    maxWild: 16,
    maxResources: 44,
    fogNear: 52,
    fogFar: 138,
    touchUI: false,
  },
  mobile: {
    id: 'mobile',
    label: '모바일 에디션',
    shadowMapSize: 512,
    pixelRatioCap: 1.5,
    fov: 58,
    camDistDefault: 15,
    camDistMin: 7,
    camDistMax: 24,
    maxWild: 12,
    maxResources: 34,
    fogNear: 44,
    fogFar: 118,
    touchUI: true,
  },
};

export const TYPE_COLORS = {
  풀: '#34d399',
  불: '#fb923c',
  물: '#38bdf8',
  바위: '#a8a29e',
  전기: '#facc15',
  얼음: '#67e8f9',
  어둠: '#818cf8',
};

export const TYPE_STRONG = {
  풀: ['물', '바위'],
  불: ['풀', '얼음'],
  물: ['불', '바위'],
  바위: ['불', '전기'],
  전기: ['물'],
  얼음: ['풀', '바위'],
  어둠: ['풀', '얼음'],
};

export const RECIPES = [
  { id: 'sphere', name: '테라 스피어', desc: '크리처 포획용 구체 (+2)', cost: { wood: 1, stone: 2 }, reward: { spheres: 2 }, icon: '🔮' },
  { id: 'berry_meal', name: '열매 구이', desc: 'HP 55 & 스태미나 회복', cost: { berry: 3 }, reward: { heal: 55 }, icon: '🍲' },
  { id: 'sword_up', name: '공격력 강화석', desc: '플레이어 공격력 +4', cost: { wood: 3, stone: 4 }, reward: { atkUp: 4 }, icon: '⚔️' },
];

export const BUILDINGS = [
  { id: 'campfire', name: '모닥불', glb: 'assets/glb/campfire.glb', desc: '밤에 주변을 밝히고 체력을 천천히 회복', cost: { wood: 4, stone: 2 }, icon: '🔥' },
  { id: 'workbench', name: '작업대', glb: 'assets/glb/workbench.glb', desc: '제작 효율을 높여주는 거점 설비', cost: { wood: 6, stone: 3 }, icon: '🛠️' },
  { id: 'berry_farm', name: '열매 밭', glb: 'assets/glb/berry_farm.glb', desc: '15초마다 열매가 자라는 자동 농장', cost: { wood: 5, berry: 3 }, icon: '🍓' },
  { id: 'rest_tent', name: '휴식 텐트', glb: 'assets/glb/rest_tent.glb', desc: '상호작용 시 HP 전량 회복 & 아침으로 스킵', cost: { wood: 8, stone: 4 }, icon: '⛺' },
];

export function getTypeMult(atkType, defType) {
  if (!atkType || !defType) return 1.0;
  if ((TYPE_STRONG[atkType] || []).includes(defType)) return 1.35;
  if ((TYPE_STRONG[defType] || []).includes(atkType)) return 0.78;
  return 1.0;
}

export function getRarityBadgeColor(rarity) {
  switch (rarity) {
    case '전설': return '#f59e0b';
    case '영웅': return '#c084fc';
    case '희귀': return '#38bdf8';
    default: return '#94a3b8';
  }
}
