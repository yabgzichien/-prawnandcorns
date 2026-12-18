import * as THREE from "three";
import { GLTFLoader } from "three-stdlib";

/** Mounts a lightweight WebXR immersive-ar session inside Android Chrome, avoiding external Scene Viewer crashes. */
export async function mountWebXrCampusAr(session: XRSession, overlay: HTMLDivElement, assetUrl: string) {
  const statusEl = overlay.querySelector<HTMLElement>("[data-ar-status]");
  const resetBtn = overlay.querySelector<HTMLButtonElement>("[data-ar-reset]");
  const exitBtn = overlay.querySelector<HTMLButtonElement>("[data-ar-exit]");

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  renderer.domElement.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998;";
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 40);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c7d9, 1.35));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(1.5, 3, 2);
  scene.add(sun);

  const campusRoot = new THREE.Group();
  campusRoot.position.set(0, -0.35, -1.35);
  scene.add(campusRoot);

  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.085, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);

  let hitTestSource: XRHitTestSource | null = null;
  let hitTestRequested = false;
  let modelLoaded = false;
  let ended = false;

  const setStatus = (text: string) => {
    if (statusEl) statusEl.textContent = text;
  };

  const resetPlacement = () => {
    campusRoot.position.set(0, -0.35, -1.35);
    campusRoot.rotation.set(0, 0, 0);
    setStatus("Campus centered ahead. Tap a surface to move it.");
  };

  const onReset = (event: Event) => {
    event.stopPropagation();
    resetPlacement();
  };
  const onExit = (event: Event) => {
    event.stopPropagation();
    void session.end();
  };
  const blockSelect = (event: Event) => event.preventDefault();

  resetBtn?.addEventListener("click", onReset);
  exitBtn?.addEventListener("click", onExit);
  overlay.addEventListener("beforexrselect", blockSelect);

  const onSelect = () => {
    if (!reticle.visible) return;
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    reticle.matrix.decompose(pos, quat, scale);
    campusRoot.position.copy(pos);
    setStatus("Placed on surface. Walk around to inspect or tap again to move.");
  };
  session.addEventListener("select", onSelect);

  const cleanup = () => {
    if (ended) return;
    ended = true;
    renderer.setAnimationLoop(null);
    hitTestSource?.cancel();
    hitTestSource = null;
    session.removeEventListener("select", onSelect);
    resetBtn?.removeEventListener("click", onReset);
    exitBtn?.removeEventListener("click", onExit);
    overlay.removeEventListener("beforexrselect", blockSelect);
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) mat?.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
    overlay.remove();
  };
  session.addEventListener("end", cleanup, { once: true });

  await renderer.xr.setSession(session);

  setStatus("Loading campus model...");
  new GLTFLoader().load(
    assetUrl,
    (gltf) => {
      if (ended) return;
      campusRoot.add(gltf.scene);
      modelLoaded = true;
      setStatus("Campus placed ahead. Tap a detected surface to reposition.");
    },
    undefined,
    () => {
      if (!ended) setStatus("Could not load campus model. Tap Exit AR to return.");
    },
  );

  renderer.setAnimationLoop((_time, frame) => {
    if (ended) return;
    if (frame && !hitTestRequested) {
      hitTestRequested = true;
      session.requestReferenceSpace("viewer").then((viewerSpace) => {
        session.requestHitTestSource?.({ space: viewerSpace })?.then((source) => {
          if (ended) source.cancel();
          else hitTestSource = source;
        }).catch(() => {});
      }).catch(() => {});
    }
    if (frame && hitTestSource) {
      const refSpace = renderer.xr.getReferenceSpace();
      if (refSpace) {
        const results = frame.getHitTestResults(hitTestSource);
        if (results.length > 0) {
          const pose = results[0].getPose(refSpace);
          if (pose) {
            reticle.visible = true;
            reticle.matrix.fromArray(pose.transform.matrix);
          }
        } else {
          reticle.visible = false;
        }
      }
    }
    if (!modelLoaded) reticle.visible = false;
    renderer.render(scene, camera);
  });
}
