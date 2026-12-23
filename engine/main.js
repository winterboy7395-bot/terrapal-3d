// TerraPal v3.1 — 멀티 모듈 메인 게임 엔진 부트스트랩
import { EDITION_PRESETS, DAY_CYCLE_SEC, WORLD_RADIUS, getTypeMult } from './config.js';
import { DEX_LIST } from './dex-data.js';
import { loadSave, saveState } from './storage.js';
import { SoundEngine } from './audio.js';
import { AssetLoader } from './asset-loader.js';
import { SmoothCamera } from './camera.js';
import { WorldManager, terrainHeight } from './world.js';
import { EntityManager } from './entities.js';
import { UIManager } from './ui.js';

export async function startGame({ edition = 'pc' } = {}) {
  const THREE = window.THREE;
  const preset = EDITION_PRESETS[edition] || EDITION_PRESETS.pc;
  const canvas = document.getElementById('game-canvas');

  if (!THREE || !canvas) {
    document.body.innerHTML = '<div style="padding:32px;color:#fff;font-family:sans-serif">Three.js 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침하세요.</div>';
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: edition === 'pc', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, preset.fogNear, preset.fogFar);

  const camera = new THREE.PerspectiveCamera(preset.fov, window.innerWidth / window.innerHeight, 0.5, 220);
  const camCtrl = new SmoothCamera(THREE, camera, preset);
  const audio = new SoundEngine();
  const assets = new AssetLoader(THREE);

  // 세이브 복원 또는 기본 상태 생성
  const saved = loadSave();
  const state = {
    player: {
      hp: saved?.player?.hp ?? 120,
      maxHp: saved?.player?.maxHp ?? 120,
      atk: saved?.player?.atk ?? 18,
      level: saved?.player?.level ?? 1,
      xp: saved?.player?.xp ?? 0,
      x: saved?.player?.x ?? 0,
      y: 0,
      z: saved?.player?.z ?? 4,
      yaw: 0,
    },
    inv: {
      wood: saved?.inv?.wood ?? 6,
      stone: saved?.inv?.stone ?? 4,
      berry: saved?.inv?.berry ?? 3,
      spheres: saved?.inv?.spheres ?? 8,
    },
    captured: saved?.captured ?? [],
    activePartnerIdx: saved?.activePartnerIdx ?? -1,
    dexSeen: new Set(saved?.dexSeen ?? ['pori']),
    dexCaught: new Set(saved?.dexCaught ?? []),
    buildings: [],
    dayTime: saved?.dayTime ?? 22,
    bossKills: saved?.bossKills ?? 0,
  };

  let ui;
  let world;
  let entities;

  const gainXp = (amount) => {
    state.player.xp += amount;
    const need = state.player.level * 60;
    if (state.player.xp >= need) {
      state.player.xp -= need;
      state.player.level += 1;
      state.player.maxHp += 15;
      state.player.hp = state.player.maxHp;
      state.player.atk += 3;
      audio.levelUp();
      ui.toast(`🎉 레벨 업! Lv.${state.player.level}`);
    }
  };

  const doAttack = () => {
    audio.unlock();
    const p = state.player;
    let hitAny = false;
    // 야생 크리처 공격
    for (let i = entities.wild.length - 1; i >= 0; i--) {
      const w = entities.wild[i];
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d < (w.isBoss ? 4.4 : 3.4)) {
        const partner = state.captured[state.activePartnerIdx];
        const mult = partner ? getTypeMult(partner.type, w.sp.type) : 1.0;
        const dmg = Math.round(p.atk * mult);
        w.hp -= dmg;
        hitAny = true;
        audio.hit();
        camCtrl.addShake(w.isBoss ? 0.25 : 0.14);
        entities.burst(w.x, w.y, w.z, '#fde047', 8);
        if (w.hp <= 0) handleDefeat(w);
      }
    }
    // 자원 채집
    for (const r of world.resources) {
      if (r.respawn > 0) continue;
      if (Math.hypot(r.x - p.x, r.z - p.z) < 3.4) {
        r.hp -= 1;
        hitAny = true;
        audio.gather();
        entities.burst(r.x, r.y, r.z, r.kind === 'bush' ? '#f43f5e' : '#cbd5e1', 5);
        if (r.hp <= 0) {
          state.inv[r.reward] = (state.inv[r.reward] || 0) + r.amount;
          r.respawn = 24;
          r.mesh.visible = false;
          ui.toast(`+${r.amount} ${r.reward === 'wood' ? '나무' : r.reward === 'stone' ? '돌' : '열매'}`);
        }
      }
    }
    if (!hitAny) audio.hit();
  };

  const handleDefeat = (w) => {
    entities.removeWild(w);
    const xpGain = Math.round((w.sp.xp || 25) * (w.isBoss ? 3.5 : 1));
    gainXp(xpGain);
    if (w.isBoss) {
      state.bossKills += 1;
      state.inv.spheres += 5;
      ui.toast(`👑 알파 ${w.sp.name} 처치! +${xpGain} XP, 스피어 +5`);
    } else {
      ui.toast(`${w.sp.name} 처치! +${xpGain} XP`);
    }
  };

  const doSphere = () => {
    audio.unlock();
    if (state.inv.spheres <= 0) {
      ui.toast('테라 스피어가 부족합니다! (C 제작)');
      return;
    }
    state.inv.spheres -= 1;
    const fx = -Math.sin(camCtrl.yaw);
    const fz = -Math.cos(camCtrl.yaw);
    entities.throwSphere(state.player.x, state.player.y, state.player.z, fx, fz);
  };

  const doInteract = () => {
    const p = state.player;
    for (const b of world.buildings) {
      if (Math.hypot(b.x - p.x, b.z - p.z) > 4.2) continue;
      if (b.type === 'rest_tent') {
        p.hp = p.maxHp;
        state.dayTime = DAY_CYCLE_SEC * 0.25;
        ui.toast('⛺ 텐트에서 휴식! HP 전량 회복 & 아침으로 이동');
        saveState(state);
        return;
      }
      if (b.type === 'berry_farm' && b.readyBerries > 0) {
        state.inv.berry += b.readyBerries;
        ui.toast(`🍓 열매 밭 수확! +${b.readyBerries} 열매`);
        b.readyBerries = 0;
        return;
      }
      if (b.type === 'workbench') {
        ui.openModal('craft', state);
        return;
      }
    }
    ui.toast('근처에 상호작용할 건축물이 없습니다');
  };

  const doPartnerCycle = () => {
    if (!state.captured.length) {
      ui.toast('포획한 테라팔이 아직 없습니다');
      return;
    }
    state.activePartnerIdx = (state.activePartnerIdx + 1) % state.captured.length;
    const sp = state.captured[state.activePartnerIdx];
    entities.setCompanion(sp);
    ui.toast(`🤝 동반자 교체: ${sp.name} (${sp.type})`);
  };

  ui = new UIManager(edition, {
    onOpenModal: (mode) => ui.openModal(mode, state),
    onCraft: (recipe) => {
      for (const [k, v] of Object.entries(recipe.cost)) {
        if ((state.inv[k] || 0) < v) return;
      }
      for (const [k, v] of Object.entries(recipe.cost)) state.inv[k] -= v;
      if (recipe.reward.spheres) state.inv.spheres += recipe.reward.spheres;
      if (recipe.reward.heal) state.player.hp = Math.min(state.player.maxHp, state.player.hp + recipe.reward.heal);
      if (recipe.reward.atkUp) state.player.atk += recipe.reward.atkUp;
      audio.build();
      ui.toast(`${recipe.icon} ${recipe.name} 제작 완료!`);
    },
    onBuild: (b) => {
      for (const [k, v] of Object.entries(b.cost)) {
        if ((state.inv[k] || 0) < v) return;
      }
      for (const [k, v] of Object.entries(b.cost)) state.inv[k] -= v;
      const bx = state.player.x - Math.sin(camCtrl.yaw) * 3.8;
      const bz = state.player.z - Math.cos(camCtrl.yaw) * 3.8;
      const entry = world.placeBuilding(b.id, bx, bz);
      if (entry) state.buildings.push(entry);
      audio.build();
      ui.toast(`${b.icon} ${b.name} 설치 완료!`);
      saveState(state);
    },
    onSave: () => {
      saveState(state);
      ui.toast('💾 저장되었습니다');
    },
    onToggleMute: () => {
      const m = audio.toggleMute();
      ui.toast(m ? '🔇 음소거됨' : '🔊 사운드 켜짐');
    },
    onAttack: doAttack,
    onSphere: doSphere,
    onInteract: doInteract,
    onPartnerCycle: doPartnerCycle,
  });

  // 17개 GLB 에셋 프리로드 (오프라인/CORS 환경 시 자동 폴백)
  const stats = await assets.preloadAll();
  ui.setAssetBadge(stats);

  world = new WorldManager(THREE, scene, assets, preset);
  world.spawnResources();
  entities = new EntityManager(THREE, scene, assets, audio, preset);
  const playerMesh = entities.createPlayerMesh();

  // 기본 모닥불 및 세이브 건축물 복원
  if (saved?.buildings?.length) {
    for (const b of saved.buildings) {
      const entry = world.placeBuilding(b.type, b.x, b.z);
      if (entry) state.buildings.push(entry);
    }
  } else {
    const camp = world.placeBuilding('campfire', 0, -2.5);
    if (camp) state.buildings.push(camp);
  }

  if (state.activePartnerIdx >= 0 && state.captured[state.activePartnerIdx]) {
    entities.setCompanion(state.captured[state.activePartnerIdx]);
  }
  entities.ensureWildPopulation(state);

  // 키보드 & 마우스 입력
  const keys = new Set();
  let dragging = false;
  let lastPtr = { x: 0, y: 0 };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'j') doAttack();
    else if (k === 'q') doSphere();
    else if (k === 'e') doInteract();
    else if (k === 'f') doPartnerCycle();
    else if (k === 'c') ui.openModal('craft', state);
    else if (k === 'b') ui.openModal('build', state);
    else if (k === 'k') ui.openModal('dex', state);
    else if (k === 'escape') ui.closeModal();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); dragging = false; });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (edition === 'pc' && e.button === 0) {
      doAttack();
    } else {
      dragging = true;
      lastPtr = { x: e.clientX, y: e.clientY };
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    camCtrl.rotateBy(e.clientX - lastPtr.x, e.clientY - lastPtr.y);
    lastPtr = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('wheel', (e) => {
    camCtrl.zoomBy(e.deltaY * 0.012);
  }, { passive: true });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 자동 저장 타이머 (20초)
  let saveTimer = 0;
  let elapsed = 0;
  let lastT = performance.now();

  const loop = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    elapsed += dt;
    state.dayTime += dt;
    saveTimer += dt;

    // 이동 벡터 (키보드 + 모바일 조이스틱)
    let ix = ui.joyVec.x;
    let iz = ui.joyVec.y;
    if (keys.has('w') || keys.has('arrowup')) iz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) iz += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;

    const len = Math.hypot(ix, iz);
    if (len > 0.05) {
      const nx = ix / Math.max(1, len);
      const nz = iz / Math.max(1, len);
      const sy = Math.sin(camCtrl.yaw);
      const cy = Math.cos(camCtrl.yaw);
      const mx = nx * cy + nz * sy;
      const mz = -nx * sy + nz * cy;
      const moveSpeed = keys.has('shift') ? 13.5 : 8.6;
      state.player.x += mx * moveSpeed * dt;
      state.player.z += mz * moveSpeed * dt;
      state.player.yaw = Math.atan2(mx, mz);

      const r = Math.hypot(state.player.x, state.player.z);
      if (r > WORLD_RADIUS - 8) {
        state.player.x *= (WORLD_RADIUS - 8) / r;
        state.player.z *= (WORLD_RADIUS - 8) / r;
      }
    }

    state.player.y = terrainHeight(state.player.x, state.player.z);
    playerMesh.position.set(state.player.x, state.player.y, state.player.z);
    playerMesh.rotation.y = state.player.yaw;

    // 모닥불 근처 체력 회복
    for (const b of world.buildings) {
      if (b.type === 'campfire' && Math.hypot(b.x - state.player.x, b.z - state.player.z) < 6.5) {
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + 2.2 * dt);
      }
    }

    const { isNight } = world.updateDayNight(state.dayTime);
    world.updateProps(dt, elapsed);

    entities.update(dt, elapsed, state, {
      onDamagePlayer: (dmg) => {
        camCtrl.addShake(0.28);
        if (state.player.hp <= 0) {
          state.player.hp = state.player.maxHp;
          state.player.x = 0;
          state.player.z = 4;
          ui.toast('기절했습니다! 거점에서 회복합니다');
        }
      },
      onDefeatWild: handleDefeat,
      onCaptureSuccess: (w) => {
        entities.removeWild(w);
        state.dexCaught.add(w.sp.id);
        state.dexSeen.add(w.sp.id);
        state.captured.push(w.sp);
        if (state.activePartnerIdx < 0) {
          state.activePartnerIdx = 0;
          entities.setCompanion(w.sp);
        }
        gainXp(w.isBoss ? 90 : 35);
        ui.toast(`🎉 ${w.sp.name} 포획 성공! (${state.dexCaught.size}/200)`);
        saveState(state);
      },
      onCaptureFail: (w) => {
        ui.toast(`${w.sp.name}이(가) 스피어에서 빠져나왔습니다!`);
      },
    });
    entities.ensureWildPopulation(state);

    camCtrl.update(dt, state.player.x, state.player.y, state.player.z);
    ui.updateHUD(state, isNight, entities.wild);

    if (saveTimer >= 20) {
      saveTimer = 0;
      saveState(state);
    }

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
  ui.toast(`✨ TerraPal v3.1 ${preset.label} 시작! (${DEX_LIST.length}종 도감)`);
}
