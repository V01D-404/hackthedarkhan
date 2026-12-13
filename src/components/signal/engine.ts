// THE FIRST SIGNAL — the kinetic sculpture behind the public home page.
//
// Three matte-ceramic rays (the geometry of the supplied three-ray mark) live on ONE fixed canvas.
// DOM elements marked with [data-signal="<pose>"] are "stages": as the page scrolls the sculpture
// travels rigidly from stage to stage and its rays re-pose (assemble, separate, line up, converge).
// Springs give momentum and soft settling; the pointer only tilts the group through a damper.
//
// Nothing here is required for content: if WebGL is missing or motion is reduced, the stages show
// the supplied mark image instead (see SignalCanvas / .signal-fallback).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { signalBus } from './bus';
import { petalRadius, petalSamples, RAY_ANGLES } from './petal';

type Pose = 'mark' | 'frame' | 'row' | 'peek' | 'path';
type Target = { p: THREE.Vector3; q: THREE.Quaternion; s: number; c: THREE.Color };

const DEG = Math.PI / 180;
const ORANGE = new THREE.Color('#f04416');
const TRACK_COLORS = [new THREE.Color('#2a2724'), new THREE.Color('#0648ae'), new THREE.Color('#f04416')];
const CAM_Z = 10;
const FOV = 28;
const WORLD_H = 2 * CAM_Z * Math.tan((FOV * DEG) / 2);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function rayGeometry(): THREE.BufferGeometry {
  const pts = petalSamples(72).map((t) => new THREE.Vector2(Math.max(petalRadius(t), 0.0001), t));
  const g = new THREE.LatheGeometry(pts, 56);
  g.rotateZ(-Math.PI / 2); // length along +x, tip at the origin
  g.scale(1, 1, 0.24); // flattened: a pebble-smooth blade rather than a cone
  g.computeVertexNormals();
  return g;
}

const euler = new THREE.Euler();
function setQ(q: THREE.Quaternion, rx: number, ry: number, rz: number) {
  euler.set(rx, ry, rz, 'ZYX');
  q.setFromEuler(euler);
}

/** Resting arrangement of ray `i` for a pose, in world units relative to the stage centre. */
function poseTarget(pose: Pose, i: number, w: number, h: number, active: number, out: Target) {
  const s = Math.min(w, h);
  out.c.copy(ORANGE);
  switch (pose) {
    case 'mark': {
      // The supplied mark: three rays fanning from one point. A slight twist per ray keeps it sculptural.
      const L = s * 0.95;
      out.p.set(-0.47 * s, -0.47 * s, (i - 1) * 0.035 * s);
      setQ(out.q, [-0.3, 0.02, 0.3][i], [-0.1, 0, 0.1][i], RAY_ANGLES[i] * DEG);
      out.s = L;
      break;
    }
    case 'frame': {
      // Separated: the rays leave the mark and frame the page from three sides.
      const k = Math.min(h, w * 0.78);
      const P = [
        [0.6, 0.66, 0.4, 213, 0.5, -0.3, 0.86],
        [0.62, -0.64, -0.3, 112, -0.4, 0.45, 0.9],
        [-0.64, -0.5, 0.7, 16, 0.6, 0.25, 0.62],
      ][i];
      out.p.set(P[0] * w, P[1] * h, P[2]);
      setQ(out.q, P[4], P[5], P[3] * DEG);
      out.s = P[6] * k;
      break;
    }
    case 'row': {
      // Exhibition: three upright objects, one per track; the selected one steps forward.
      const L = Math.min(h * 0.92, w * 0.7);
      const on = i === active;
      out.p.set((i - 1) * w * 0.31, -0.46 * h + (on ? 0.03 * h : 0), on ? 0.55 : -0.25);
      setQ(out.q, on ? 0.12 : 0.55, on ? 0 : (i - active) * 0.34, (90 + (1 - i) * 7) * DEG);
      out.s = L * (on ? 1.06 : 0.84);
      out.c.copy(TRACK_COLORS[i]);
      break;
    }
    case 'peek': {
      // Behind the image composition: only the round ends show at its edges.
      const P = [
        [-0.5, 0.06, 148, 0.5, 0.2, 0.62],
        [0.42, -0.5, 62, -0.3, -0.3, 0.7],
        [0.56, 0.3, -14, 0.35, 0.3, 0.55],
      ][i];
      out.p.set(P[0] * w, P[1] * h, -0.2);
      setQ(out.q, P[3], P[4], P[2] * DEG);
      out.s = P[5] * s;
      break;
    }
    case 'path': {
      // Direction: the rays line up tip to tail and point the way forward.
      const L = w * 0.3;
      out.p.set((i - 1.5) * w * 0.33, 0, 0);
      setQ(out.q, 0.5, 0, (i - 1) * -4 * DEG);
      out.s = L;
      break;
    }
  }
}

class Ray {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  v = new THREE.Vector3();
  sv = 0;
  constructor(geo: THREE.BufferGeometry) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: ORANGE.clone(),
      roughness: 0.58,
      metalness: 0,
      specularIntensity: 0.3,
      envMapIntensity: 0.3,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }
}

export class SignalEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  private group = new THREE.Group();
  private rays: Ray[] = [];
  private geo = rayGeometry();
  private key = new THREE.DirectionalLight(0xfff4e6, 2.2);
  private wall: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  private env: THREE.Texture | null = null;
  private raf = 0;
  private running = false;
  private disposed = false;
  private last = 0;
  private time = 0;
  private opening: number; // seconds since the opening started; Infinity when it is not playing
  private stages: HTMLElement[] = [];
  private stagesAt = -1;
  private px = 0;
  private py = 0;
  private tx = 0;
  private ty = 0;
  private dpr = 1;
  private cw = 1;
  private ch = 1;
  private slow = 0;
  private ema = 16;
  private first = true;
  private ro: ResizeObserver;
  private a: Target = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, c: new THREE.Color() };
  private b: Target = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, c: new THREE.Color() };
  private coarse = false;
  private shown = false;
  private lost = false;
  private bank = 0;

  /** anchored: the sculpture only shows next to its stages (pages whose middle sections cover the canvas). */
  constructor(
    private canvas: HTMLCanvasElement,
    private anchored = false,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping; // keep the brand orange exactly as lit, no filmic desaturation
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.coarse ? 1.5 : 2);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.env = pmrem.fromScene(room, 0.04).texture;
    this.scene.environment = this.env;
    room.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    pmrem.dispose();

    this.camera.position.set(0, 0, CAM_Z);
    this.key.position.set(-4.5, 6, 8);
    this.key.castShadow = true;
    const size = this.coarse ? 1024 : 2048;
    this.key.shadow.mapSize.set(size, size);
    const sc = this.key.shadow.camera;
    sc.left = -8;
    sc.right = 8;
    sc.top = 8;
    sc.bottom = -8;
    sc.near = 0.5;
    sc.far = 40;
    this.key.shadow.radius = 9;
    this.key.shadow.blurSamples = this.coarse ? 8 : 16;
    this.key.shadow.bias = -0.0004;
    this.scene.add(this.key, this.key.target);
    const fill = new THREE.DirectionalLight(0xffe2cf, 0.7);
    fill.position.set(6, -2, 5);
    this.scene.add(fill);

    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.2, color: 0x2a1408 }));
    this.wall.receiveShadow = true;
    this.scene.add(this.wall);

    for (let i = 0; i < 3; i++) {
      const r = new Ray(this.geo);
      this.rays.push(r);
      this.group.add(r.mesh);
    }
    this.scene.add(this.group);

    // Opening: once per visit, only when the page starts at the top.
    const play = !signalBus.opened && window.scrollY < 120;
    this.opening = play ? 0 : Infinity;
    signalBus.opened = true;
    if (play) {
      // Each ray starts far outside the frame, turned in depth; springs bring it home.
      const from = [
        [-7.5, 3.6, 3.5, 1.5, -1.1, 2.2],
        [6.5, 5.2, -2.5, -1.3, 1.2, -0.6],
        [5.5, -5.4, 4.5, 1.1, 0.9, -1.4],
      ];
      this.rays.forEach((r, i) => {
        r.mesh.position.set(from[i][0], from[i][1], from[i][2]);
        setQ(r.mesh.quaternion, from[i][3], from[i][4], from[i][5]);
        r.mesh.scale.setScalar(0.9);
      });
    }
    this.first = !play;

    this.ro = new ResizeObserver(() => {
      this.resize();
      this.wake();
    });
    this.ro.observe(canvas);
    this.resize();
    window.addEventListener('scroll', this.wake, { passive: true });
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    document.addEventListener('pointerleave', this.onLeave);
    document.addEventListener('visibilitychange', this.wake);
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.wake();
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __signal?: unknown }).__signal = this;
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    document.documentElement.classList.remove('signal-on');
    this.lost = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
  };
  private onRestored = () => {
    this.lost = false;
    this.wake();
  };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.tx = (e.clientX / window.innerWidth) * 2 - 1;
    this.ty = (e.clientY / window.innerHeight) * 2 - 1;
    this.wake();
  };
  private onLeave = () => {
    this.tx = 0;
    this.ty = 0;
  };

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.cw, this.ch, false);
    this.camera.aspect = this.cw / this.ch;
    this.camera.updateProjectionMatrix();
  }

  wake = () => {
    if (this.running || this.lost || this.disposed || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  };

  private frame = (now: number) => {
    if (this.disposed) return;
    const raw = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    // A slow GPU must not stretch the entrance into a long blank hero.
    const dt = Math.min(raw, 0.25);
    this.time += dt;
    if (this.opening !== Infinity) {
      this.opening += raw;
      if (raw > 0.4) {
        this.first = true;
        this.opening = Infinity;
        for (const ray of this.rays) {
          ray.v.setScalar(0);
          ray.sv = 0;
        }
      }
      if (this.opening > 2.4) this.opening = Infinity;
    }
    const visible = this.update(dt);
    if (visible) {
      this.renderer.render(this.scene, this.camera);
      if (!document.documentElement.classList.contains('signal-on')) document.documentElement.classList.add('signal-on');
      this.measure(raw * 1000);
      this.shown = true;
    } else if (this.shown) {
      this.renderer.clear(); // do not leave a frozen frame behind when rendering pauses
      this.shown = false;
    }
    // Keep running while the sculpture is on screen (it is never fully still); stop when it is not.
    if (visible && !document.hidden) this.raf = requestAnimationFrame(this.frame);
    else this.running = false;
  };

  /** Adaptive quality: step the pixel ratio down, then drop shadows, when frames are consistently slow. */
  private measure(ms: number) {
    this.ema += (ms - this.ema) * 0.08;
    signalBus.stats.frames++;
    signalBus.stats.fps = Math.round(1000 / this.ema);
    signalBus.stats.dpr = this.dpr;
    if (this.time < 2.5 && this.ema < 80) return;
    this.slow = this.ema > 24 ? this.slow + 1 : 0;
    if (this.slow > (this.ema > 80 ? 6 : 45)) {
      this.slow = 0;
      if (this.dpr > 1) {
        this.dpr = Math.max(1, this.dpr - 0.5);
        this.resize();
      } else if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false;
        this.key.castShadow = false;
        this.wall.visible = false;
      }
    }
  }

  private update(dt: number): boolean {
    if (this.time - this.stagesAt > 0.5 || this.stages.some((s) => !s.isConnected)) {
      this.stages = Array.from(document.querySelectorAll<HTMLElement>('[data-signal]')).filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
      this.stagesAt = this.time;
    }
    const n = this.stages.length;
    if (!n) return false;
    const cr = this.canvas.getBoundingClientRect();
    const mid = window.innerHeight / 2;
    const rects = this.stages.map((e) => e.getBoundingClientRect());
    let ia = 0;
    for (let i = 0; i < n; i++) if (rects[i].top + rects[i].height / 2 - mid <= 0) ia = i;
    const ib = Math.min(n - 1, ia + 1);
    const fa = rects[ia].top + rects[ia].height / 2 - mid;
    const fb = rects[ib].top + rects[ib].height / 2 - mid;
    const t = ia === ib || fa > 0 ? 0 : clamp01(-fa / Math.max(1, fb - fa));
    const tt = smooth(0.1, 0.9, t);

    const u = WORLD_H / this.ch;
    const world = (r: DOMRect) => ({
      x: (r.left - cr.left + r.width / 2 - this.cw / 2) * u,
      y: -(r.top - cr.top + r.height / 2 - this.ch / 2) * u,
      w: r.width * u,
      h: r.height * u,
    });
    const A = world(rects[ia]);
    const B = world(rects[ib]);
    const gx = A.x + (B.x - A.x) * tt;
    const gy = A.y + (B.y - A.y) * tt;
    const size = Math.min(A.w, A.h) + (Math.min(B.w, B.h) - Math.min(A.w, A.h)) * tt;
    this.group.position.set(gx, gy, 0);
    this.wall.position.set(gx, gy, -0.16 * size - 0.25);

    // Pointer: a damped tilt of the whole group (common fate), never a direct mapping.
    const k = 1 - Math.exp(-dt * 3.2);
    this.px += (this.tx - this.px) * k;
    this.py += (this.ty - this.py) * k;
    const amb = this.coarse ? 1.5 : 1;
    this.group.rotation.y = this.px * 0.2 + Math.sin(this.time * 0.43) * 0.05 * amb;
    this.group.rotation.x = this.py * 0.13 + Math.sin(this.time * 0.31 + 1.3) * 0.028 * amb;
    // Arc through the handoff between two anchors. Settle back into the original
    // silhouettes at either end and sweep the reflection across the leading edge.
    const arc = 4 * tt * (1 - tt);
    this.bank += (arc * (B.x < A.x ? -1 : 1) - this.bank) * (1 - Math.exp(-dt * 6));
    this.group.rotation.z = this.bank * 0.095;
    this.key.position.set(-4.5 + this.px * 1.6 + this.bank * 3, 6 - this.py * 1.1, 8);

    const poseA = this.stages[ia].dataset.signal as Pose;
    const poseB = this.stages[ib].dataset.signal as Pose;
    const opening = this.opening !== Infinity;
    const stiff = opening ? 22 : 130;
    const zeta = opening ? 0.72 : 1;
    const qRate = opening ? 4.2 : 11;
    for (let i = 0; i < 3; i++) {
      const ray = this.rays[i];
      const ti = smooth(0, 1, clamp01(tt * 1.3 - i * 0.15));
      poseTarget(poseA, i, A.w, A.h, signalBus.active, this.a);
      if (ti > 0) {
        poseTarget(poseB, i, B.w, B.h, signalBus.active, this.b);
        this.a.p.lerp(this.b.p, ti);
        // Staggered depth keeps the crossing rays visually separated.
        this.a.p.z += (3 - i) * 0.13 * Math.sin(ti * Math.PI);
        this.a.q.slerp(this.b.q, ti);
        this.a.s += (this.b.s - this.a.s) * ti;
        // colour switches at the midpoint and is eased in time (below), never held on a mixed hue
        if (ti > 0.5) this.a.c.copy(this.b.c);
      }
      // a breath: the fan opens and closes by a degree
      euler.set(0, 0, Math.sin(this.time * 0.6 + i * 1.9) * 0.012, 'ZYX');
      this.a.q.multiply(_q.setFromEuler(euler));

      const m = ray.mesh;
      if (this.first) {
        m.position.copy(this.a.p);
        m.quaternion.copy(this.a.q);
        m.scale.setScalar(this.a.s);
        m.material.color.copy(this.a.c);
        continue;
      }
      if (opening && this.opening < 0.12 + i * 0.11) continue; // staggered release
      const steps = Math.max(2, Math.ceil(dt * 60));
      const h = dt / steps;
      for (let sI = 0; sI < steps; sI++) {
        const kx = stiff * 1.5;
        const ky = stiff;
        const kz = stiff * 0.8;
        ray.v.x += (-kx * (m.position.x - this.a.p.x) - 2 * zeta * Math.sqrt(kx) * ray.v.x) * h;
        ray.v.y += (-ky * (m.position.y - this.a.p.y) - 2 * zeta * Math.sqrt(ky) * ray.v.y) * h;
        ray.v.z += (-kz * (m.position.z - this.a.p.z) - 2 * zeta * Math.sqrt(kz) * ray.v.z) * h;
        m.position.addScaledVector(ray.v, h);
        ray.sv += (-stiff * (m.scale.x - this.a.s) - 2 * zeta * Math.sqrt(stiff) * ray.sv) * h;
        m.scale.setScalar(Math.max(0.001, m.scale.x + ray.sv * h));
      }
      m.quaternion.slerp(this.a.q, 1 - Math.exp(-dt * qRate));
      m.material.color.lerp(this.a.c, 1 - Math.exp(-dt * 7));
    }
    this.first = false;

    // On screen? (generous margin: the rays can be large)
    if (this.anchored && !opening) {
      // Rendered only while one of the two stages it rests on is near the viewport.
      const pad = window.innerHeight * 0.6;
      const near = (r: DOMRect) => r.bottom > -pad && r.top < window.innerHeight + pad;
      return near(rects[ia]) || near(rects[ib]);
    }
    const top = gy + size * 1.6;
    const bottom = gy - size * 1.6;
    return opening || (bottom < WORLD_H / 2 && top > -WORLD_H / 2);
  }

  dispose() {
    this.disposed = true;
    if (this.time < 0.3) signalBus.opened = false; // interrupted before it was seen (dev double-mount)
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener('scroll', this.wake);
    window.removeEventListener('pointermove', this.onPointer);
    document.removeEventListener('pointerleave', this.onLeave);
    document.removeEventListener('visibilitychange', this.wake);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    document.documentElement.classList.remove('signal-on');
    this.geo.dispose();
    this.rays.forEach((r) => r.mesh.material.dispose());
    this.wall.geometry.dispose();
    this.wall.material.dispose();
    this.env?.dispose();
    this.key.shadow.map?.dispose();
    this.renderer.dispose();
  }
}

const _q = new THREE.Quaternion();
