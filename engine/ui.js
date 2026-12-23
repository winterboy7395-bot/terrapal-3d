// TerraPal v3.0 — 캐시드 HUD, 200종 도감 모달, 제작/건축 패널, 미니맵, 모바일 터치 컨트롤
import { DEX_LIST } from './dex-data.js';
import { RECIPES, BUILDINGS, TYPE_COLORS, getRarityBadgeColor } from './config.js';

export class UIManager {
  constructor(edition, callbacks) {
    this.edition = edition;
    this.cb = callbacks;
    this._txtCache = new Map();
    this._toastTimer = null;

    this.joyVec = { x: 0, y: 0 };
    this._joyPid = null;
    this._joyOrigin = { x: 0, y: 0 };

    this._el = {
      hpBar: document.getElementById('hp-bar'),
      hpText: document.getElementById('hp-text'),
      lvText: document.getElementById('lv-text'),
      wood: document.getElementById('res-wood'),
      stone: document.getElementById('res-stone'),
      berry: document.getElementById('res-berry'),
      spheres: document.getElementById('res-spheres'),
      dexCount: document.getElementById('dex-count'),
      timeLabel: document.getElementById('time-label'),
      assetBadge: document.getElementById('asset-badge'),
      bossBarWrap: document.getElementById('boss-bar-wrap'),
      bossName: document.getElementById('boss-name'),
      bossBar: document.getElementById('boss-bar'),
      toast: document.getElementById('toast'),
      modalWrap: document.getElementById('modal-wrap'),
      modalTitle: document.getElementById('modal-title'),
      modalBody: document.getElementById('modal-body'),
      minimap: document.getElementById('minimap'),
      joyZone: document.getElementById('joy-zone'),
      joyKnob: document.getElementById('joy-knob'),
    };

    this._bindButtons();
    if (edition === 'mobile') this._bindJoystick();
  }

  _setTxt(key, el, val) {
    if (!el) return;
    if (this._txtCache.get(key) === val) return;
    this._txtCache.set(key, val);
    el.textContent = val;
  }

  toast(msg) {
    if (!this._el.toast) return;
    this._el.toast.textContent = msg;
    this._el.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this._el.toast.classList.remove('show');
    }, 2200);
  }

  setAssetBadge(stats) {
    if (!this._el.assetBadge) return;
    if (stats.loaded > 0) {
      this._setTxt('asset', this._el.assetBadge, `GLB ${stats.loaded}/${stats.total} 로드됨`);
    } else if (!stats.glbEnabled) {
      this._setTxt('asset', this._el.assetBadge, `절차적 폴백 (로컬 서버 권장)`);
    } else {
      this._setTxt('asset', this._el.assetBadge, `GLB 0/${stats.total} (폴백)`);
    }
  }

  updateHUD(state, isNight, wild) {
    const p = state.player;
    const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    if (this._el.hpBar) this._el.hpBar.style.width = `${pct}%`;
    this._setTxt('hp', this._el.hpText, `${Math.ceil(p.hp)} / ${p.maxHp}`);
    this._setTxt('lv', this._el.lvText, `Lv.${p.level} · ATK ${p.atk}`);
    this._setTxt('wood', this._el.wood, String(state.inv.wood));
    this._setTxt('stone', this._el.stone, String(state.inv.stone));
    this._setTxt('berry', this._el.berry, String(state.inv.berry));
    this._setTxt('spheres', this._el.spheres, String(state.inv.spheres));
    this._setTxt('dex', this._el.dexCount, `${state.dexCaught.size}/200`);
    this._setTxt('time', this._el.timeLabel, isNight ? '🌙 밤' : '☀️ 낮');

    const boss = wild.find((w) => w.isBoss);
    if (this._el.bossBarWrap) {
      if (boss && Math.hypot(boss.x - p.x, boss.z - p.z) < 42) {
        this._el.bossBarWrap.classList.add('show');
        this._setTxt('bossName', this._el.bossName, `👑 알파 ${boss.sp.name} (${boss.sp.type})`);
        this._el.bossBar.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      } else {
        this._el.bossBarWrap.classList.remove('show');
      }
    }

    this._drawMinimap(state, wild);
  }

  _drawMinimap(state, wild) {
    const c = this._el.minimap;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.72;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, 0, w, h);

    // 연못
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx + 24 * scale, cy - 18 * scale, 10.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 건축물
    ctx.fillStyle = '#f59e0b';
    for (const b of state.buildings || []) {
      ctx.fillRect(cx + b.x * scale - 2, cy + b.z * scale - 2, 4, 4);
    }

    // 야생 크리처 & 보스
    for (const ent of wild) {
      ctx.fillStyle = ent.isBoss ? '#f43f5e' : '#a7f3d0';
      ctx.beginPath();
      ctx.arc(cx + ent.x * scale, cy + ent.z * scale, ent.isBoss ? 4.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 플레이어
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + state.player.x * scale, cy + state.player.z * scale, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  openModal(mode, state) {
    if (!this._el.modalWrap) return;
    this._el.modalWrap.classList.add('open');
    if (mode === 'craft') this._renderCraft(state);
    else if (mode === 'build') this._renderBuild(state);
    else if (mode === 'dex') this._renderDex(state, '');
  }

  closeModal() {
    if (this._el.modalWrap) this._el.modalWrap.classList.remove('open');
  }

  _renderCraft(state) {
    this._el.modalTitle.textContent = '🛠️ 제작';
    this._el.modalBody.innerHTML = '';
    for (const r of RECIPES) {
      const costStr = Object.entries(r.cost).map(([k, v]) => `${k === 'wood' ? '나무' : k === 'stone' ? '돌' : '열매'} ${v}`).join(', ');
      const can = Object.entries(r.cost).every(([k, v]) => (state.inv[k] || 0) >= v);
      const card = document.createElement('div');
      card.className = 'card-row';
      card.innerHTML = `<div><strong>${r.icon} ${r.name}</strong><div class="sub">${r.desc} (${costStr})</div></div>`;
      const btn = document.createElement('button');
      btn.className = 'pill-btn';
      btn.textContent = '제작';
      btn.disabled = !can;
      btn.onclick = () => {
        this.cb.onCraft(r);
        this._renderCraft(state);
      };
      card.appendChild(btn);
      this._el.modalBody.appendChild(card);
    }
  }

  _renderBuild(state) {
    this._el.modalTitle.textContent = '⛺ 거점 건축';
    this._el.modalBody.innerHTML = '';
    for (const b of BUILDINGS) {
      const costStr = Object.entries(b.cost).map(([k, v]) => `${k === 'wood' ? '나무' : k === 'stone' ? '돌' : '열매'} ${v}`).join(', ');
      const can = Object.entries(b.cost).every(([k, v]) => (state.inv[k] || 0) >= v);
      const card = document.createElement('div');
      card.className = 'card-row';
      card.innerHTML = `<div><strong>${b.icon} ${b.name}</strong><div class="sub">${b.desc} (${costStr})</div></div>`;
      const btn = document.createElement('button');
      btn.className = 'pill-btn';
      btn.textContent = '설치';
      btn.disabled = !can;
      btn.onclick = () => {
        this.cb.onBuild(b);
        this.closeModal();
      };
      card.appendChild(btn);
      this._el.modalBody.appendChild(card);
    }
  }

  _renderDex(state, query) {
    this._el.modalTitle.textContent = `📖 테라팔 도감 (${state.dexCaught.size} / 200 포획)`;
    this._el.modalBody.innerHTML = '';

    const search = document.createElement('input');
    search.className = 'dex-search';
    search.placeholder = '이름, 속성, 번호 검색...';
    search.value = query;
    search.oninput = () => this._renderDexGrid(grid, state, search.value.trim());
    this._el.modalBody.appendChild(search);

    const grid = document.createElement('div');
    grid.className = 'dex-grid';
    this._el.modalBody.appendChild(grid);
    this._renderDexGrid(grid, state, query);
  }

  _renderDexGrid(grid, state, q) {
    grid.innerHTML = '';
    const filtered = DEX_LIST.filter((s) => {
      if (!q) return true;
      return s.name.includes(q) || s.type.includes(q) || String(s.dex).padStart(3, '0').includes(q);
    });
    for (const s of filtered.slice(0, 200)) {
      const caught = state.dexCaught.has(s.id);
      const seen = state.dexSeen.has(s.id);
      const card = document.createElement('div');
      card.className = `dex-card ${caught ? 'caught' : (seen ? 'seen' : '')}`;
      const col = TYPE_COLORS[s.type] || '#94a3b8';
      const rCol = getRarityBadgeColor(s.rarity);
      card.innerHTML = `
        <div class="dex-no">#${String(s.dex).padStart(3, '0')} <span style="color:${rCol}">${s.rarity}</span></div>
        <div class="dex-emoji">${s.emoji || '✨'}</div>
        <div class="dex-name">${s.name}</div>
        <div class="dex-type" style="color:${col}">${s.type} · ${s.biome}</div>
        <div class="dex-desc">${caught ? '✅ 포획됨' : (seen ? '👁️ 목격함' : '미발견')}</div>
      `;
      grid.appendChild(card);
    }
  }

  _bindButtons() {
    const map = [
      ['btn-close-modal', () => this.closeModal()],
      ['btn-craft', () => this.cb.onOpenModal('craft')],
      ['btn-build', () => this.cb.onOpenModal('build')],
      ['btn-dex', () => this.cb.onOpenModal('dex')],
      ['btn-save', () => this.cb.onSave()],
      ['btn-mute', () => this.cb.onToggleMute()],
      ['btn-atk', () => this.cb.onAttack()],
      ['btn-sphere', () => this.cb.onSphere()],
      ['btn-interact', () => this.cb.onInteract()],
      ['btn-partner', () => this.cb.onPartnerCycle()],
    ];
    for (const [id, fn] of map) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    }
  }

  _bindJoystick() {
    const zone = this._el.joyZone;
    const knob = this._el.joyKnob;
    if (!zone || !knob) return;
    const maxR = 42;

    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._joyPid = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const rect = zone.getBoundingClientRect();
      this._joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._joyPid) return;
      const dx = e.clientX - this._joyOrigin.x;
      const dy = e.clientY - this._joyOrigin.y;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, d);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      knob.style.transform = `translate(${kx}px, ${ky}px)`;
      this.joyVec.x = kx / maxR;
      this.joyVec.y = ky / maxR;
    });

    const reset = (e) => {
      if (e.pointerId !== this._joyPid) return;
      this._joyPid = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    };
    zone.addEventListener('pointerup', reset);
    zone.addEventListener('pointercancel', reset);
  }
}
