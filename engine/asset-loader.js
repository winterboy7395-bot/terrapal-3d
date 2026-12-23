// TerraPal v3.1 — 각진 플랫 셰이딩 GLB 3D 에셋 로더 (캐싱, 복제, 종별 틴팅, 오프라인/CORS 폴백)
const ALL_GLBS = [
  'assets/glb/archetype_quadruped.glb',
  'assets/glb/archetype_bipedal.glb',
  'assets/glb/archetype_bear.glb',
  'assets/glb/archetype_avian.glb',
  'assets/glb/archetype_serpent.glb',
  'assets/glb/archetype_turtle.glb',
  'assets/glb/archetype_beetle.glb',
  'assets/glb/archetype_aquatic.glb',
  'assets/glb/archetype_spirit.glb',
  'assets/glb/player.glb',
  'assets/glb/tree_pine.glb',
  'assets/glb/rock_boulder.glb',
  'assets/glb/berry_bush.glb',
  'assets/glb/campfire.glb',
  'assets/glb/workbench.glb',
  'assets/glb/berry_farm.glb',
  'assets/glb/rest_tent.glb',
];

export class AssetLoader {
  constructor(THREE) {
    this.THREE = THREE;
    this.cache = new Map();
    this.failed = new Set();
    this.loadedCount = 0;
    this.loader = (THREE && THREE.GLTFLoader) ? new THREE.GLTFLoader() : null;
  }

  getAssetStats() {
    return {
      total: ALL_GLBS.length,
      loaded: this.loadedCount,
      failed: this.failed.size,
      glbEnabled: Boolean(this.loader && location.protocol !== 'file:'),
    };
  }

  async preloadAll(onProgress) {
    if (!this.loader || location.protocol === 'file:') {
      if (onProgress) onProgress(ALL_GLBS.length, ALL_GLBS.length, false);
      return this.getAssetStats();
    }
    let done = 0;
    await Promise.all(ALL_GLBS.map(async (url) => {
      try {
        await this.load(url);
      } catch {
        this.failed.add(url);
      } finally {
        done += 1;
        if (onProgress) onProgress(done, ALL_GLBS.length, true);
      }
    }));
    return this.getAssetStats();
  }

  load(url) {
    if (this.cache.has(url)) return Promise.resolve(this.cache.get(url));
    if (this.failed.has(url) || !this.loader || location.protocol === 'file:') {
      return Promise.reject(new Error('GLB unavailable: ' + url));
    }
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene || gltf.scenes[0];
          root.traverse((obj) => {
            if (obj.isMesh) {
              if (obj.material) {
                obj.material.flatShading = true;
                obj.material.needsUpdate = true;
              }
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          this.cache.set(url, root);
          this.loadedCount += 1;
          resolve(root);
        },
        undefined,
        (err) => {
          this.failed.add(url);
          reject(err);
        }
      );
    });
  }

  cloneTinted(url, tintHex, accentHex, scale = 1) {
    const base = this.cache.get(url);
    if (!base) return null;
    const THREE = this.THREE;
    const clone = base.clone(true);
    const primaryCol = tintHex ? new THREE.Color(tintHex) : null;
    const accentCol = accentHex ? new THREE.Color(accentHex) : null;
    let meshIdx = 0;
    clone.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.material) {
          const mat = obj.material.clone();
          if (primaryCol && meshIdx === 0) {
            mat.color.lerp(primaryCol, 0.72);
          } else if (accentCol && meshIdx % 3 === 1) {
            mat.color.lerp(accentCol, 0.48);
          }
          mat.flatShading = true;
          mat.needsUpdate = true;
          obj.material = mat;
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        meshIdx += 1;
      }
    });
    clone.scale.setScalar(scale);
    return clone;
  }

  buildProceduralFallback(kind, colorHex = '#34d399', scale = 1) {
    const THREE = this.THREE;
    const g = new THREE.Group();
    const col = new THREE.Color(colorHex);
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.08, flatShading: true });

    if (kind === 'tree_pine') {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.42, 2.2, 5),
        new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9, flatShading: true })
      );
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      g.add(trunk);
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.85, 2.6, 5), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8, flatShading: true }));
      c1.position.y = 2.9;
      c1.castShadow = true;
      g.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.32, 2.2, 5), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.76, flatShading: true }));
      c2.position.y = 4.35;
      c2.castShadow = true;
      g.add(c2);
    } else if (kind === 'rock_boulder') {
      const r = new THREE.Mesh(new THREE.OctahedronGeometry(1.08, 0), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, flatShading: true }));
      r.position.y = 0.7;
      r.scale.set(1.2, 0.8, 1.05);
      r.castShadow = true;
      r.receiveShadow = true;
      g.add(r);
    } else if (kind === 'berry_bush') {
      const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.82, flatShading: true }));
      b.position.y = 0.68;
      b.castShadow = true;
      g.add(b);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const berry = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.32, flatShading: true }));
        berry.position.set(Math.cos(a) * 0.62, 0.78 + (i % 2) * 0.16, Math.sin(a) * 0.62);
        g.add(berry);
      }
    } else if (kind === 'campfire') {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.05, 4), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.8, flatShading: true }));
      f.position.y = 0.6;
      g.add(f);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, flatShading: true }));
      base.position.y = 0.12;
      g.add(base);
    } else if (kind === 'workbench') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 1.2), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8, flatShading: true }));
      top.position.y = 0.96;
      top.castShadow = true;
      g.add(top);
    } else if (kind === 'berry_farm') {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.28, 2.0), new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.95, flatShading: true }));
      bed.position.y = 0.14;
      bed.receiveShadow = true;
      g.add(bed);
    } else if (kind === 'rest_tent') {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(1.85, 2.2, 4), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.78, flatShading: true }));
      tent.position.y = 1.1;
      tent.rotation.y = Math.PI / 4;
      tent.castShadow = true;
      g.add(tent);
    } else if (kind === 'player') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.1, 6), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.62, flatShading: true }));
      body.position.y = 0.85;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6, flatShading: true }));
      head.position.y = 1.78;
      head.castShadow = true;
      g.add(head);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 1.2), mat);
      body.position.y = 0.7;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), mat);
      head.position.set(0, 1.25, 0.48);
      head.castShadow = true;
      g.add(head);
    }

    g.scale.setScalar(scale);
    return g;
  }
}
