import * as THREE from 'three';

/**
 * Light wind-tunnel particle field over the hero.
 * No internal loop: main.js calls render(dt) only while the hero is on screen.
 */
export class ThreeOverlay {
  constructor(canvas, { reduced = false } = {}) {
    this.canvas = canvas;
    this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    this.velocity = 0;
    this.speed = 1;
    this.reduced = reduced;
    this.accent = new THREE.Color(0xd4111e);

    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
    // Points don't need retina resolution; keeping DPR at 1 saves a lot of fill-rate
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.z = 14;

    this._build();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    }, { passive: true });
    window.addEventListener('pointermove', (e) => {
      this.mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      this.mouse.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  _build() {
    const count = window.innerWidth < 700 ? 260 : 520;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    this.speeds = new Float32Array(count);
    this.accentIdx = [];
    const warm = new THREE.Color(0xf2ede4);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 32;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 26;
      this.speeds[i] = 0.9 + Math.random() * 2.4;
      const isAccent = Math.random() > 0.8;
      if (isAccent) this.accentIdx.push(i);
      const c = isAccent ? this.accent : warm;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    this.mat = new THREE.PointsMaterial({
      size: 0.06, vertexColors: true, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.scene.add(new THREE.Points(this.geo, this.mat));
  }

  setAccentHex(hex) {
    this.accent.set(hex);
    const col = this.geo.attributes.color.array;
    for (const i of this.accentIdx) {
      col[i * 3] = this.accent.r; col[i * 3 + 1] = this.accent.g; col[i * 3 + 2] = this.accent.b;
    }
    this.geo.attributes.color.needsUpdate = true;
  }

  setSpeed(s) { this.speed = s; }

  setScrollVelocity(v) {
    // Smooth the incoming velocity so streaks ramp instead of popping
    const target = Math.min(3, Math.abs(v) * 0.06);
    this.velocity += (target - this.velocity) * 0.15;
  }

  render(dt = 1 / 60) {
    this.mouse.x += (this.mouse.tx - this.mouse.x) * 0.05;
    this.mouse.y += (this.mouse.ty - this.mouse.y) * 0.05;
    this.camera.position.x = this.mouse.x * 0.6;
    this.camera.position.y = this.mouse.y * 0.35;
    this.camera.lookAt(0, 0, 0);

    const pos = this.geo.attributes.position.array;
    const boost = this.reduced ? 0.3 : this.speed * (1 + this.velocity * 5);
    const step = dt * boost;
    for (let i = 0; i < this.speeds.length; i++) {
      const z = i * 3 + 2;
      pos[z] += this.speeds[i] * step;
      if (pos[z] > 13) {
        pos[z] = -13;
        pos[z - 2] = (Math.random() - 0.5) * 32;
        pos[z - 1] = (Math.random() - 0.5) * 18;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
