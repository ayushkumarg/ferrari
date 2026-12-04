import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Interactive 3D Maranello Wind Tunnel & Carbon-Ceramic Rotor Lab
 */
export class ThreeLab {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.onViewChange = callbacks.onViewChange || (() => {});
    this.cfdEnabled = true;
    this.wireframeEnabled = false;
    this.viewMode = 'rotor';
    this.accentHex = 0xd4111e;

    this._initScene();
    this._initLights();
    this._buildRotorAssembly();
    this._buildAeroWingAssembly();
    this._buildCFDStreamlines();
    this._buildFloorGrid();
    this._bindResize();
    this.setView('rotor');
    this.render(0);
  }

  _initScene() {
    const width = this.canvas.clientWidth || 720;
    const height = this.canvas.clientHeight || 620;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(3.8, 2.2, 4.6);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 9.5;
    this.controls.maxPolarAngle = Math.PI * 0.65;
    this.controls.enablePan = false;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; });
  }

  _initLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 8, 5);
    this.scene.add(keyLight);

    this.accentLight = new THREE.PointLight(this.accentHex, 4.5, 14);
    this.accentLight.position.set(-3, 2.5, 3);
    this.scene.add(this.accentLight);

    const rimLight = new THREE.DirectionalLight(0xffe6c7, 1.2);
    rimLight.position.set(-5, 3, -5);
    this.scene.add(rimLight);
  }

  _buildRotorAssembly() {
    this.rotorGroup = new THREE.Group();

    // Carbon-Ceramic Disc
    const discGeo = new THREE.CylinderGeometry(1.55, 1.55, 0.14, 64, 1, false);
    this.discMat = new THREE.MeshStandardMaterial({
      color: 0x262830,
      metalness: 0.55,
      roughness: 0.42,
    });
    const disc = new THREE.Mesh(discGeo, this.discMat);
    disc.rotation.x = Math.PI / 2;
    this.rotorGroup.add(disc);

    // Thermal Inner Glow Ring
    const thermalGeo = new THREE.TorusGeometry(1.18, 0.035, 12, 64);
    this.thermalMat = new THREE.MeshBasicMaterial({
      color: 0xff4500,
      transparent: true,
      opacity: 0.55,
    });
    const thermalRing = new THREE.Mesh(thermalGeo, this.thermalMat);
    thermalRing.position.z = 0.08;
    this.rotorGroup.add(thermalRing);

    // Center Aluminum Bell Hat
    const hatGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.24, 32);
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0x111217,
      metalness: 0.88,
      roughness: 0.22,
    });
    const hat = new THREE.Mesh(hatGeo, hatMat);
    hat.rotation.x = Math.PI / 2;
    this.rotorGroup.add(hat);

    // Titanium Hub Bolts
    const boltGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.28, 12);
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0xd4d8e2,
      metalness: 0.95,
      roughness: 0.15,
    });
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(angle) * 0.52, Math.sin(angle) * 0.52, 0.02);
      this.rotorGroup.add(bolt);
    }

    // 6-Piston Monobloc Caliper
    this.caliperGroup = new THREE.Group();
    const caliperGeo = new THREE.TorusGeometry(1.42, 0.22, 16, 28, Math.PI * 0.42);
    this.caliperMat = new THREE.MeshStandardMaterial({
      color: this.accentHex,
      metalness: 0.45,
      roughness: 0.18,
    });
    const caliper = new THREE.Mesh(caliperGeo, this.caliperMat);
    caliper.rotation.z = -0.35;
    this.caliperGroup.add(caliper);

    this.rotorGroup.add(this.caliperGroup);
    this.scene.add(this.rotorGroup);
  }

  _buildAeroWingAssembly() {
    this.wingGroup = new THREE.Group();

    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x16181f,
      metalness: 0.6,
      roughness: 0.3,
    });

    // Mainplane Airfoil
    const mainGeo = new THREE.BoxGeometry(3.6, 0.09, 0.85);
    const mainWing = new THREE.Mesh(mainGeo, carbonMat);
    mainWing.rotation.x = 0.14;
    this.wingGroup.add(mainWing);

    // Active DRS Flap
    const flapGeo = new THREE.BoxGeometry(3.45, 0.06, 0.38);
    this.flapMat = new THREE.MeshStandardMaterial({
      color: this.accentHex,
      metalness: 0.5,
      roughness: 0.22,
    });
    this.drsFlap = new THREE.Mesh(flapGeo, this.flapMat);
    this.drsFlap.position.set(0, 0.22, 0.45);
    this.drsFlap.rotation.x = 0.28;
    this.wingGroup.add(this.drsFlap);

    // Endplates
    const plateGeo = new THREE.BoxGeometry(0.06, 0.72, 1.15);
    const leftPlate = new THREE.Mesh(plateGeo, carbonMat);
    leftPlate.position.set(-1.82, 0.05, 0.12);
    const rightPlate = new THREE.Mesh(plateGeo, carbonMat);
    rightPlate.position.set(1.82, 0.05, 0.12);
    this.wingGroup.add(leftPlate, rightPlate);

    // Swan-neck Pylons
    const pylonGeo = new THREE.BoxGeometry(0.08, 0.75, 0.28);
    const pylonL = new THREE.Mesh(pylonGeo, carbonMat);
    pylonL.position.set(-0.75, -0.35, -0.05);
    const pylonR = new THREE.Mesh(pylonGeo, carbonMat);
    pylonR.position.set(0.75, -0.35, -0.05);
    this.wingGroup.add(pylonL, pylonR);

    this.scene.add(this.wingGroup);
  }

  _buildCFDStreamlines() {
    this.cfdGroup = new THREE.Group();
    const count = 180;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 4.5;
      positions[i3 + 1] = (Math.random() - 0.5) * 2.4;
      positions[i3 + 2] = (Math.random() - 0.5) * 6.0;
    }

    this.cfdGeo = new THREE.BufferGeometry();
    this.cfdGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.cfdMat = new THREE.PointsMaterial({
      color: 0xf2ede4,
      size: 0.055,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });

    this.cfdPoints = new THREE.Points(this.cfdGeo, this.cfdMat);
    this.cfdGroup.add(this.cfdPoints);
    this.scene.add(this.cfdGroup);
  }

  _buildFloorGrid() {
    const grid = new THREE.GridHelper(14, 28, 0x3a352f, 0x1c1916);
    grid.position.y = -1.75;
    this.scene.add(grid);
  }

  setView(mode) {
    this.viewMode = mode;
    if (mode === 'rotor') {
      this.rotorGroup.visible = true;
      this.wingGroup.visible = false;
      this.rotorGroup.position.set(0, 0, 0);
      this.onViewChange({
        tag: 'CCM-R CARBON-CERAMIC',
        title: '420mm Venturi Brake Rotor',
        desc: 'Aerospace-grade silicon-carbide composite disc with 6-piston monobloc caliper, dissipating 1,100°C under repeated threshold braking.',
      });
    } else if (mode === 'wing') {
      this.rotorGroup.visible = false;
      this.wingGroup.visible = true;
      this.wingGroup.position.set(0, 0.1, 0);
      this.onViewChange({
        tag: 'ACTIVE AERO // DRS',
        title: 'Tri-Plane Swan-Neck Wing',
        desc: 'Hydraulically actuated rear flap transitions from maximum 850 kg downforce to low-drag DRS profile in 18 milliseconds.',
      });
    } else {
      this.rotorGroup.visible = true;
      this.wingGroup.visible = true;
      this.rotorGroup.position.set(-1.35, -0.1, 0);
      this.wingGroup.position.set(1.25, 0.25, 0);
      this.onViewChange({
        tag: 'INTEGRATED TELEMETRY',
        title: 'Full Aero & Braking Architecture',
        desc: 'Simultaneous inspection of the rear active aero package and carbon-ceramic braking system inside the Maranello CFD tunnel.',
      });
    }
  }

  toggleCFD() {
    this.cfdEnabled = !this.cfdEnabled;
    this.cfdGroup.visible = this.cfdEnabled;
    return this.cfdEnabled;
  }

  toggleWireframe() {
    this.wireframeEnabled = !this.wireframeEnabled;
    [this.rotorGroup, this.wingGroup].forEach((group) => {
      group.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material.wireframe = this.wireframeEnabled;
        }
      });
    });
    return this.wireframeEnabled;
  }

  setAccentHex(hex) {
    this.accentHex = hex;
    if (this.caliperMat) this.caliperMat.color.set(hex);
    if (this.flapMat) this.flapMat.color.set(hex);
    if (this.accentLight) this.accentLight.color.set(hex);
  }

  _bindResize() {
    const ro = new ResizeObserver(() => {
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (w === 0 || h === 0) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    });
    ro.observe(this.canvas);
  }

  /** Called by main.js only while the lab is on screen. */
  render(time = performance.now() / 1000) {
    const t = time;
    if (this.rotorGroup.visible) {
      this.rotorGroup.rotation.y = Math.sin(t * 0.4) * 0.22;
      this.thermalMat.opacity = 0.4 + Math.sin(t * 2.8) * 0.18;
    }
    if (this.wingGroup.visible && this.drsFlap) {
      this.drsFlap.rotation.x = 0.24 + Math.sin(t * 1.4) * 0.12;
      this.wingGroup.rotation.y = Math.sin(t * 0.35) * 0.16;
    }
    if (this.cfdEnabled) {
      const pos = this.cfdGeo.attributes.position.array;
      for (let i = 0; i < pos.length; i += 3) {
        pos[i + 2] += 0.06;
        if (pos[i + 2] > 3.0) pos[i + 2] = -3.0;
      }
      this.cfdGeo.attributes.position.needsUpdate = true;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
