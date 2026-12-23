// TerraPal v3.1 — 플레이어, 야생 크리처(200종), 알파 보스, 포획 구체, 동반자 AI 매니저
import { DEX_LIST, SPECIES, resolveGlbPath, resolveMonsterArch } from './dex-data.js';
import { WORLD_RADIUS, getTypeMult } from './config.js';
import { terrainHeight } from './world.js';

export class EntityManager {
  constructor(THREE, scene, assets, audio, preset) {
    this.THREE = THREE;
    this.scene = scene;
    this.assets = assets;
    this.audio = audio;
    this.preset = preset;

    this.wild = [];
    this.spheres = [];
    this.particles = [];
    this.companion = null;
    this.playerMesh = null;
    this.alphaAura = null;

    this._particleGeo = new THREE.OctahedronGeometry(0.15, 0);
  }

  createPlayerMesh() {
    const mesh = this.assets.cloneTinted('assets/glb/player.glb', null, null, 1.0)
      || this.assets.buildProceduralFallback('player', '#3b82f6', 1.0);
    this.scene.add(mesh);
    this.playerMesh = mesh;
    return mesh;
  }

  _buildCreatureMesh(sp, isBoss = false) {
    const scale = isBoss ? 1.85 : (0.9 + Math.min(0.45, ((sp.radius || 18) - 16) * 0.04));
    const url = resolveGlbPath(sp);
    const archKey = resolveMonsterArch(sp);
    const mesh = this.assets.cloneTinted(url, sp.color, sp.accent, scale)
      || this.assets.buildProceduralFallback(archKey, sp.color, scale);

    if (isBoss) {
      const auraGeo = new this.THREE.RingGeometry(1.9, 2.35, 8);
      auraGeo.rotateX(-Math.PI / 2);
      const auraMat = new this.THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.72,
        side: this.THREE.DoubleSide,
      });
      const aura = new this.THREE.Mesh(auraGeo, auraMat);
      aura.position.y = 0.08;
      mesh.add(aura);
      this.alphaAura = aura;
    }

    return mesh;
  }

  pickWeightedSpecies(isBoss = false) {
    if (isBoss) {
      const pool = DEX_LIST.filter((s) => s.rarity === '영웅' || s.rarity === '전설' || s.rarity === '희귀');
      return pool[Math.floor(Math.random() * pool.length)] || DEX_LIST[0];
    }
    const total = DEX_LIST.reduce((acc, s) => acc + (s.spawnWeight || 6), 0);
    let r = Math.random() * total;
    for (const s of DEX_LIST) {
      r -= (s.spawnWeight || 6);
      if (r <= 0) return s;
    }
    return DEX_LIST[0];
  }

  spawnWild(spOverride = null, isBoss = false) {
    const sp = spOverride || this.pickWeightedSpecies(isBoss);
    const ang = Math.random() * Math.PI * 2;
    const dist = isBoss ? (28 + Math.random() * 24) : (13 + Math.random() * (WORLD_RADIUS - 32));
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const y = terrainHeight(x, z);

    const maxHp = Math.round((sp.hp || 80) * (isBoss ? 3.2 : 1));
    const mesh = this._buildCreatureMesh(sp, isBoss);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const ent = {
      sp,
      isBoss,
      hp: maxHp,
      maxHp,
      atk: Math.round((sp.atk || 10) * (isBoss ? 1.65 : 1)),
      speed: (sp.speed || 90) * 0.055,
      x, y, z,
      vx: 0, vz: 0,
      wanderTimer: 0,
      atkCooldown: 0,
      hitFlash: 0,
      telegraph: 0,
      mesh,
    };
    this.wild.push(ent);
    return ent;
  }

  ensureWildPopulation(state) {
    const maxW = this.preset.maxWild;
    while (this.wild.length < maxW) {
      const hasBoss = this.wild.some((w) => w.isBoss);
      const ent = this.spawnWild(null, !hasBoss && this.wild.length === maxW - 1);
      state.dexSeen.add(ent.sp.id);
    }
  }

  setCompanion(sp) {
    if (this.companion && this.companion.mesh) {
      this.scene.remove(this.companion.mesh);
      this.companion = null;
    }
    if (!sp) return;
    const mesh = this._buildCreatureMesh(sp, false);
    this.scene.add(mesh);
    this.companion = {
      sp,
      x: 0, y: 0, z: 2,
      atkCooldown: 0,
      mesh,
    };
  }

  burst(x, y, z, colorHex = '#fde047', count = 10) {
    const THREE = this.THREE;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex) });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this._particleGeo, mat);
      m.position.set(x, y + 0.8, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 8,
        vy: 2.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 8,
        life: 0.45 + Math.random() * 0.25,
      });
    }
  }

  throwSphere(originX, originY, originZ, dirX, dirZ) {
    const THREE = this.THREE;
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, roughness: 0.22, flatShading: true })
    );
    m.position.set(originX, originY + 1.3, originZ);
    this.scene.add(m);
    this.spheres.push({
      mesh: m,
      x: originX, y: originY + 1.3, z: originZ,
      vx: dirX * 22, vy: 6.2, vz: dirZ * 22,
      life: 2.2,
    });
    this.audio.throwSphere();
  }

  update(dt, elapsed, state, callbacks) {
    const p = state.player;
    // 알파 보스 오라 회전
    if (this.alphaAura) {
      this.alphaAura.rotation.z = elapsed * 2.2;
      const pulse = 1 + Math.sin(elapsed * 4.5) * 0.1;
      this.alphaAura.scale.set(pulse, pulse, 1);
    }

    // 야생 크리처 AI
    for (let i = this.wild.length - 1; i >= 0; i--) {
      const w = this.wild[i];
      w.atkCooldown = Math.max(0, w.atkCooldown - dt);
      w.hitFlash = Math.max(0, w.hitFlash - dt);

      const dx = p.x - w.x;
      const dz = p.z - w.z;
      const dist = Math.hypot(dx, dz);

      const chaseRange = w.isBoss ? 18 : (w.sp.aggro ? 11.5 : 0);
      if (chaseRange > 0 && dist < chaseRange && dist > 1.8) {
        const nx = dx / (dist || 1);
        const nz = dz / (dist || 1);
        w.vx = nx * w.speed;
        w.vz = nz * w.speed;
        w.mesh.rotation.y = Math.atan2(nx, nz);
      } else if (dist <= 2.35 && (w.isBoss || w.sp.aggro) && w.atkCooldown <= 0) {
        w.atkCooldown = w.isBoss ? 1.85 : 1.5;
        const dmg = Math.max(3, w.atk - Math.floor(p.level * 0.5));
        p.hp = Math.max(0, p.hp - dmg);
        this.audio.hit();
        this.burst(p.x, p.y, p.z, '#f87171', 7);
        callbacks.onDamagePlayer(dmg, w);
      } else {
        w.wanderTimer -= dt;
        if (w.wanderTimer <= 0) {
          w.wanderTimer = 1.6 + Math.random() * 2.6;
          if (Math.random() < 0.65) {
            const a = Math.random() * Math.PI * 2;
            w.vx = Math.cos(a) * w.speed * 0.45;
            w.vz = Math.sin(a) * w.speed * 0.45;
            w.mesh.rotation.y = Math.atan2(w.vx, w.vz);
          } else {
            w.vx = 0; w.vz = 0;
          }
        }
      }

      w.x += w.vx * dt;
      w.z += w.vz * dt;
      const r = Math.hypot(w.x, w.z);
      if (r > WORLD_RADIUS - 12) {
        w.x *= (WORLD_RADIUS - 12) / r;
        w.z *= (WORLD_RADIUS - 12) / r;
      }
      w.y = terrainHeight(w.x, w.z);
      const bob = (Math.abs(w.vx) + Math.abs(w.vz) > 0.2) ? Math.abs(Math.sin(elapsed * 7 + i)) * 0.16 : 0;
      w.mesh.position.set(w.x, w.y + bob, w.z);
    }

    // 동반자 AI
    if (this.companion) {
      const c = this.companion;
      c.atkCooldown = Math.max(0, c.atkCooldown - dt);
      const target = this.wild.reduce((best, w) => {
        const d = Math.hypot(w.x - p.x, w.z - p.z);
        return (!best || d < best.d) ? { w, d } : best;
      }, null);

      let tx = p.x - Math.sin(p.yaw) * 2.5;
      let tz = p.z - Math.cos(p.yaw) * 2.5;
      if (target && target.d < 11) {
        tx = target.w.x;
        tz = target.w.z;
        if (Math.hypot(target.w.x - c.x, target.w.z - c.z) < 2.2 && c.atkCooldown <= 0) {
          c.atkCooldown = 1.25;
          const mult = getTypeMult(c.sp.type, target.w.sp.type);
          const dmg = Math.round((c.sp.atk || 10) * 0.9 * mult);
          target.w.hp -= dmg;
          this.burst(target.w.x, target.w.y, target.w.z, c.sp.color, 6);
          if (target.w.hp <= 0) callbacks.onDefeatWild(target.w);
        }
      }
      const dx = tx - c.x;
      const dz = tz - c.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.2) {
        const sp = Math.min(8.5, d * 2.2);
        c.x += (dx / d) * sp * dt;
        c.z += (dz / d) * sp * dt;
        c.mesh.rotation.y = Math.atan2(dx, dz);
      }
      c.y = terrainHeight(c.x, c.z);
      c.mesh.position.set(c.x, c.y + Math.abs(Math.sin(elapsed * 6)) * 0.12, c.z);
    }

    // 포획 구체 업데이트
    for (let i = this.spheres.length - 1; i >= 0; i--) {
      const s = this.spheres[i];
      s.life -= dt;
      s.vy -= 18 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.rotation.x += dt * 9;

      let removed = false;
      for (let j = this.wild.length - 1; j >= 0; j--) {
        const w = this.wild[j];
        if (Math.hypot(w.x - s.x, w.z - s.z) < (w.isBoss ? 2.4 : 1.55) && Math.abs(w.y + 0.8 - s.y) < 2.2) {
          const hpRatio = Math.max(0.05, w.hp / w.maxHp);
          const rate = Math.min(0.95, Math.max(0.18, (1.12 - hpRatio * 0.72) * (w.isBoss ? 0.52 : 1)));
          if (Math.random() <= rate) {
            this.audio.catchOk();
            this.burst(w.x, w.y, w.z, '#34d399', 16);
            callbacks.onCaptureSuccess(w);
          } else {
            this.audio.catchFail();
            this.burst(w.x, w.y, w.z, '#f43f5e', 10);
            callbacks.onCaptureFail(w);
          }
          this.scene.remove(s.mesh);
          this.spheres.splice(i, 1);
          removed = true;
          break;
        }
      }

      if (!removed && (s.life <= 0 || s.y < terrainHeight(s.x, s.z))) {
        this.scene.remove(s.mesh);
        this.spheres.splice(i, 1);
      }
    }

    // 파티클 업데이트
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 14 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 1.4));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  removeWild(target) {
    const idx = this.wild.indexOf(target);
    if (idx !== -1) {
      this.scene.remove(target.mesh);
      this.wild.splice(idx, 1);
    }
  }

  getSpeciesById(id) {
    return SPECIES[id] || DEX_LIST[0];
  }
}
