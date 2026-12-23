"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";
import { disposeTree, hasHardwareWebGL, makeComb, makeMiniPole, makeScissors, makeStripeTexture } from "@/components/three/barber-props";

/** Screens the shop works in: no moving objects behind schedules, forms and prices. */
const WORK_AREAS = ["/staff", "/owner"];

/**
 * 3D background for the client pages but the home page (which has its own scene):
 * a field of barber poles, snipping scissors and combs rising through gold dust
 * across the whole screen, the middle ones deeper and fogged so text stays
 * readable. It follows the pointer and the scroll a little.
 * Light on purpose: low pixel ratio, ~30 fps, paused in hidden tabs, one still
 * frame for reduced motion, and nothing at all without a real GPU.
 */
export function PageBackdrop3D() {
  const pathname = usePathname();
  if (pathname === "/") return null;
  if (WORK_AREAS.some((area) => pathname === area || pathname.startsWith(`${area}/`))) return null;
  return <Backdrop />;
}

function Backdrop() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      // Start once the page is idle, so the background never competes with the
      // first clicks, and only with a real GPU.
      await new Promise<void>((resolve) =>
        "requestIdleCallback" in window ? requestIdleCallback(() => resolve(), { timeout: 2500 }) : setTimeout(resolve, 1200),
      );
      if (disposed || !hasHardwareWebGL()) return;
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed) return;

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envMap;

      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0, 0, 12);

      const key = new THREE.DirectionalLight(0xffe2b0, 2);
      key.position.set(3, 4, 5);
      scene.add(key, new THREE.AmbientLight(0xffffff, 0.2));

      const chrome = new THREE.MeshStandardMaterial({ color: 0xd9d9de, metalness: 1, roughness: 0.2 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: 0.3 });
      const stripeTex = makeStripeTexture(THREE);

      // Fog fades the deeper props into the dark, so the middle of the page stays readable.
      scene.fog = new THREE.Fog(0x0c0b0a, 12, 30);

      // A field of tools rising slowly across the whole screen and wrapping around.
      // Positions are kept in view units (-1..1) and turned into scene units per depth.
      type Prop = {
        obj: InstanceType<typeof THREE.Object3D>;
        nx: number;
        ny: number;
        z: number;
        speed: number;
        spin: number;
        phase: number;
        snip?: { left: InstanceType<typeof THREE.Object3D>; right: InstanceType<typeof THREE.Object3D> };
      };
      const phone = window.innerWidth / window.innerHeight < 0.8;
      const total = phone ? 11 : 20;
      const props: Prop[] = [];
      for (let i = 0; i < total; i++) {
        const kind = i % 3;
        let obj: Prop["obj"];
        let snip: Prop["snip"];
        if (kind === 0) {
          obj = makeMiniPole(THREE, stripeTex, chrome, gold);
          obj.scale.setScalar(0.55);
        } else if (kind === 1) {
          const sc = makeScissors(THREE, chrome, gold);
          obj = sc.group;
          snip = { left: sc.left, right: sc.right };
          obj.scale.setScalar(0.8);
        } else {
          obj = makeComb(THREE, gold);
          obj.scale.setScalar(0.9);
        }
        // Spread evenly in x; the ones in the middle go deeper (smaller, fogged).
        const nx = -0.95 + (1.9 * (i + 0.5)) / total + (Math.random() - 0.5) * 0.08;
        const middle = Math.abs(nx) < 0.55;
        const z = middle ? -8 - Math.random() * 8 : -1 - Math.random() * 6;
        obj.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        scene.add(obj);
        props.push({
          obj,
          nx,
          ny: Math.random() * 2.4 - 1.2,
          z,
          speed: 0.025 + Math.random() * 0.035, // view heights per second
          spin: (Math.random() - 0.5) * 0.8,
          phase: Math.random() * Math.PI * 2,
          snip,
        });
      }

      // Gold dust rising and wrapping, in view units too.
      const count = phone ? 350 : 700;
      const dustView = new Float32Array(count * 3); // nx, ny, z
      for (let i = 0; i < count; i++) {
        dustView[i * 3] = Math.random() * 2 - 1;
        dustView[i * 3 + 1] = Math.random() * 2 - 1;
        dustView[i * 3 + 2] = -Math.random() * 14 + 2;
      }
      const positions = new Float32Array(count * 3);
      const dustGeo = new THREE.BufferGeometry();
      const dustAttr = new THREE.BufferAttribute(positions, 3);
      dustGeo.setAttribute("position", dustAttr);
      const dust = new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({ color: 0xe8c27a, size: 0.05, transparent: true, opacity: 0.75, depthWrite: false }),
      );
      scene.add(dust);

      // Half the visible height at a depth, in scene units.
      let tanHalfFov = Math.tan((camera.fov * Math.PI) / 360);
      const halfHeightAt = (z: number) => tanHalfFov * (camera.position.z - z);
      const resize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        tanHalfFov = Math.tan((camera.fov * Math.PI) / 360);
        if (reduceMotion) render(0, 0);
      };

      const pointer = { x: 0, y: 0 };
      const onPointer = (e: PointerEvent) => {
        pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
        pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
      };

      const wrap = (v: number) => (v > 1.25 ? v - 2.5 : v);
      const render = (t: number, dt: number) => {
        const scroll = window.scrollY / Math.max(window.innerHeight, 1);
        const snip = (Math.sin(t * 2.4) + 1) * 0.16;
        for (const p of props) {
          p.ny = wrap(p.ny + p.speed * dt);
          const hh = halfHeightAt(p.z);
          const y = (p.ny + scroll * 0.15) * hh;
          p.obj.position.set(p.nx * hh * camera.aspect + Math.sin(t * 0.4 + p.phase) * 0.3, y, p.z);
          p.obj.rotation.y += p.spin * dt;
          p.obj.rotation.x += p.spin * 0.5 * dt;
          if (p.snip) {
            p.snip.left.rotation.z = snip;
            p.snip.right.rotation.z = -snip;
          }
        }
        for (let i = 0; i < count; i++) {
          const z = dustView[i * 3 + 2]!;
          const ny = wrap(dustView[i * 3 + 1]! + 0.03 * dt);
          dustView[i * 3 + 1] = ny;
          const hh = halfHeightAt(z);
          positions[i * 3] = dustView[i * 3]! * hh * camera.aspect + Math.sin(t * 0.5 + i) * 0.08;
          positions[i * 3 + 1] = ny * hh;
          positions[i * 3 + 2] = z;
        }
        dustAttr.needsUpdate = true;
        stripeTex.offset.y = -t * 0.15;
        camera.position.x += (pointer.x * 0.6 - camera.position.x) * 0.04;
        camera.position.y += (-pointer.y * 0.4 - camera.position.y) * 0.04;
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      };

      resize();
      window.addEventListener("resize", resize);

      const clock = new THREE.Clock();
      let frame = 0;
      let last = 0;
      const loop = (now: number) => {
        frame = requestAnimationFrame(loop);
        if (document.hidden || now - last < 33) return; // ~30 fps is plenty for a background
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
        last = now;
        render(clock.getElapsedTime(), dt);
      };
      if (reduceMotion) {
        render(0, 0);
      } else {
        window.addEventListener("pointermove", onPointer, { passive: true });
        frame = requestAnimationFrame(loop);
      }
      el.dataset.ready = "true";

      cleanup = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("resize", resize);
        window.removeEventListener("pointermove", onPointer);
        disposeTree(THREE, scene);
        stripeTex.dispose();
        envMap.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => {
      // No WebGL or no GPU: the CSS background stays.
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={host}
      aria-hidden="true"
      data-testid="page-backdrop-3d"
      className="pointer-events-none fixed inset-0 -z-1 opacity-75"
    />
  );
}
