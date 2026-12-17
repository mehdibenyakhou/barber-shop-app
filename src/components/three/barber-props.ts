import type * as ThreeNS from "three";

type Three = typeof ThreeNS;

/** Red, white and blue diagonal stripes; seamless when the texture repeats. */
export function makeStripeTexture(THREE: Three) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const bands = [
    [200, 16, 46],
    [246, 241, 231],
    [29, 63, 143],
    [246, 241, 231],
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = bands[Math.floor(((x + y) % 128) / 32)]!;
      const i = (y * size + x) * 4;
      img.data[i] = r!;
      img.data[i + 1] = g!;
      img.data[i + 2] = b!;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

/** Two blades on a pivot; rotate `left`/`right` around z to snip. */
export function makeScissors(THREE: Three, chrome: ThreeNS.Material, gold: ThreeNS.Material) {
  const group = new THREE.Group();
  const makeHalf = (side: 1 | -1) => {
    const half = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.5, 0.03), chrome);
    blade.position.y = 0.75;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.25, 4), chrome);
    tip.position.y = 1.62;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 12, 40), gold);
    handle.position.set(side * 0.16, -0.42, 0);
    const shank = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.03), chrome);
    shank.position.set(side * 0.05, -0.14, 0);
    shank.rotation.z = side * 0.35;
    half.add(blade, tip, handle, shank);
    return half;
  };
  const left = makeHalf(-1);
  const right = makeHalf(1);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 16), gold);
  pin.rotation.x = Math.PI / 2;
  group.add(left, right, pin);
  return { group, left, right };
}

export function makeComb(THREE: Three, gold: ThreeNS.Material) {
  const comb = new THREE.Group();
  comb.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.05), gold));
  for (let i = 0; i < 18; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.32, 0.04), gold);
    tooth.position.set(-0.64 + i * 0.075, -0.22, 0);
    comb.add(tooth);
  }
  return comb;
}

/** A small barber pole without glass (cheap enough for a page background). */
export function makeMiniPole(THREE: Three, stripes: ThreeNS.Texture, chrome: ThreeNS.Material, gold: ThreeNS.Material) {
  const pole = new THREE.Group();
  pole.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 3.6, 40, 1, true),
      new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.35, metalness: 0 }),
    ),
  );
  for (const sign of [1, -1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.3, 40), chrome);
    cap.position.y = sign * 1.95;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.05, 12, 40), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = sign * 1.78;
    pole.add(cap, ring);
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 12), gold);
  finial.position.y = 2.3;
  pole.add(finial);
  return pole;
}

/** Frees every geometry and material under `root`. */
export function disposeTree(THREE: Three, root: ThreeNS.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
      o.geometry.dispose();
      const m = o.material as ThreeNS.Material | ThreeNS.Material[];
      (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    }
  });
}

/**
 * True when WebGL runs on the CPU (SwiftShader, llvmpipe...). Some browsers
 * fall back to it silently even with failIfMajorPerformanceCaveat, and a
 * full-page animated background would then slow every page down.
 */
export function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

let hardwareWebGL: boolean | undefined;

/**
 * Cheap check before loading three.js: a real GPU behind WebGL? Remembered for
 * the tab, so full page loads do not create a test context every time.
 */
export function hasHardwareWebGL() {
  if (hardwareWebGL !== undefined) return hardwareWebGL;
  const saved = sessionStorage.getItem("hardware-webgl");
  if (saved) return (hardwareWebGL = saved === "1");
  let ok = false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (gl) {
      ok = !isSoftwareRenderer(gl);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    ok = false;
  }
  sessionStorage.setItem("hardware-webgl", ok ? "1" : "0");
  return (hardwareWebGL = ok);
}
