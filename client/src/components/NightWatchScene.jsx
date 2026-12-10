import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * Subtle, hardware-friendly Three.js WebGL sentinel horizon visualizing Byte City
 * transaction flow, open analyst holds, and frozen account alert states.
 */
export function NightWatchScene({ online, activeNights, openHolds, frozenCount }) {
  const containerRef = useRef(null);
  const stateRef = useRef({ online, activeNights, openHolds, frozenCount });
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    stateRef.current = { online, activeNights, openHolds, frozenCount };
  }, [online, activeNights, openHolds, frozenCount]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    const width = el.clientWidth || 640;
    const height = el.clientHeight || 110;

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 2.4, 7.2);
    camera.lookAt(0, 0.3, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    // Byte City synthwave telemetry grid
    const gridHelper = new THREE.GridHelper(32, 32, 0xec4899, 0x3b2466);
    gridHelper.position.y = -0.7;
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.45;
    scene.add(gridHelper);

    // Subtle skyline wireframe blocks in the distance
    const cityGroup = new THREE.Group();
    const barGeo = new THREE.BoxGeometry(0.42, 1, 0.42);
    const barMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      wireframe: true,
      transparent: true,
      opacity: 0.32
    });

    for (let i = -12; i <= 12; i++) {
      if (Math.abs(i) < 2) continue;
      const h = 0.7 + ((Math.abs(i * 7) % 5) * 0.45);
      const mesh = new THREE.Mesh(barGeo, barMat);
      mesh.scale.y = h;
      mesh.position.set(i * 0.85, -0.7 + h * 0.5, -5.8 - (Math.abs(i) % 3) * 1.1);
      cityGroup.add(mesh);
    }
    scene.add(cityGroup);

    // Central Sentinel Shield Core (wireframe icosahedron + orbit ring)
    const coreGeo = new THREE.IcosahedronGeometry(0.88, 1);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.8
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0.55, 0);
    scene.add(coreMesh);

    const ringGeo = new THREE.TorusGeometry(1.45, 0.02, 8, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.6
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.38;
    ringMesh.position.set(0, 0.55, 0);
    scene.add(ringMesh);

    // Floating telemetry particle stream
    const particleCount = 60;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 16;
      pPositions[i * 3 + 1] = Math.random() * 2.8 - 0.5;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xf9a8d4,
      size: 0.08,
      transparent: true,
      opacity: 0.75
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (evt) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((evt.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((evt.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    el.addEventListener('pointermove', handlePointerMove);

    const handleResize = () => {
      if (!el) return;
      const w = el.clientWidth || 640;
      const h = el.clientHeight || 110;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    if (resizeObserver) resizeObserver.observe(el);

    let rafId = null;
    const startTime = performance.now();

    const animate = () => {
      const elapsed = (performance.now() - startTime) * 0.001;
      const st = stateRef.current;

      // Color telemetry adapts subtly to bank risk state
      if (!st.online) {
        coreMat.color.setHex(0xef4444);
        ringMat.color.setHex(0xef4444);
      } else if (st.frozenCount > 0) {
        coreMat.color.setHex(0xec4899);
        ringMat.color.setHex(0xef4444);
      } else if (st.openHolds > 0) {
        coreMat.color.setHex(0xf59e0b);
        ringMat.color.setHex(0xec4899);
      } else {
        coreMat.color.setHex(0x10b981);
        ringMat.color.setHex(0x38bdf8);
      }

      if (!prefersReduced) {
        coreMesh.rotation.y = elapsed * 0.45;
        coreMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.18;
        ringMesh.rotation.z = elapsed * 0.35;
        gridHelper.position.z = (elapsed * 0.8) % 1;
        particles.rotation.y = elapsed * 0.04;
      }

      camera.position.x += (pointerX * 0.65 - camera.position.x) * 0.06;
      camera.position.y += (2.4 - pointerY * 0.25 - camera.position.y) * 0.06;
      camera.lookAt(0, 0.35, 0);

      renderer.render(scene, camera);
      if (!prefersReduced) {
        rafId = requestAnimationFrame(animate);
      }
    };

    animate();

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      el.removeEventListener('pointermove', handlePointerMove);
      if (resizeObserver) resizeObserver.disconnect();
      barGeo.dispose();
      barMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      gridHelper.dispose();
      renderer.dispose();
    };
  }, []);

  if (!webglReady) {
    return null;
  }

  return <div ref={containerRef} className="nw-scene-canvas" aria-hidden="true" />;
}
