// TerraPal v3.0 — localStorage 자동 저장/불러오기 (v1.1~v2.3 세이브 호환)
import { SAVE_KEY } from './config.js';

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    return data;
  } catch (err) {
    console.warn('[Storage] load failed:', err);
    return null;
  }
}

export function saveState(state) {
  try {
    const payload = {
      v: '3.0',
      savedAt: Date.now(),
      player: {
        hp: state.player.hp,
        maxHp: state.player.maxHp,
        atk: state.player.atk,
        level: state.player.level,
        xp: state.player.xp,
        x: Math.round(state.player.x * 10) / 10,
        z: Math.round(state.player.z * 10) / 10,
      },
      inv: {
        wood: state.inv.wood || 0,
        stone: state.inv.stone || 0,
        berry: state.inv.berry || 0,
        spheres: state.inv.spheres || 0,
      },
      captured: state.captured || [],
      activePartnerIdx: state.activePartnerIdx ?? -1,
      dexSeen: Array.from(state.dexSeen || []),
      dexCaught: Array.from(state.dexCaught || []),
      buildings: (state.buildings || []).map((b) => ({
        type: b.type,
        x: Math.round(b.x * 10) / 10,
        z: Math.round(b.z * 10) / 10,
      })),
      dayTime: state.dayTime || 0,
      bossKills: state.bossKills || 0,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('[Storage] save failed:', err);
    return false;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
