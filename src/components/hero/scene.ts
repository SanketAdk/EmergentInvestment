import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";

/*
 * One scene for all slides: dust, then a star, then a galaxy. Every grain has a
 * place in each of the three, and the graphics card moves it between them, so a
 * change of slide costs nothing more than one number. Only white and greys.
 */

export type HeroScene = {
  /** 0 is dust, 1 the star, 2 the galaxy. When it is not `moving`, it is there at once and stands still. */
  show: (slide: number, moving: boolean) => void;
  /** From -1 to 1 in both directions, from the middle. */
  point: (x: number, y: number) => void;
  resize: () => void;
  /** While it can be seen, and when it cannot. */
  run: () => void;
  pause: () => void;
  dispose: () => void;
};

type Options = { slide: number; small: boolean; onLost: () => void };

/** The same numbers on every visit, so that the still image fits the scene. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function grains(count: number): BufferGeometry {
  const random = randomFrom(7);
  const spread = () => random() + random() + random() - 1.5;
  const dust = new Float32Array(count * 3);
  const star = new Float32Array(count * 3);
  const galaxy = new Float32Array(count * 3);
  const look = new Float32Array(count * 2);
  for (let index = 0; index < count; index++) {
    const at = index * 3;
    dust.set([spread() * 9, spread() * 5, spread() * 7], at);

    // Most in a small ball, the rest in a thin disc that still falls inward.
    const turn = random() * Math.PI * 2;
    if (random() < 0.3) {
      const radius = 0.62 * Math.sqrt(random());
      const height = random() * 2 - 1;
      const flat = Math.sqrt(1 - height * height);
      star.set([Math.cos(turn) * flat * radius, height * radius, Math.sin(turn) * flat * radius], at);
    } else {
      const radius = 0.8 + 6.5 * random() ** 1.7;
      const swirl = turn + 5 / radius;
      star.set([Math.cos(swirl) * radius, spread() * 0.12 * radius, Math.sin(swirl) * radius], at);
    }

    // A round middle, two wide arms, and a thin haze between them.
    const kind = random();
    if (kind < 0.16) {
      const radius = 0.9 * random() ** 1.5;
      const height = random() * 2 - 1;
      const flat = Math.sqrt(1 - height * height);
      galaxy.set([Math.cos(turn) * flat * radius, height * radius * 0.6, Math.sin(turn) * flat * radius], at);
    } else {
      const radius = 0.4 + 6.2 * random() ** 1.25;
      const arm = Math.floor(random() * 2) * Math.PI + Math.log(radius + 0.6) * 3;
      const angle = kind < 0.34 ? turn : arm + spread() * (0.4 + 0.3 / radius);
      const wide = spread() * 0.35;
      galaxy.set(
        [Math.cos(angle) * (radius + wide), spread() * 0.16, Math.sin(angle) * (radius + wide)],
        at,
      );
    }
    // Size and brightness. A few large ones among many small.
    look.set([0.5 + 2.2 * random() ** 6, 0.25 + 0.75 * random()], index * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(dust, 3));
  geometry.setAttribute("star", new BufferAttribute(star, 3));
  geometry.setAttribute("galaxy", new BufferAttribute(galaxy, 3));
  geometry.setAttribute("look", new BufferAttribute(look, 2));
  return geometry;
}

const grainVertex = /* glsl */ `
  attribute vec3 star;
  attribute vec3 galaxy;
  attribute vec2 look;
  uniform float stage;
  uniform float time;
  uniform float scale;
  varying float light;

  vec3 turned(vec3 at, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(at.x * c - at.z * s, at.y, at.x * s + at.z * c);
  }

  void main() {
    // Each grain starts a little earlier or later than the others.
    float late = look.y * 0.35;
    float toStar = smoothstep(late, late + 0.65, stage);
    float toGalaxy = smoothstep(late, late + 0.65, stage - 1.0);
    vec3 drift = position + 0.18 * vec3(
      sin(time * 0.11 + position.y * 2.0),
      cos(time * 0.09 + position.x * 2.0),
      sin(time * 0.07 + position.z * 2.0)
    );
    // Falling inward in a spiral: it turns most in the middle of the way.
    vec3 gathered = turned(mix(drift, star, toStar), 4.0 * toStar * (1.0 - toStar) + time * 0.05 * toStar);
    vec3 at = mix(gathered, turned(galaxy, time * 0.025), toGalaxy);
    vec4 seen = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * seen;
    gl_PointSize = clamp(look.x * scale / -seen.z, 1.0, 14.0 * scale / 30.0);
    light = look.y * (0.62 + 0.25 * toStar + 0.45 * toGalaxy);
  }
`;
const grainFragment = /* glsl */ `
  uniform float shown;
  varying float light;
  void main() {
    float far = length(gl_PointCoord - 0.5) * 2.0;
    float soft = 1.0 - smoothstep(0.0, 1.0, far);
    gl_FragColor = vec4(vec3(soft * soft * light * shown), 1.0);
  }
`;
const glowVertex = /* glsl */ `
  varying vec2 at;
  void main() {
    at = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const glowFragment = /* glsl */ `
  uniform float strength;
  varying vec2 at;
  void main() {
    float far = length(at);
    float glow = exp(-far * 5.5) * 0.8 + exp(-far * 22.0);
    gl_FragColor = vec4(vec3(glow * strength * (1.0 - smoothstep(0.7, 1.0, far))), 1.0);
  }
`;

/**
 * How far away, how high, and how bright the star is, for each of the three.
 * `middle` is what the camera looks at: above the star, so that it shines below
 * the words and not behind them.
 */
const views = [
  { distance: 8, height: 0.6, glow: 0, middle: 0 },
  { distance: 8, height: 2.2, glow: 0.95, middle: 1.7 },
  { distance: 6.6, height: 5.4, glow: 0.45, middle: 1.1 },
] as const;

function viewAt(stage: number) {
  const from = Math.min(Math.floor(stage), 1);
  const [a, b] = [views[from] ?? views[0], views[from + 1] ?? views[2]];
  const part = stage - from;
  const mix = (one: number, two: number) => one + (two - one) * part;
  return {
    distance: mix(a.distance, b.distance),
    height: mix(a.height, b.height),
    glow: mix(a.glow, b.glow),
    middle: mix(a.middle, b.middle),
  };
}

/** Throws when the browser cannot draw it. Then the still image stays. */
export function createScene(canvas: HTMLCanvasElement, { slide, small, onLost }: Options): HeroScene {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: false,
  });
  renderer.setClearColor(0x000000, 1);
  const density = Math.min(window.devicePixelRatio, small ? 1.5 : 2);
  renderer.setPixelRatio(density);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 60);
  const all = new Group();
  const geometry = grains(small ? 4500 : 14000);
  const dots = new ShaderMaterial({
    uniforms: { stage: { value: slide }, time: { value: 0 }, scale: { value: 30 }, shown: { value: 1 } },
    vertexShader: grainVertex,
    fragmentShader: grainFragment,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const plane = new PlaneGeometry(9, 9);
  const light = new ShaderMaterial({
    uniforms: { strength: { value: 0 } },
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const glow = new Mesh(plane, light);
  const points = new Points(geometry, dots);
  // The grains move in the shader, so their box is not known here.
  points.frustumCulled = false;
  all.add(points);
  scene.add(all, glow);

  let target = slide;
  let stage = slide;
  let time = 0;
  let last = 0;
  let frame = 0;
  let moving = true;
  let seen = false;
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 };

  function draw() {
    const view = viewAt(stage);
    dots.uniforms.stage!.value = stage;
    dots.uniforms.time!.value = time;
    light.uniforms.strength!.value = view.glow;
    camera.position.set(pointer.x * 0.7, view.height - pointer.y * 0.4, view.distance);
    camera.lookAt(0, view.middle, 0);
    all.rotation.z = 0.12;
    glow.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    // After a pause, go on from there and do not jump.
    const seconds = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    time += seconds;
    // About three seconds from one slide to the next, slower at the end.
    stage += (target - stage) * (1 - Math.exp(-seconds * 1.3));
    if (Math.abs(target - stage) < 0.0005) stage = target;
    pointer.x += (pointer.toX - pointer.x) * Math.min(1, seconds * 1.5);
    pointer.y += (pointer.toY - pointer.y) * Math.min(1, seconds * 1.5);
    draw();
  }
  function lost(event: Event) {
    event.preventDefault();
    stop();
    onLost();
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // A tall screen would show only the middle of it.
    camera.fov = width < height ? 68 : 50;
    camera.updateProjectionMatrix();
    dots.uniforms.scale!.value = 30 * density;
    draw();
  }
  function run() {
    if (frame || !moving || !seen) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  canvas.addEventListener("webglcontextlost", lost);
  resize();
  return {
    show: (next, move) => {
      target = Math.max(0, Math.min(2, next));
      moving = move;
      if (moving) return run();
      stop();
      stage = target;
      draw();
    },
    point: (x, y) => {
      pointer.toX = x;
      pointer.toY = y;
    },
    resize,
    run: () => {
      seen = true;
      run();
    },
    pause: () => {
      seen = false;
      stop();
    },
    dispose: () => {
      stop();
      canvas.removeEventListener("webglcontextlost", lost);
      geometry.dispose();
      plane.dispose();
      dots.dispose();
      light.dispose();
      renderer.dispose();
      // Browsers allow only a few at once, and would drop another page's scene.
      renderer.forceContextLoss();
    },
  };
}
