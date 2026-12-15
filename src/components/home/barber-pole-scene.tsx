"use client";

import type { Material } from "three";
import { useEffect, useRef } from "react";

/**
 * Original 3D hero: a glass barber pole with turning stripes, chrome caps,
 * floating chrome scissors and warm gold dust. three.js is loaded in the browser
 * only, the scene pauses off screen, and it holds still for reduced motion.
 */
export function BarberPoleScene({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed) return;

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Software-only WebGL (no GPU) would make the page sluggish: keep the gradient instead.
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.style.display = "block";
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envMap;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
      camera.position.set(0, 0.3, 11);

      const key = new THREE.DirectionalLight(0xffe2b0, 2.2);
      key.position.set(3, 4, 5);
      const rim = new THREE.DirectionalLight(0x88aaff, 1.2);
      rim.position.set(-4, 1, -3);
      scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.25));

      // ---- barber pole
      const pole = new THREE.Group();
      scene.add(pole);

      const stripes = document.createElement("canvas");
      stripes.width = 256;
      stripes.height = 256;
      const ctx = stripes.getContext("2d")!;
      // Diagonal stripes from (x + y) mod period: seamless when the texture repeats.
      const img = ctx.createImageData(256, 256);
      const bands = [
        [200, 16, 46],
        [246, 241, 231],
        [29, 63, 143],
        [246, 241, 231],
      ];
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const [r, g, b] = bands[Math.floor(((x + y) % 128) / 32)]!;
          const i = (y * 256 + x) * 4;
          img.data[i] = r!;
          img.data[i + 1] = g!;
          img.data[i + 2] = b!;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const stripeTex = new THREE.CanvasTexture(stripes);
      stripeTex.colorSpace = THREE.SRGBColorSpace;
      stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
      stripeTex.repeat.set(2, 2);
      stripeTex.anisotropy = 4;

      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 3.6, 64, 1, true),
        new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.35, metalness: 0 }),
      );
      pole.add(core);

      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.78, 3.7, 64, 1, true),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.05,
          metalness: 0,
          transmission: 1,
          thickness: 0.3,
          ior: 1.45,
          transparent: true,
          opacity: 0.35,
          envMapIntensity: 1.4,
        }),
      );
      pole.add(glass);

      const chrome = new THREE.MeshStandardMaterial({ color: 0xd9d9de, metalness: 1, roughness: 0.18 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: 0.28 });
      for (const sign of [1, -1]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 64), chrome);
        cap.position.y = sign * 2.0;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.06, 16, 64), gold);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = sign * 1.82;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), chrome);
        dome.position.y = sign * 2.17;
        if (sign < 0) dome.rotation.x = Math.PI;
        pole.add(cap, ring, dome);
      }
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 16), gold);
      finial.position.y = 2.88;
      pole.add(finial);

      // ---- scissors (two blades on a pivot, opening and closing)
      const scissors = new THREE.Group();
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
      scissors.add(left, right, pin);
      scissors.scale.setScalar(0.85);
      scissors.position.set(1.55, 0.9, 0.6);
      scissors.rotation.set(0.3, -0.5, -0.6);
      scene.add(scissors);

      // ---- comb
      const comb = new THREE.Group();
      const spine = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.05), gold);
      comb.add(spine);
      for (let i = 0; i < 18; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.32, 0.04), gold);
        tooth.position.set(-0.64 + i * 0.075, -0.22, 0);
        comb.add(tooth);
      }
      comb.position.set(-1.7, -1.1, 0.4);
      comb.rotation.set(0.2, 0.6, 0.5);
      scene.add(comb);

      // ---- gold dust
      const count = 220;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 9;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 7;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const dust = new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({ color: 0xe8c27a, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false }),
      );
      scene.add(dust);

      // ---- sizing, pointer, visibility
      const resize = () => {
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        camera.aspect = width / height;
        // Keep the whole pole in frame on tall phone screens.
        camera.position.z = camera.aspect < 0.8 ? 15 : camera.aspect < 1.1 ? 12.5 : 11;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(el);

      const pointer = { x: 0, y: 0 };
      const onPointer = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(([entry]) => {
        visible = entry?.isIntersecting ?? true;
      });
      io.observe(el);

      const clock = new THREE.Clock();
      let frame = 0;
      const render = () => {
        const t = clock.getElapsedTime();
        stripeTex.offset.y = -t * 0.18;
        pole.rotation.y = t * 0.25;
        pole.rotation.x += (pointer.y * 0.12 - pole.rotation.x) * 0.05;
        pole.rotation.z += (-pointer.x * 0.08 - pole.rotation.z) * 0.05;
        const snip = (Math.sin(t * 2.2) + 1) * 0.16;
        left.rotation.z = snip;
        right.rotation.z = -snip;
        scissors.position.y = 0.9 + Math.sin(t * 0.9) * 0.15;
        scissors.rotation.y = -0.5 + Math.sin(t * 0.5) * 0.3;
        comb.position.y = -1.1 + Math.sin(t * 0.8 + 1) * 0.12;
        comb.rotation.z = 0.5 + Math.sin(t * 0.6) * 0.1;
        dust.rotation.y = t * 0.02;
        dust.position.y = Math.sin(t * 0.3) * 0.1;
        renderer.render(scene, camera);
      };
      const loop = () => {
        frame = requestAnimationFrame(loop);
        if (visible && !document.hidden) render();
      };
      if (reduceMotion) {
        render();
      } else {
        loop();
      }

      cleanup = () => {
        cancelAnimationFrame(frame);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onPointer);
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
            o.geometry.dispose();
            const m = o.material as Material | Material[];
            (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
          }
        });
        stripeTex.dispose();
        envMap.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => {
      // No WebGL: the page still works, the gradient behind stays.
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={host} className={className} data-testid="hero-3d" />;
}
