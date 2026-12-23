import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const _dummy = new THREE.Object3D();
const _targetCam = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(2, 6, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 14, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(baseHex, streakHex) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = streakHex;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 160; i += 1) {
    const y = (i / 160) * size;
    ctx.lineWidth = 0.6 + ((i * 7) % 3) * 0.35;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameplateTexture(maxAniso) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0f1726';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#3dd6c6';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.strokeStyle = 'rgba(217, 138, 78, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 460, 204);

  ctx.fillStyle = '#3dd6c6';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('DK · EEE TEST RIG', 46, 78);

  ctx.fillStyle = '#e8f0fb';
  ctx.font = '600 22px sans-serif';
  ctx.fillText('3-PHASE INDUCTION MOTOR', 46, 120);

  ctx.fillStyle = '#9db1c9';
  ctx.font = '500 20px monospace';
  ctx.fillText('415 V  |  50 Hz  |  1500 RPM', 46, 162);
  ctx.fillText('INS. CLASS F  |  IP55', 46, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRoundedBoxShape(w, h, r) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function initMotorScene() {
  const mount = document.getElementById('motor-stage');
  if (!mount) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSoftwareGl = detectSoftwareGl();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    mount.classList.add('webgl-fallback');
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x0a111d, 1);

  const width = Math.max(mount.clientWidth, 300);
  const height = Math.max(mount.clientHeight, 300);
  renderer.setSize(width, height, false);
  renderer.domElement.className = 'motor-canvas';
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D three-phase induction motor assembly');
  mount.innerHTML = '';
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a111d);
  scene.fog = new THREE.FogExp2(0x0a111d, 0.048);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);
  const DEFAULT_CAM = new THREE.Vector3(5.6, 3.25, 6.2);
  const DEFAULT_TARGET = new THREE.Vector3(0, 0.3, 0);
  camera.position.copy(DEFAULT_CAM);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_TARGET);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 4.0;
  controls.maxDistance = 12.5;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.autoRotate = !prefersReducedMotion && !isSoftwareGl;
  controls.autoRotateSpeed = 0.65;
  controls.update();

  // Studio 3-point lighting with warm/cool temperature separation
  const hemi = new THREE.HemisphereLight(0x88b4e6, 0x111722, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.3);
  keyLight.position.set(6, 9, 5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.camera.left = -5;
  keyLight.shadow.camera.right = 5;
  keyLight.shadow.camera.top = 5;
  keyLight.shadow.camera.bottom = -5;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x3dd6c6, 1.35);
  rimLight.position.set(-6, 4, -5);
  scene.add(rimLight);

  const copperFill = new THREE.PointLight(0xe59656, 4.2, 12, 2);
  copperFill.position.set(2.5, 0.8, 3.8);
  scene.add(copperFill);

  // Subtle floor grid & contact grounding
  const floorY = -1.62;
  const grid = new THREE.GridHelper(16, 16, 0x223650, 0x132033);
  grid.position.y = floorY;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  grid.material.polygonOffset = true;
  grid.material.polygonOffsetFactor = 1;
  grid.material.polygonOffsetUnits = 1;
  scene.add(grid);

  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 5.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.78 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = floorY + 0.02;
  scene.add(shadowPlane);

  // Shared PBR Materials with deliberate roughness/metalness contrast
  const steelTex = createBrushedMetalTexture('#7f8fa4', '#d8e3f0');
  const copperTex = createBrushedMetalTexture('#c9763c', '#ffbc82');
  steelTex.anisotropy = maxAniso;
  copperTex.anisotropy = maxAniso;

  const castIronMat = new THREE.MeshStandardMaterial({
    color: 0x1b2638,
    metalness: 0.45,
    roughness: 0.62,
  });

  const statorShellMat = new THREE.MeshStandardMaterial({
    color: 0x223248,
    metalness: 0.68,
    roughness: 0.36,
  });

  const machinedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2d0e0,
    map: steelTex,
    metalness: 0.94,
    roughness: 0.2,
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
  });

  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xd98448,
    map: copperTex,
    metalness: 0.95,
    roughness: 0.22,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
  });

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    metalness: 0.05,
    roughness: 0.26,
  });

  const tealAccentMat = new THREE.MeshStandardMaterial({
    color: 0x3dd6c6,
    emissive: 0x1c9b8f,
    emissiveIntensity: 0.55,
    metalness: 0.5,
    roughness: 0.25,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdab260,
    metalness: 0.9,
    roughness: 0.28,
  });

  const blueFluxMat = new THREE.MeshStandardMaterial({
    color: 0x6f9eff,
    emissive: 0x3264d6,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.68,
    roughness: 0.2,
    metalness: 0.4,
  });

  const copperFluxMat = new THREE.MeshStandardMaterial({
    color: 0xe59656,
    emissive: 0xb85f22,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.62,
    roughness: 0.22,
    metalness: 0.4,
  });

  const root = new THREE.Group();
  root.position.y = 0.08;
  scene.add(root);

  // 1. Base Plate & Mounting Feet (stationary anchor resting flush above floorY)
  const baseGroup = new THREE.Group();
  root.add(baseGroup);

  const plateShape = createRoundedBoxShape(4.4, 2.75, 0.22);
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  plateGeo.rotateX(-Math.PI / 2);
  const basePlate = new THREE.Mesh(plateGeo, castIronMat);
  basePlate.position.y = -1.66;
  basePlate.receiveShadow = true;
  basePlate.castShadow = !isSoftwareGl;
  baseGroup.add(basePlate);

  // Twin riser saddles supporting the stator barrel
  const saddleGeo = new THREE.BoxGeometry(0.45, 0.68, 2.15);
  [-1.08, 1.08].forEach((xPos) => {
    const saddle = new THREE.Mesh(saddleGeo, castIronMat);
    saddle.position.set(xPos, -1.12, 0);
    saddle.castShadow = !isSoftwareGl;
    saddle.receiveShadow = true;
    baseGroup.add(saddle);
  });

  // Base anchor bolts (InstancedMesh)
  const boltGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.14, 6);
  const baseBolts = new THREE.InstancedMesh(boltGeo, machinedSteelMat, 8);
  const boltCoords = [
    [-1.85, -1.39, -1.05], [-1.85, -1.39, 1.05],
    [1.85, -1.39, -1.05], [1.85, -1.39, 1.05],
    [-0.65, -1.39, -1.05], [-0.65, -1.39, 1.05],
    [0.65, -1.39, -1.05], [0.65, -1.39, 1.05],
  ];
  boltCoords.forEach(([x, y, z], i) => {
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, 0.2 * i, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    baseBolts.setMatrixAt(i, _dummy.matrix);
  });
  baseBolts.computeBoundingSphere();
  baseGroup.add(baseBolts);

  // 2. Outer Stator Frame & Radial Cooling Fins
  const statorGroup = new THREE.Group();
  root.add(statorGroup);

  const statorShell = new THREE.Mesh(
    new THREE.CylinderGeometry(1.36, 1.36, 2.6, 48, 1, true),
    statorShellMat
  );
  statorShell.rotation.z = Math.PI / 2;
  statorShell.castShadow = !isSoftwareGl;
  statorShell.receiveShadow = true;
  statorGroup.add(statorShell);

  // Inner stator wall thickness rim rings
  [-1.29, 1.29].forEach((x) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 16, 48), machinedSteelMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = x;
    statorGroup.add(rim);
  });

  // 24 Cooling Fins via InstancedMesh
  const finCount = 24;
  const finGeo = new THREE.BoxGeometry(2.38, 0.24, 0.045);
  const coolingFins = new THREE.InstancedMesh(finGeo, statorShellMat, finCount);
  for (let i = 0; i < finCount; i += 1) {
    const angle = (i / finCount) * Math.PI * 2;
    // Skip very top where junction box mounts and bottom resting zone
    const sinA = Math.sin(angle);
    if (Math.abs(Math.cos(angle)) < 0.28 && sinA > 0.7) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
    } else {
      const radius = 1.43;
      _dummy.position.set(0, Math.sin(angle) * radius, Math.cos(angle) * radius);
      _dummy.rotation.set(-angle + Math.PI / 2, 0, 0);
      _dummy.scale.set(1, 1, 1);
    }
    _dummy.updateMatrix();
    coolingFins.setMatrixAt(i, _dummy.matrix);
  }
  coolingFins.computeBoundingSphere();
  coolingFins.castShadow = !isSoftwareGl;
  statorGroup.add(coolingFins);

  // Side Rating Nameplate with procedural high-anisotropy CanvasTexture
  const nameplateTex = createNameplateTexture(maxAniso);
  const nameplate = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.54, 0.05),
    [
      brassMat, brassMat, brassMat, brassMat,
      new THREE.MeshStandardMaterial({ map: nameplateTex, metalness: 0.35, roughness: 0.32 }),
      brassMat,
    ]
  );
  nameplate.position.set(0, 0.05, 1.54);
  statorGroup.add(nameplate);

  // 3. Copper Stator Windings (Core & End Turns)
  const windingsGroup = new THREE.Group();
  root.add(windingsGroup);

  const coreStack = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.16, 1.82, 36, 1, true),
    castIronMat
  );
  coreStack.rotation.z = Math.PI / 2;
  windingsGroup.add(coreStack);

  // End-turn copper torus bundles
  [-1.02, 1.02].forEach((x) => {
    const bundle = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.145, 20, 48), copperMat);
    bundle.rotation.y = Math.PI / 2;
    bundle.position.x = x;
    windingsGroup.add(bundle);
  });

  // 18 radial copper stator coil loops via InstancedMesh
  const coilCount = 18;
  const coilGeo = new THREE.BoxGeometry(2.14, 0.16, 0.11);
  const copperCoils = new THREE.InstancedMesh(coilGeo, copperMat, coilCount);
  for (let i = 0; i < coilCount; i += 1) {
    const a = (i / coilCount) * Math.PI * 2;
    const r = 0.98;
    _dummy.position.set(0, Math.sin(a) * r, Math.cos(a) * r);
    _dummy.rotation.set(-a + Math.PI / 2, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    copperCoils.setMatrixAt(i, _dummy.matrix);
  }
  copperCoils.computeBoundingSphere();
  windingsGroup.add(copperCoils);

  // 4. Squirrel-Cage Rotor & Rotating Drive Shaft
  const rotorGroup = new THREE.Group();
  root.add(rotorGroup);

  const rotorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.65, 32), castIronMat);
  rotorCore.rotation.z = Math.PI / 2;
  rotorGroup.add(rotorCore);

  // End shorting rings
  [-0.86, 0.86].forEach((x) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.12, 32), machinedSteelMat);
    ring.rotation.z = Math.PI / 2;
    ring.position.x = x;
    rotorGroup.add(ring);
  });

  // 16 skewed copper rotor conductor bars
  const barCount = 16;
  const barGeo = new THREE.BoxGeometry(1.78, 0.055, 0.065);
  const rotorBars = new THREE.InstancedMesh(barGeo, copperMat, barCount);
  for (let i = 0; i < barCount; i += 1) {
    const a = (i / barCount) * Math.PI * 2;
    const r = 0.73;
    _dummy.position.set(0, Math.sin(a) * r, Math.cos(a) * r);
    _dummy.rotation.set(-a + Math.PI / 2, 0.14, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    rotorBars.setMatrixAt(i, _dummy.matrix);
  }
  rotorBars.computeBoundingSphere();
  rotorGroup.add(rotorBars);

  // Machined steel drive shaft with collar & front coupling flange
  const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 5.15, 28), machinedSteelMat);
  mainShaft.rotation.z = Math.PI / 2;
  mainShaft.position.x = 0.35;
  mainShaft.castShadow = !isSoftwareGl;
  rotorGroup.add(mainShaft);

  // Shaft keyway ridge
  const keyway = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.08), brassMat);
  keyway.position.set(2.45, 0.2, 0);
  rotorGroup.add(keyway);

  // Rear cooling fan wheel
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 24), tealAccentMat);
  fanHub.rotation.z = Math.PI / 2;
  fanHub.position.x = -1.78;
  rotorGroup.add(fanHub);

  const bladeGeo = new THREE.BoxGeometry(0.18, 0.62, 0.04);
  const fanBlades = new THREE.InstancedMesh(bladeGeo, machinedSteelMat, 8);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r = 0.56;
    _dummy.position.set(-1.78, Math.sin(a) * r, Math.cos(a) * r);
    _dummy.rotation.set(-a + Math.PI / 2, 0.38, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    fanBlades.setMatrixAt(i, _dummy.matrix);
  }
  fanBlades.computeBoundingSphere();
  rotorGroup.add(fanBlades);

  // 5. Front & Rear Endbells (with perimeter bolts)
  const frontBell = new THREE.Group();
  frontBell.position.x = 1.38;
  root.add(frontBell);

  const bellProfile = [
    new THREE.Vector2(0.24, 0.38),
    new THREE.Vector2(0.55, 0.38),
    new THREE.Vector2(1.16, 0.14),
    new THREE.Vector2(1.36, 0.12),
    new THREE.Vector2(1.36, -0.05),
    new THREE.Vector2(1.18, -0.05),
  ];
  const frontLathe = new THREE.Mesh(new THREE.LatheGeometry(bellProfile, 40), castIronMat);
  frontLathe.rotation.z = -Math.PI / 2;
  frontLathe.castShadow = !isSoftwareGl;
  frontBell.add(frontLathe);

  const frontRingGlow = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 12, 36), tealAccentMat);
  frontRingGlow.rotation.y = Math.PI / 2;
  frontRingGlow.position.x = 0.39;
  frontBell.add(frontRingGlow);

  const rearBell = new THREE.Group();
  rearBell.position.x = -1.38;
  root.add(rearBell);

  const rearLathe = new THREE.Mesh(new THREE.LatheGeometry(bellProfile, 40), castIronMat);
  rearLathe.rotation.z = Math.PI / 2;
  rearLathe.castShadow = !isSoftwareGl;
  rearBell.add(rearLathe);

  // Perimeter flange bolts on each endbell
  const flangeBoltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 6);
  flangeBoltGeo.rotateZ(Math.PI / 2);
  [frontBell, rearBell].forEach((bell, idx) => {
    const bolts = new THREE.InstancedMesh(flangeBoltGeo, machinedSteelMat, 8);
    const xOffset = idx === 0 ? 0.14 : -0.14;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      _dummy.position.set(xOffset, Math.sin(a) * 1.24, Math.cos(a) * 1.24);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      bolts.setMatrixAt(i, _dummy.matrix);
    }
    bolts.computeBoundingSphere();
    bell.add(bolts);
  });

  // 6. Terminal Junction Box & 3-Phase Ceramic Bushings (U, V, W)
  const junctionGroup = new THREE.Group();
  junctionGroup.position.set(0, 1.48, 0);
  root.add(junctionGroup);

  const boxShape = createRoundedBoxShape(1.42, 1.06, 0.12);
  const boxGeo = new THREE.ExtrudeGeometry(boxShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  boxGeo.rotateX(-Math.PI / 2);
  const jBox = new THREE.Mesh(boxGeo, statorShellMat);
  jBox.position.y = -0.12;
  jBox.castShadow = !isSoftwareGl;
  junctionGroup.add(jBox);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.96), castIronMat);
  lid.position.y = 0.36;
  junctionGroup.add(lid);

  // 3-Phase ceramic ribbed insulators + brass terminals (U, V, W)
  const insulatorProfile = [
    new THREE.Vector2(0.04, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.11, 0.06),
    new THREE.Vector2(0.075, 0.09),
    new THREE.Vector2(0.11, 0.14),
    new THREE.Vector2(0.075, 0.17),
    new THREE.Vector2(0.11, 0.22),
    new THREE.Vector2(0.065, 0.28),
  ];
  const insulatorGeo = new THREE.LatheGeometry(insulatorProfile, 20);
  const terminalColorMats = [tealAccentMat, blueFluxMat, copperFluxMat];

  [-0.36, 0, 0.36].forEach((x, idx) => {
    const ins = new THREE.Mesh(insulatorGeo, ceramicMat);
    ins.position.set(x, 0.4, 0);
    junctionGroup.add(ins);

    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 12), brassMat);
    stud.position.set(x, 0.72, 0);
    junctionGroup.add(stud);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 10, 20), terminalColorMats[idx]);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(x, 0.68, 0);
    junctionGroup.add(collar);
  });

  // 7. 3-Phase Electromagnetic Flux Rings
  const fluxGroup = new THREE.Group();
  root.add(fluxGroup);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.022, 12, 80), tealAccentMat);
  ringA.rotation.set(Math.PI * 0.46, 0.28, 0);
  fluxGroup.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.018, 12, 80), blueFluxMat);
  ringB.rotation.set(-Math.PI * 0.35, -0.45, 0.2);
  fluxGroup.add(ringB);

  const ringC = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.016, 12, 80), copperFluxMat);
  ringC.rotation.set(Math.PI * 0.24, 0.72, -0.35);
  fluxGroup.add(ringC);

  // State controlled by the bottom dock buttons
  let isExploded = false;
  let isEnergized = true;
  let explodeFactor = 0;
  let energyLevel = 1;
  let cameraResetActive = false;

  const btnExplode = document.getElementById('btn-explode');
  const btnFlux = document.getElementById('btn-flux');
  const btnReset = document.getElementById('btn-reset-3d');
  const btnToggleDock = document.getElementById('btn-toggle-dock');
  const dockBar = document.getElementById('motor-dock-bar');
  const readoutState = document.getElementById('motor-readout');

  function syncReadout() {
    if (!readoutState) return;
    const mode = isExploded ? 'Exploded view' : 'Assembled';
    const power = isEnergized ? '3-phase active' : 'Idle';
    readoutState.textContent = `${mode} · ${power}`;
  }

  if (btnExplode) {
    btnExplode.addEventListener('click', () => {
      isExploded = !isExploded;
      btnExplode.setAttribute('aria-pressed', String(isExploded));
      btnExplode.classList.toggle('is-active', isExploded);
      btnExplode.textContent = isExploded ? 'Assemble' : 'Explode View';
      syncReadout();
    });
  }

  if (btnFlux) {
    btnFlux.addEventListener('click', () => {
      isEnergized = !isEnergized;
      btnFlux.setAttribute('aria-pressed', String(isEnergized));
      btnFlux.classList.toggle('is-active', isEnergized);
      btnFlux.textContent = isEnergized ? 'Pause Flux' : 'Energize Flux';
      syncReadout();
    });
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => {
      cameraResetActive = true;
      controls.autoRotate = !prefersReducedMotion && !isSoftwareGl;
    });
  }

  if (btnToggleDock && dockBar) {
    btnToggleDock.addEventListener('click', () => {
      const hidden = dockBar.classList.toggle('is-collapsed');
      btnToggleDock.setAttribute('aria-expanded', String(!hidden));
      btnToggleDock.textContent = hidden ? 'Show Controls' : 'Hide Controls';
    });
  }

  controls.addEventListener('start', () => {
    cameraResetActive = false;
    controls.autoRotate = false;
  });

  // Pre-warm shaders once on hardware GPU
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Handle responsive resizing cleanly via debounced window resize listener
  let lastW = width;
  let lastH = height;
  let resizeTimer = 0;

  function applyResize() {
    if (disposed) return;
    const w = Math.max(Math.round(mount.clientWidth), 200);
    const h = Math.max(Math.round(mount.clientHeight), 240);
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function onWindowResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(applyResize, 80);
  }

  window.addEventListener('resize', onWindowResize, { passive: true });

  // Animation loop with software WebGL pacing and zero per-frame allocations
  let frameId = 0;
  let lastTime = performance.now();
  let disposed = false;

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || !gl.fenceSync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Smooth exploded-view transition
    explodeFactor = THREE.MathUtils.damp(explodeFactor, isExploded ? 1 : 0, 5.2, dt);
    statorGroup.position.y = explodeFactor * 0.62;
    junctionGroup.position.y = 1.48 + explodeFactor * 1.15;
    frontBell.position.x = 1.38 + explodeFactor * 1.45;
    rearBell.position.x = -1.38 - explodeFactor * 1.25;
    windingsGroup.position.z = -explodeFactor * 0.95;
    rotorGroup.position.z = explodeFactor * 0.85;

    // Smooth flux energization & shaft rotation
    const targetEnergy = isEnergized ? 1 : 0;
    energyLevel = THREE.MathUtils.damp(energyLevel, targetEnergy, 4.0, dt);

    const spinRate = prefersReducedMotion ? 0 : 0.25 + energyLevel * 2.2;
    rotorGroup.rotation.x += dt * spinRate;

    const ringSpeed = prefersReducedMotion ? 0 : 0.1 + energyLevel * 0.62;
    ringA.rotation.z += dt * ringSpeed * 0.85;
    ringB.rotation.z -= dt * ringSpeed * 0.65;
    ringC.rotation.y += dt * ringSpeed * 0.5;

    tealAccentMat.emissiveIntensity = 0.22 + energyLevel * 0.68;
    blueFluxMat.opacity = 0.22 + energyLevel * 0.52;
    copperFluxMat.opacity = 0.18 + energyLevel * 0.48;
    copperFill.intensity = 2.4 + energyLevel * 2.6;

    // Gentle hover breathing when idle
    if (!prefersReducedMotion) {
      root.position.y = 0.08 + Math.sin(now * 0.0011) * 0.055;
    }

    // Smooth camera reset
    if (cameraResetActive) {
      _targetCam.copy(DEFAULT_CAM);
      _targetLook.copy(DEFAULT_TARGET);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCam.x, 5.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCam.y, 5.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCam.z, 5.5, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 5.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 5.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 5.5, dt);
      if (camera.position.distanceTo(_targetCam) < 0.03) {
        cameraResetActive = false;
      }
    }

    controls.update();
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  tick();

  window.addEventListener('beforeunload', () => {
    disposed = true;
    window.cancelAnimationFrame(frameId);
    window.clearTimeout(resizeTimer);
    window.clearTimeout(frameId);
    window.removeEventListener('resize', onWindowResize);
    controls.dispose();
    envTexture.dispose();
    shadowTex.dispose();
    steelTex.dispose();
    copperTex.dispose();
    nameplateTex.dispose();
    renderer.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMotorScene, { once: true });
} else {
  initMotorScene();
}
