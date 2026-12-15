"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";
import { disposeTree, hasHardwareWebGL, isSoftwareRenderer, makeComb, makeMiniPole, makeScissors, makeStripeTexture } from "@/components/three/barber-props";

/**
 * 3D background for every page but the home page (which has its own scene):
 * small barber poles, scissors and combs drifting at the edges in gold dust,
 * dimmed behind the content. It follows the pointer and the scroll a little.
 * Light on purpose: low pixel ratio, ~30 fps, paused in hidden tabs, one still
 * frame for reduced motion, and nothing at all without a real GPU.
 */
export function PageBackdrop3D() {
  const pathname = usePathname();
  if (pathname === "/") return null;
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
      if (isSoftwareRenderer(renderer.getContext())) {
        renderer.dispose();
        return; // the CSS background stays
      }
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

      // Props sit near the edges (x in view units, refreshed on resize) so text stays clear.
      type Prop = { obj: InstanceType<typeof THREE.Object3D>; side: 1 | -1; y: number; z: number; spin: number; phase: number };
      const props: Prop[] = [];
      const add = (obj: Prop["obj"], side: 1 | -1, y: number, z: number, scale: number, spin: number) => {
        obj.scale.setScalar(scale);
        obj.rotation.set(Math.random() * 0.6, Math.random() * Math.PI, side * 0.5);
        scene.add(obj);
        props.push({ obj, side, y, z, spin, phase: Math.random() * Math.PI * 2 });
      };
      const pole1 = makeMiniPole(THREE, stripeTex, chrome, gold);
      pole1.rotation.z = 0.25;
      add(pole1, 1, 1.6, -2, 0.75, 0.25);
      add(makeMiniPole(THREE, stripeTex, chrome, gold), -1, -2.6, -4, 0.6, -0.2);
      const scissorsA = makeScissors(THREE, chrome, gold);
      add(scissorsA.group, -1, 2.4, -1, 0.8, 0.35);
      const scissorsB = makeScissors(THREE, chrome, gold);
      add(scissorsB.group, 1, -2.2, -3, 0.7, -0.3);
      add(makeComb(THREE, gold), -1, -0.2, -2.5, 0.9, 0.2);
      add(makeComb(THREE, gold), 1, -0.6, -5, 0.8, -0.25);

      const count = 260;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 22;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const dust = new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({ color: 0xe8c27a, size: 0.04, transparent: true, opacity: 0.6, depthWrite: false }),
      );
      scene.add(dust);

      let halfWidth = 6; // half the visible width at z = 0, in scene units
      let inset = 1.4; // how far in from the screen edge the props sit
      const resize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        halfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z * camera.aspect;
        // On a phone the props shrink and hug the edges more.
        const phone = camera.aspect < 0.8;
        const scale = phone ? 0.55 : 1;
        inset = phone ? 0.15 : 1.4; // half out of the screen on a phone, clear of the text
        for (const p of props) p.obj.scale.setScalar((p.obj.userData.base ??= p.obj.scale.x) * scale);
        if (reduceMotion) render(0);
      };

      const pointer = { x: 0, y: 0 };
      const onPointer = (e: PointerEvent) => {
        pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
        pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
      };

      const render = (t: number) => {
        const scroll = window.scrollY / Math.max(window.innerHeight, 1);
        for (const p of props) {
          // Edge position with depth: farther props stay visible a little farther in.
          const x = p.side * (halfWidth * (1 - 0.08 * p.z) - inset);
          p.obj.position.set(x, p.y + Math.sin(t * 0.5 + p.phase) * 0.25 + scroll * (0.6 - p.z * 0.15), p.z);
          p.obj.rotation.y += p.spin * 0.016;
          p.obj.rotation.x = Math.sin(t * 0.3 + p.phase) * 0.3;
        }
        const snip = (Math.sin(t * 2) + 1) * 0.15;
        scissorsA.left.rotation.z = snip;
        scissorsA.right.rotation.z = -snip;
        scissorsB.left.rotation.z = -snip;
        scissorsB.right.rotation.z = snip;
        stripeTex.offset.y = -t * 0.15;
        dust.rotation.y = t * 0.015;
        dust.position.y = scroll * 0.8;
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
        last = now;
        render(clock.getElapsedTime());
      };
      if (reduceMotion) {
        render(0);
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
      className="pointer-events-none fixed inset-0 -z-1 opacity-45"
    />
  );
}
