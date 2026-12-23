import { terrainHeight } from './world.js';
// TerraPal v3.0 — 프레임 독립 지수 감쇠(Exponential Damping) 3인칭 카메라 컨트롤러
export class SmoothCamera {
  constructor(THREE, camera, preset) {
    this.THREE = THREE;
    this.camera = camera;
    this.preset = preset;

    this.yaw = 0;
    this.pitch = 0.46;
    this.targetYaw = 0;
    this.targetPitch = 0.46;
    this.dist = preset.camDistDefault;
    this.targetDist = preset.camDistDefault;

    this.yawVel = 0;
    this.pitchVel = 0;
    this.shake = 0;

    this.smoothPos = new THREE.Vector3(0, 9, 14);
    this.smoothLook = new THREE.Vector3(0, 1.4, 0);
    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
  }

  rotateBy(dx, dy) {
    this.targetYaw -= dx * 0.0055;
    this.targetPitch = Math.max(0.18, Math.min(1.18, this.targetPitch + dy * 0.0045));
    this.yawVel = -dx * 0.012;
    this.pitchVel = dy * 0.008;
  }

  zoomBy(delta) {
    this.targetDist = Math.max(
      this.preset.camDistMin,
      Math.min(this.preset.camDistMax, this.targetDist + delta)
    );
  }

  addShake(amount) {
    this.shake = Math.min(0.9, this.shake + amount);
  }

  update(dt, targetX, targetY, targetZ) {
    const expAngle = 1 - Math.exp(-10 * dt);
    const expDist = 1 - Math.exp(-9 * dt);
    const expPos = 1 - Math.exp(-8.5 * dt);
    const expLook = 1 - Math.exp(-11 * dt);

    // 관성 잔류
    if (Math.abs(this.yawVel) > 0.0002) {
      this.targetYaw += this.yawVel * dt * 10;
      this.yawVel *= Math.exp(-7 * dt);
    }
    if (Math.abs(this.pitchVel) > 0.0002) {
      this.targetPitch = Math.max(0.18, Math.min(1.18, this.targetPitch + this.pitchVel * dt * 8));
      this.pitchVel *= Math.exp(-7 * dt);
    }

    this.yaw += (this.targetYaw - this.yaw) * expAngle;
    this.pitch += (this.targetPitch - this.pitch) * expAngle;
    this.dist += (this.targetDist - this.dist) * expDist;

    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cx = targetX + Math.sin(this.yaw) * cp * this.dist;
    const cz = targetZ + Math.cos(this.yaw) * cp * this.dist;
    const rawCy = targetY + 1.6 + sp * this.dist;
    const cy = Math.max(rawCy, terrainHeight(cx, cz) + 2.2);

    this._desiredPos.set(cx, cy, cz);
    this._desiredLook.set(targetX, targetY + 1.35, targetZ);

    this.smoothPos.lerp(this._desiredPos, expPos);
    this.smoothLook.lerp(this._desiredLook, expLook);

    let sx = 0;
    let sy = 0;
    if (this.shake > 0.005) {
      sx = (Math.random() - 0.5) * this.shake * 0.7;
      sy = (Math.random() - 0.5) * this.shake * 0.5;
      this.shake *= Math.exp(-12 * dt);
    } else {
      this.shake = 0;
    }

    this.camera.position.set(this.smoothPos.x + sx, this.smoothPos.y + sy, this.smoothPos.z);
    this.camera.lookAt(this.smoothLook.x, this.smoothLook.y, this.smoothLook.z);
  }
}
