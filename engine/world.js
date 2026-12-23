// TerraPal v3.1 — 각진 로우폴리 3D 지형, 바이옴, 연못, 낮/밤 사이클, 자원 & 건축물 매니저
import { DAY_CYCLE_SEC, WORLD_RADIUS, BUILDINGS } from './config.js';

export function terrainHeight(x, z) {

    const r = Math.hypot(x, z);
    const campFlat = Math.max(0, Math.min(1, (r - 10) / 14));
    const pondDist = Math.hypot(x - 24, z + 18);
    const pondDip = pondDist < 13 ? -Math.pow(1 - pondDist / 13, 1.35) * 2.8 : 0;
    const hills =
      (Math.sin(x * 0.055) * Math.cos(z * 0.05) * 3.8 +
       Math.sin(x * 0.11 - z * 0.08) * 1.65) * campFlat;
    const ringBoost = Math.max(0, (r - 36) / 62);
    const ridges =
      ringBoost * ringBoost *
      (11.5 + Math.sin(Math.atan2(z, x) * 5.0 + 0.6) * 4.2 + Math.cos(x * 0.09 + z * 0.09) * 2.2);
    return hills + ridges + pondDip;
  
}

export class WorldManager {
  constructor(THREE, scene, assets, preset) {
    this.THREE = THREE;
    this.scene = scene;
    this.assets = assets;
    this.preset = preset;

    this.resources = [];
    this.buildings = [];
    this.campfireLights = [];

    this._daySky = new THREE.Color(0x87ceeb);
    this._duskSky = new THREE.Color(0xfb923c);
    this._nightSky = new THREE.Color(0x0f172a);
    this._tmpSky = new THREE.Color();

    this.sunLight = null;
    this.hemiLight = null;
    this.pondMesh = null;

    this._buildLighting();
    this._buildTerrain();
    this._buildPond();
  }

  _buildLighting() {
    const THREE = this.THREE;
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b6e3c, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.28);
    this.sunLight.position.set(42, 68, 28);
    this.sunLight.castShadow = true;
    const sz = this.preset.shadowMapSize;
    this.sunLight.shadow.mapSize.set(sz, sz);
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 170;
    this.scene.add(this.sunLight);
  }

  _buildTerrain() {
    const THREE = this.THREE;
    const size = WORLD_RADIUS * 2.25;
    const segs = 54;
    const rawGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    rawGeo.rotateX(-Math.PI / 2);
    const pos = rawGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
    }

    // 비공유 삼각형으로 변환해 각진 면(facet)마다 선명한 단색 셰이딩
    const geo = rawGeo.toNonIndexed ? rawGeo.toNonIndexed() : rawGeo;
    const fpos = geo.attributes.position;
    const colors = [];
    const col = new THREE.Color();

    for (let i = 0; i < fpos.count; i += 3) {
      const mx = (fpos.getX(i) + fpos.getX(i + 1) + fpos.getX(i + 2)) / 3;
      const my = (fpos.getY(i) + fpos.getY(i + 1) + fpos.getY(i + 2)) / 3;
      const mz = (fpos.getZ(i) + fpos.getZ(i + 1) + fpos.getZ(i + 2)) / 3;
      const r = Math.hypot(mx, mz);
      const pondDist = Math.hypot(mx - 24, mz + 18);
      if (pondDist < 12.2 && my < 0.45) col.setHex(0xd6c69c);
      else if (r < 10.5) col.setHex(0xb89c72);
      else if (my >= 11.2) col.setHex(0xe2e8f0);
      else if (my >= 7.2) col.setHex(0x64748b);
      else if (my >= 3.5) col.setHex(0x6b9e5b);
      else if (mx < -18) col.setHex(0x3f7d44);
      else col.setHex(0x4ca952);
      for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _buildPond() {
    const THREE = this.THREE;
    const geo = new THREE.CircleGeometry(10.8, 10);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.16,
      metalness: 0.28,
      transparent: true,
      opacity: 0.80,
      flatShading: true,
    });
    this.pondMesh = new THREE.Mesh(geo, mat);
    this.pondMesh.position.set(24, -0.35, -18);
    this.pondMesh.receiveShadow = true;
    this.scene.add(this.pondMesh);

    // 연못 테두리 각진 돌 장식
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = 24 + Math.cos(a) * 10.6;
      const sz = -18 + Math.sin(a) * 10.6;
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.95 + (i % 2) * 0.35, 0), rimMat);
      st.position.set(sx, terrainHeight(sx, sz) + 0.18, sz);
      st.scale.set(1.2, 0.55, 1.0);
      st.rotation.y = a;
      st.castShadow = true;
      st.receiveShadow = true;
      this.scene.add(st);
    }
  }

  spawnResources() {
    const count = this.preset.maxResources;
    const types = [
      { kind: 'tree', glb: 'assets/glb/tree_pine.glb', reward: 'wood', amount: 3, hp: 3, radius: 1.5 },
      { kind: 'rock', glb: 'assets/glb/rock_boulder.glb', reward: 'stone', amount: 3, hp: 3, radius: 1.4 },
      { kind: 'bush', glb: 'assets/glb/berry_bush.glb', reward: 'berry', amount: 2, hp: 2, radius: 1.1 },
    ];

    for (let i = 0; i < count; i++) {
      const t = types[i % 3];
      const ang = Math.random() * Math.PI * 2;
      const dist = 12 + Math.random() * (WORLD_RADIUS - 28);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (Math.hypot(x - 24, z + 18) < 13) continue;
      const y = terrainHeight(x, z);

      const scale = 0.85 + Math.random() * 0.42;
      const glbKey = t.glb.split('/').pop().replace('.glb', '');
      const mesh = this.assets.cloneTinted(t.glb, null, null, scale)
        || this.assets.buildProceduralFallback(glbKey, '#2a8a52', scale);
      mesh.position.set(x, y, z);
      mesh.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(mesh);

      this.resources.push({
        kind: t.kind,
        reward: t.reward,
        amount: t.amount,
        hp: t.hp,
        maxHp: t.hp,
        respawn: 0,
        radius: t.radius,
        x, y, z,
        mesh,
      });
    }
  }

  placeBuilding(type, x, z) {
    const def = BUILDINGS.find((b) => b.id === type);
    if (!def) return null;
    const y = terrainHeight(x, z);
    const mesh = this.assets.cloneTinted(def.glb, null, null, 1.0)
      || this.assets.buildProceduralFallback(type, '#0ea5e9', 1.0);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    let light = null;
    if (type === 'campfire') {
      light = new this.THREE.PointLight(0xff8c3a, 1.6, 18);
      light.position.set(x, y + 1.4, z);
      this.scene.add(light);
      this.campfireLights.push(light);
    }

    const entry = { type, x, y, z, mesh, light, farmTimer: 0, readyBerries: 0 };
    this.buildings.push(entry);
    return entry;
  }

  updateDayNight(dayTime) {
    const phase = (dayTime % DAY_CYCLE_SEC) / DAY_CYCLE_SEC;
    const sunElev = Math.sin(phase * Math.PI * 2 - Math.PI * 0.5);
    const isNight = sunElev < -0.15;

    if (sunElev > 0.15) {
      this._tmpSky.copy(this._daySky);
    } else if (sunElev > -0.25) {
      const t = (sunElev + 0.25) / 0.4;
      this._tmpSky.lerpColors(this._nightSky, this._duskSky, t * 0.75);
      if (t > 0.5) this._tmpSky.lerp(this._daySky, (t - 0.5) * 2);
    } else {
      this._tmpSky.copy(this._nightSky);
    }

    this.scene.background = this._tmpSky;
    if (this.scene.fog) this.scene.fog.color.copy(this._tmpSky);

    const dayFactor = Math.max(0.2, (sunElev + 1) * 0.5);
    this.sunLight.intensity = 0.28 + dayFactor * 1.15;
    this.hemiLight.intensity = 0.32 + dayFactor * 0.52;
    const ang = phase * Math.PI * 2;
    this.sunLight.position.set(Math.cos(ang) * 58, 22 + Math.max(0, sunElev) * 52, Math.sin(ang) * 38);

    const fireBoost = isNight ? 2.4 : 0.9;
    for (const l of this.campfireLights) {
      l.intensity = fireBoost + Math.sin(dayTime * 7.5) * 0.32;
    }

    return { phase, isNight, sunElev };
  }

  updateProps(dt, elapsed) {
    if (this.pondMesh) {
      this.pondMesh.position.y = -0.35 + Math.sin(elapsed * 1.8) * 0.04;
    }
    for (const r of this.resources) {
      if (r.respawn > 0) {
        r.respawn -= dt;
        if (r.respawn <= 0) {
          r.hp = r.maxHp;
          r.mesh.visible = true;
        }
      }
    }
    for (const b of this.buildings) {
      if (b.type === 'berry_farm') {
        b.farmTimer += dt;
        if (b.farmTimer >= 15) {
          b.farmTimer = 0;
          b.readyBerries = Math.min(6, b.readyBerries + 1);
        }
      }
    }
  }
}
