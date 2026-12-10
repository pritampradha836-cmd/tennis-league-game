import * as THREE from "three";
import { LEAGUES, renderLedBannerCanvas, renderCourtLogoCanvas } from "./league_ads_data.js";

// Pre-allocated scratch vectors/colors to ensure zero GC inside the per-frame loop
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _colA = new THREE.Color();
const _colB = new THREE.Color();

/**
 * Generates the 16 vertices (4D hypercube) and 32 edges of a real 4D Tesseract.
 */
function buildTesseractTopology() {
  const verts4D = [];
  for (let i = 0; i < 16; i++) {
    verts4D.push([
      i & 1 ? 1 : -1,
      i & 2 ? 1 : -1,
      i & 4 ? 1 : -1,
      i & 8 ? 1 : -1,
    ]);
  }
  const edges = [];
  for (let a = 0; a < 16; a++) {
    for (let b = a + 1; b < 16; b++) {
      const diff = a ^ b;
      if (diff && (diff & (diff - 1)) === 0) {
        edges.push([a, b]);
      }
    }
  }
  return { verts4D, edges };
}

/**
 * FourDArenaManager:
 * Adds true 4D spatial-temporal features, seasonal league atmosphere,
 * 3D court-side LED perimeter ad boards, and court-surface league logos
 * directly into NeonTennisEngine's Three.js scene.
 */
export class FourDArenaManager {
  constructor(engine) {
    this.engine = engine;
    this.scene = engine.scene;
    this.renderer = engine.renderer;

    this.leagueId = "summer";
    this.fourDEnabled = true;

    // 4D Chrono-Focus (Time Dilation) state
    this.chronoCharge = 0.65; // Start ready to demonstrate right away
    this.chronoActive = false;
    this.chronoRemaining = 0;
    this.chronoMaxDuration = 3.6;
    this.timeScale = 1.0;

    // 4D Pointer Parallax state (stereographic head-tracking feel)
    this.pointerNormX = 0;
    this.pointerNormY = 0;
    this.parallaxSmoothX = 0;
    this.parallaxSmoothY = 0;

    // Reactive LED flash banner state
    this.ledScroll = 0;
    this.ledFlash = null;
    this.ledRedrawAccum = 0;

    // Live telemetry stats for side dashboards
    this.stats = {
      rallyCurrent: 0,
      rallyBest: 0,
      peakSpeedKmh: 0,
      lastSpeedKmh: 0,
      aces: 0,
      powerShots: 0,
      chronoUses: 0,
    };

    // 4D Tesseract state
    this.tesseractTopo = buildTesseractTopology();
    this.projectedVerts = Array.from({ length: 16 }, () => new THREE.Vector3());
    this.tesseractAngle = 0;
    this.tesseractPulse = 0;

    // Setup 3D assemblies
    this._setupTesseractSculpture();
    this._setupFutureTrajectoryArc();
    this._setupTemporalBallEchoes();
    this._setupCourtLedBoards();
    this._setupCourtSurfaceLogos();
    this._setupSeasonalWeatherParticles();
    this._bindPointerParallax();

    // Apply initial Summer league look
    this.setLeague("summer");
  }

  _bindPointerParallax() {
    window.addEventListener(
      "pointermove",
      (evt) => {
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        this.pointerNormX = (evt.clientX / w - 0.5) * 2;
        this.pointerNormY = (evt.clientY / h - 0.5) * 2;
      },
      { passive: true },
    );
  }

  // ---------------------------------------------------------------------------
  // 1. REAL 4D TESSERACT (HYPERCUBE) PROJECTION OVER CENTER COURT
  // ---------------------------------------------------------------------------
  _setupTesseractSculpture() {
    this.tesseractGroup = new THREE.Group();
    this.tesseractGroup.position.set(0, 6.2, -16.8);

    // 32 edges * 2 vertices * 3 floats
    const edgePositions = new Float32Array(this.tesseractTopo.edges.length * 2 * 3);
    const edgeColors = new Float32Array(this.tesseractTopo.edges.length * 2 * 3);
    this.tesseractLineGeo = new THREE.BufferGeometry();
    this.tesseractLineGeo.setAttribute("position", new THREE.BufferAttribute(edgePositions, 3));
    this.tesseractLineGeo.setAttribute("color", new THREE.BufferAttribute(edgeColors, 3));

    this.tesseractLineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tesseractLines = new THREE.LineSegments(this.tesseractLineGeo, this.tesseractLineMat);
    this.tesseractLines.frustumCulled = false;
    this.tesseractGroup.add(this.tesseractLines);

    // 16 glowing 4D vertices via InstancedMesh
    const nodeGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.tesseractNodeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tesseractNodes = new THREE.InstancedMesh(nodeGeo, this.tesseractNodeMat, 16);
    this.tesseractNodes.frustumCulled = false;
    this.tesseractGroup.add(this.tesseractNodes);

    // Orbital telemetry halo ring around the tesseract
    const haloGeo = new THREE.TorusGeometry(2.55, 0.032, 12, 64);
    this.tesseractHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tesseractHalo = new THREE.Mesh(haloGeo, this.tesseractHaloMat);
    this.tesseractHalo.rotation.x = Math.PI * 0.42;
    this.tesseractGroup.add(this.tesseractHalo);

    this.scene.add(this.tesseractGroup);
    this._dummyMatrix = new THREE.Matrix4();
  }

  _updateTesseract(dt, elapsed) {
    if (!this.tesseractGroup) return;
    this.tesseractGroup.visible = this.fourDEnabled;
    if (!this.fourDEnabled) return;

    this.tesseractPulse = Math.max(0, this.tesseractPulse - dt * 2.4);
    const rotSpeed = this.chronoActive ? 2.15 : 0.72 + this.tesseractPulse * 1.4;
    this.tesseractAngle += dt * rotSpeed;

    const aXW = this.tesseractAngle * 0.85;
    const aYW = this.tesseractAngle * 0.57;
    const aZW = this.tesseractAngle * 0.43;
    const aXY = this.tesseractAngle * 0.25;

    const cXW = Math.cos(aXW), sXW = Math.sin(aXW);
    const cYW = Math.cos(aYW), sYW = Math.sin(aYW);
    const cZW = Math.cos(aZW), sZW = Math.sin(aZW);
    const cXY = Math.cos(aXY), sXY = Math.sin(aXY);

    const scale = 1.65 + this.tesseractPulse * 0.28 + (this.chronoActive ? 0.25 : 0);
    const dist4D = 2.85;

    for (let i = 0; i < 16; i++) {
      let [x, y, z, w] = this.tesseractTopo.verts4D[i];

      // Rotate in XW plane
      let nx = x * cXW - w * sXW;
      let nw = x * sXW + w * cXW;
      x = nx;
      w = nw;

      // Rotate in YW plane
      let ny = y * cYW - w * sYW;
      nw = y * sYW + w * cYW;
      y = ny;
      w = nw;

      // Rotate in ZW plane
      let nz = z * cZW - w * sZW;
      nw = z * sZW + w * cZW;
      z = nz;
      w = nw;

      // Rotate in XY plane
      nx = x * cXY - y * sXY;
      ny = x * sXY + y * cXY;
      x = nx;
      y = ny;

      // 4D -> 3D perspective projection
      const invW = 1 / Math.max(0.65, dist4D - w);
      this.projectedVerts[i].set(x * invW * scale * 2.0, y * invW * scale * 2.0, z * invW * scale * 2.0);

      const nodeScale = THREE.MathUtils.clamp(invW * 2.6, 0.55, 1.5);
      this._dummyMatrix.makeScale(nodeScale, nodeScale, nodeScale);
      this._dummyMatrix.setPosition(this.projectedVerts[i]);
      this.tesseractNodes.setMatrixAt(i, this._dummyMatrix);
    }
    this.tesseractNodes.instanceMatrix.needsUpdate = true;

    const league = LEAGUES[this.leagueId] || LEAGUES.summer;
    _colA.set(this.chronoActive ? "#22d3ee" : league.accentHex);
    _colB.set(this.chronoActive ? "#facc15" : league.secondaryHex);

    const posAttr = this.tesseractLineGeo.attributes.position;
    const colAttr = this.tesseractLineGeo.attributes.color;
    for (let e = 0; e < this.tesseractTopo.edges.length; e++) {
      const [i0, i1] = this.tesseractTopo.edges[e];
      const p0 = this.projectedVerts[i0];
      const p1 = this.projectedVerts[i1];
      const base = e * 6;
      posAttr.array[base + 0] = p0.x;
      posAttr.array[base + 1] = p0.y;
      posAttr.array[base + 2] = p0.z;
      posAttr.array[base + 3] = p1.x;
      posAttr.array[base + 4] = p1.y;
      posAttr.array[base + 5] = p1.z;

      const t0 = i0 >= 8 ? 1 : 0;
      const t1 = i1 >= 8 ? 1 : 0;
      const c0 = t0 ? _colB : _colA;
      const c1 = t1 ? _colB : _colA;
      colAttr.array[base + 0] = c0.r;
      colAttr.array[base + 1] = c0.g;
      colAttr.array[base + 2] = c0.b;
      colAttr.array[base + 3] = c1.r;
      colAttr.array[base + 4] = c1.g;
      colAttr.array[base + 5] = c1.b;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    this.tesseractGroup.position.y = 6.25 + Math.sin(elapsed * 1.4) * 0.24;
    this.tesseractHalo.rotation.z = elapsed * (this.chronoActive ? 1.8 : 0.55);
    this.tesseractHaloMat.color.copy(_colA);
    this.tesseractNodeMat.color.copy(_colB);
  }

  // ---------------------------------------------------------------------------
  // 2. 4D PREDICTED FUTURE BALL TRAJECTORY ARC & LANDING RETICLE
  // ---------------------------------------------------------------------------
  _setupFutureTrajectoryArc() {
    this.futureSamples = 26;
    const positions = new Float32Array(this.futureSamples * 3);
    const colors = new Float32Array(this.futureSamples * 3);
    this.futureGeo = new THREE.BufferGeometry();
    this.futureGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.futureGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    this.futureMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.futureLine = new THREE.Line(this.futureGeo, this.futureMat);
    this.futureLine.frustumCulled = false;
    this.futureLine.visible = false;
    this.futureLine.renderOrder = 6;
    this.scene.add(this.futureLine);

    // 4D Landing Reticle (double concentric ring on turf)
    this.landingReticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    outerRing.rotation.x = -Math.PI / 2;

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.17, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    innerRing.rotation.x = -Math.PI / 2;

    this.landingReticle.add(outerRing, innerRing);
    this.landingReticle.position.y = 0.032;
    this.landingReticle.visible = false;
    this.landingReticle.renderOrder = 4;
    this.scene.add(this.landingReticle);
    this.landingOuterMat = outerRing.material;
    this.landingInnerMat = innerRing.material;
  }

  _updateFutureTrajectory(elapsed) {
    const ball = this.engine.ball;
    const show = this.fourDEnabled && this.engine.phase === "RALLY" && ball && ball.inPlay;
    this.futureLine.visible = show;
    this.landingReticle.visible = show;
    if (!show) return;

    const posAttr = this.futureGeo.attributes.position;
    const colAttr = this.futureGeo.attributes.color;

    _vA.copy(ball.pos);
    _vB.copy(ball.vel);
    const spinX = ball.spin ? ball.spin.x : 0;
    const spinY = ball.spin ? ball.spin.y : 0;
    const simDt = 0.032;
    let landed = false;
    let landX = ball.targetLanding ? ball.targetLanding.x : ball.pos.x;
    let landZ = ball.targetLanding ? ball.targetLanding.z : ball.pos.z;

    _colA.set(this.chronoActive ? "#22d3ee" : "#facc15");
    _colB.set(this.chronoActive ? "#f472b6" : "#38bdf8");

    for (let i = 0; i < this.futureSamples; i++) {
      posAttr.array[i * 3 + 0] = _vA.x;
      posAttr.array[i * 3 + 1] = Math.max(0.05, _vA.y);
      posAttr.array[i * 3 + 2] = _vA.z;

      const t = i / (this.futureSamples - 1);
      const fade = 1 - t * 0.82;
      const r = THREE.MathUtils.lerp(_colA.r, _colB.r, t) * fade;
      const g = THREE.MathUtils.lerp(_colA.g, _colB.g, t) * fade;
      const b = THREE.MathUtils.lerp(_colA.b, _colB.b, t) * fade;
      colAttr.array[i * 3 + 0] = r;
      colAttr.array[i * 3 + 1] = g;
      colAttr.array[i * 3 + 2] = b;

      if (!landed) {
        const speed = _vB.length();
        const drag = Math.max(0, 1 - 0.012 * speed * simDt);
        _vB.multiplyScalar(drag);
        _vB.y -= (9.15 + spinX * 0.14) * simDt;
        _vB.x += spinY * 0.12 * simDt;
        _vA.addScaledVector(_vB, simDt);
        if (_vA.y <= 0.08 && _vB.y < 0) {
          landed = true;
          landX = _vA.x;
          landZ = _vA.z;
          _vA.y = 0.08;
        }
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.futureMat.opacity = this.chronoActive ? 0.92 : 0.45;

    this.landingReticle.position.set(landX, 0.032, landZ);
    const pulse = 0.9 + 0.18 * Math.sin(elapsed * 9.5);
    this.landingReticle.scale.setScalar(pulse);
    this.landingReticle.rotation.y = elapsed * 2.4;
    this.landingOuterMat.color.set(this.chronoActive ? 0x22d3ee : 0x38bdf8);
    this.landingInnerMat.color.set(this.chronoActive ? 0xf472b6 : 0xfacc15);
  }

  // ---------------------------------------------------------------------------
  // 3. 4D TEMPORAL BALL ECHOES (GHOST AFTERIMAGES IN TIME)
  // ---------------------------------------------------------------------------
  _setupTemporalBallEchoes() {
    this.echoPool = [];
    this.echoHistory = [];
    this.echoSampleTimer = 0;
    const geo = new THREE.SphereGeometry(0.11, 14, 10);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x22d3ee : 0xfacc15,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 7;
      this.scene.add(mesh);
      this.echoPool.push({ mesh, mat });
    }
  }

  _updateTemporalEchoes(dt) {
    const ball = this.engine.ball;
    const active = this.fourDEnabled && ball && ball.inPlay && (this.chronoActive || ball.isPowerShot);
    if (!active) {
      this.echoHistory.length = 0;
      for (const item of this.echoPool) item.mesh.visible = false;
      return;
    }

    this.echoSampleTimer += dt;
    if (this.echoSampleTimer >= 0.024) {
      this.echoSampleTimer = 0;
      this.echoHistory.unshift(ball.pos.clone());
      if (this.echoHistory.length > this.echoPool.length) {
        this.echoHistory.pop();
      }
    }

    for (let i = 0; i < this.echoPool.length; i++) {
      const item = this.echoPool[i];
      const pt = this.echoHistory[i];
      if (!pt) {
        item.mesh.visible = false;
        continue;
      }
      const frac = 1 - i / this.echoPool.length;
      item.mesh.visible = true;
      item.mesh.position.copy(pt);
      item.mesh.scale.setScalar(0.55 + frac * 0.72);
      item.mat.opacity = frac * (this.chronoActive ? 0.62 : 0.34);
      item.mat.color.set(this.chronoActive ? (i % 2 === 0 ? 0x22d3ee : 0xf472b6) : 0xfacc15);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. 3D COURT-SIDE COMPOSITE LED PERIMETER AD BOARDS
  // ---------------------------------------------------------------------------
  _setupCourtLedBoards() {
    this.ledCanvas = document.createElement("canvas");
    this.ledCanvas.width = 2048;
    this.ledCanvas.height = 256;
    this.ledCtx = this.ledCanvas.getContext("2d");

    renderLedBannerCanvas(this.ledCtx, 2048, 256, this.leagueId, 0, null);

    this.ledTexture = new THREE.CanvasTexture(this.ledCanvas);
    this.ledTexture.colorSpace = THREE.SRGBColorSpace;
    this.ledTexture.wrapS = THREE.RepeatWrapping;
    this.ledTexture.wrapT = THREE.ClampToEdgeWrapping;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy
      ? this.renderer.capabilities.getMaxAnisotropy()
      : 8;
    this.ledTexture.anisotropy = Math.min(16, maxAniso);
    this.ledTexture.needsUpdate = true;

    this.ledBoardsGroup = new THREE.Group();
    this.ledBoardsGroup.name = "CourtPerimeterLedBoards";

    const cabinetMat = new THREE.MeshStandardMaterial({
      color: 0x151b26,
      roughness: 0.36,
      metalness: 0.72,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x3b485e,
      roughness: 0.25,
      metalness: 0.85,
    });
    const ledScreenMat = new THREE.MeshBasicMaterial({
      map: this.ledTexture,
      toneMapped: false,
    });

    const createLedBoardAssembly = (length, height, posX, posZ, rotY, repeatX = 1.6) => {
      const board = new THREE.Group();
      const depth = 0.28;

      // Primary cabinet body (grounded flush at y=0)
      const bodyGeo = new THREE.BoxGeometry(length, height, depth);
      const bodyMesh = new THREE.Mesh(bodyGeo, cabinetMat);
      bodyMesh.position.y = height * 0.5 + 0.06;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      board.add(bodyMesh);

      // Top brushed-metal bezel cap
      const capGeo = new THREE.BoxGeometry(length + 0.08, 0.07, depth + 0.06);
      const capMesh = new THREE.Mesh(capGeo, trimMat);
      capMesh.position.y = height + 0.085;
      board.add(capMesh);

      // Grounded base footing rail (y = 0..0.06)
      const baseGeo = new THREE.BoxGeometry(length + 0.1, 0.06, depth + 0.24);
      const baseMesh = new THREE.Mesh(baseGeo, trimMat);
      baseMesh.position.y = 0.03;
      baseMesh.receiveShadow = true;
      board.add(baseMesh);

      // Recessed luminous LED screen plane facing inward (+Z in local coords)
      const screenGeo = new THREE.PlaneGeometry(length - 0.16, height - 0.1);
      // Adjust UVs so long boards show seamless crisp tiling
      const uv = screenGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, uv.getX(i) * repeatX);
      }
      const screenMesh = new THREE.Mesh(screenGeo, ledScreenMat);
      screenMesh.position.set(0, height * 0.5 + 0.06, depth * 0.5 + 0.008);
      board.add(screenMesh);

      // Support struts on back side
      const strutCount = Math.max(3, Math.floor(length / 4.2));
      const strutGeo = new THREE.BoxGeometry(0.1, height * 0.85, 0.36);
      for (let s = 0; s < strutCount; s++) {
        const sx = -length * 0.44 + (s / Math.max(1, strutCount - 1)) * (length * 0.88);
        const strut = new THREE.Mesh(strutGeo, cabinetMat);
        strut.position.set(sx, height * 0.44, -depth * 0.5 - 0.14);
        strut.rotation.x = 0.22;
        board.add(strut);
      }

      board.position.set(posX, 0, posZ);
      board.rotation.y = rotY;
      return board;
    };

    // Left Sideline LED Dashboard (faces +X toward center court)
    this.ledBoardsGroup.add(createLedBoardAssembly(22.5, 1.08, -7.85, 0, Math.PI / 2, 1.5));
    // Right Sideline LED Dashboard (faces -X toward center court)
    this.ledBoardsGroup.add(createLedBoardAssembly(22.5, 1.08, 7.85, 0, -Math.PI / 2, 1.5));
    // Far Baseline Main Broadcast LED Wall (faces +Z toward camera)
    this.ledBoardsGroup.add(createLedBoardAssembly(15.2, 1.28, 0, -15.35, 0, 1.1));

    this.scene.add(this.ledBoardsGroup);
  }

  // ---------------------------------------------------------------------------
  // 5. 3D COURT-SURFACE LEAGUE CREST LOGOS (BASELINE DECALS)
  // ---------------------------------------------------------------------------
  _setupCourtSurfaceLogos() {
    this.courtLogoCanvas = document.createElement("canvas");
    this.courtLogoCanvas.width = 1024;
    this.courtLogoCanvas.height = 256;
    renderCourtLogoCanvas(this.courtLogoCanvas, this.leagueId);

    this.courtLogoTex = new THREE.CanvasTexture(this.courtLogoCanvas);
    this.courtLogoTex.colorSpace = THREE.SRGBColorSpace;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy
      ? this.renderer.capabilities.getMaxAnisotropy()
      : 8;
    this.courtLogoTex.anisotropy = Math.min(16, maxAniso);

    const logoMat = new THREE.MeshBasicMaterial({
      map: this.courtLogoTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const planeGeo = new THREE.PlaneGeometry(5.8, 1.45);
    planeGeo.rotateX(-Math.PI / 2);

    // Near baseline league emblem (visible right behind player baseline)
    this.nearCourtLogo = new THREE.Mesh(planeGeo, logoMat);
    this.nearCourtLogo.position.set(0, 0.023, 13.35);
    this.nearCourtLogo.renderOrder = 2;
    this.scene.add(this.nearCourtLogo);

    // Far baseline league emblem (visible behind opponent baseline)
    this.farCourtLogo = new THREE.Mesh(planeGeo, logoMat);
    this.farCourtLogo.position.set(0, 0.023, -13.35);
    this.farCourtLogo.renderOrder = 2;
    this.scene.add(this.farCourtLogo);
  }

  // ---------------------------------------------------------------------------
  // 6. 4D SEASONAL WEATHER & SENSORY PARTICLE FIELD
  // ---------------------------------------------------------------------------
  _setupSeasonalWeatherParticles() {
    this.weatherCount = 340;
    const positions = new Float32Array(this.weatherCount * 3);
    this.weatherSpeeds = new Float32Array(this.weatherCount);
    this.weatherPhases = new Float32Array(this.weatherCount);

    for (let i = 0; i < this.weatherCount; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = Math.random() * 14 + 0.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 40;
      this.weatherSpeeds[i] = 0.65 + Math.random() * 1.4;
      this.weatherPhases[i] = Math.random() * Math.PI * 2;
    }

    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    // Soft circular particle sprite texture
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.75)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const spriteTex = new THREE.CanvasTexture(c);
    spriteTex.colorSpace = THREE.SRGBColorSpace;

    this.weatherMat = new THREE.PointsMaterial({
      size: 0.22,
      map: spriteTex,
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.renderOrder = 5;
    this.scene.add(this.weatherPoints);
  }

  _updateWeatherParticles(dt, elapsed) {
    if (!this.weatherPoints) return;
    const pos = this.weatherGeo.attributes.position.array;
    const isWinter = this.leagueId === "winter";
    const isHyper = this.leagueId === "hyper4d";

    for (let i = 0; i < this.weatherCount; i++) {
      const idx = i * 3;
      const spd = this.weatherSpeeds[i];
      const phase = this.weatherPhases[i];

      if (isWinter) {
        // Gentle swirling 3D snowfall across stadium
        pos[idx + 1] -= dt * (1.8 * spd) * this.timeScale;
        pos[idx + 0] += Math.sin(elapsed * 1.3 + phase) * dt * 0.9 * this.timeScale;
        pos[idx + 2] += Math.cos(elapsed * 0.9 + phase) * dt * 0.55 * this.timeScale;
        if (pos[idx + 1] < 0.1) {
          pos[idx + 1] = 14.2;
          pos[idx + 0] = (Math.random() - 0.5) * 34;
          pos[idx + 2] = (Math.random() - 0.5) * 40;
        }
      } else if (isHyper) {
        // Floating 4D hyper-prisms rising upward with orbital drift
        pos[idx + 1] += dt * (0.95 * spd);
        pos[idx + 0] += Math.sin(elapsed * 1.8 + phase) * dt * 0.65;
        if (pos[idx + 1] > 14.5) {
          pos[idx + 1] = 0.4;
          pos[idx + 0] = (Math.random() - 0.5) * 34;
          pos[idx + 2] = (Math.random() - 0.5) * 40;
        }
      } else {
        // Summer sunlit pollen & golden shimmer motes drifting softly
        pos[idx + 0] += Math.sin(elapsed * 0.7 + phase) * dt * 0.42;
        pos[idx + 1] += Math.cos(elapsed * 0.9 + phase) * dt * 0.2;
        if (pos[idx + 1] < 0.6) pos[idx + 1] = 11.5;
        if (pos[idx + 1] > 13.5) pos[idx + 1] = 1.2;
      }
    }
    this.weatherGeo.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // PUBLIC API: LEAGUE SWITCHING, 4D CHRONO-FOCUS, GAMEPLAY HOOKS
  // ---------------------------------------------------------------------------
  setLeague(leagueId = "summer") {
    const id = LEAGUES[leagueId] ? leagueId : "summer";
    this.leagueId = id;
    const cfg = LEAGUES[id];

    // Update Three.js lighting, fog, and atmosphere
    if (this.scene.background && this.scene.background.setHex) {
      this.scene.background.setHex(cfg.skyTint);
    }
    if (this.scene.fog) {
      this.scene.fog.color.setHex(cfg.fogColor);
      this.scene.fog.density = cfg.fogDensity;
    }
    if (this.engine.sunLight) {
      this.engine.sunLight.color.setHex(cfg.sunColor);
      this.engine.sunLight.intensity = cfg.sunIntensity;
    }
    this.scene.traverse((obj) => {
      if (obj.isHemisphereLight) {
        obj.color.setHex(cfg.hemiSky);
        obj.groundColor.setHex(cfg.hemiGround);
        obj.intensity = cfg.hemiIntensity;
      }
    });
    if (this.renderer) {
      this.renderer.toneMappingExposure = cfg.exposure;
    }

    // Tint sky dome & cloud layers for seasonal realism
    if (this.engine.skyDome && this.engine.skyDome.material) {
      this.engine.skyDome.material.color.setHex(
        id === "winter" ? 0xa9c9eb : id === "hyper4d" ? 0x5c72b8 : 0xffffff,
      );
    }
    if (this.engine.cloudRing1 && this.engine.cloudRing1.material) {
      this.engine.cloudRing1.material.color.setHex(
        id === "winter" ? 0xdbeafe : id === "hyper4d" ? 0x818cf8 : 0xffffff,
      );
    }

    // Update seasonal weather particle material
    if (this.weatherMat) {
      if (id === "winter") {
        this.weatherMat.color.setHex(0xeef8ff);
        this.weatherMat.size = 0.28;
        this.weatherMat.opacity = 0.85;
      } else if (id === "hyper4d") {
        this.weatherMat.color.setHex(0x22d3ee);
        this.weatherMat.size = 0.24;
        this.weatherMat.opacity = 0.72;
      } else {
        this.weatherMat.color.setHex(0xffe999);
        this.weatherMat.size = 0.16;
        this.weatherMat.opacity = 0.42;
      }
    }

    // Re-render court logos & LED banners immediately
    if (this.courtLogoCanvas) {
      renderCourtLogoCanvas(this.courtLogoCanvas, id);
      this.courtLogoTex.needsUpdate = true;
    }
    this.ledFlash = {
      text: cfg.name.toUpperCase(),
      timer: 1.6,
      colorA: cfg.accentHex,
      colorB: cfg.secondaryHex,
    };
    this._redrawLedCanvas();
  }

  setFourDEnabled(enabled) {
    this.fourDEnabled = !!enabled;
    if (!this.fourDEnabled && this.chronoActive) {
      this.chronoActive = false;
      this.chronoRemaining = 0;
      this.timeScale = 1.0;
    }
    document.body.classList.toggle("fourd-chrono-active", this.chronoActive);
    return this.fourDEnabled;
  }

  triggerChronoFocus() {
    if (!this.fourDEnabled) {
      this.setFourDEnabled(true);
    }
    if (this.chronoActive) return true;
    if (this.chronoCharge < 0.35) return false;

    this.chronoActive = true;
    this.chronoRemaining = this.chronoMaxDuration * Math.min(1, this.chronoCharge + 0.2);
    this.chronoCharge = Math.max(0, this.chronoCharge - 0.55);
    this.stats.chronoUses += 1;
    this.tesseractPulse = 1.4;
    this.flashLedBanner("4D CHRONO-FOCUS", "#22d3ee", "#facc15", 2.2);
    document.body.classList.add("fourd-chrono-active");
    return true;
  }

  flashLedBanner(text, colorA = "#ffea28", colorB = "#22d3ee", duration = 1.8) {
    this.ledFlash = {
      text: String(text || "").toUpperCase(),
      colorA,
      colorB,
      timer: duration,
    };
  }

  onBallStrike({ isPower = false, isServe = false, speedKmh = 0, timing = "GOOD", rallyCount = 0 } = {}) {
    this.tesseractPulse = isPower ? 1.2 : 0.55;
    if (speedKmh > 0) {
      this.stats.lastSpeedKmh = speedKmh;
      if (speedKmh > this.stats.peakSpeedKmh) {
        this.stats.peakSpeedKmh = speedKmh;
      }
    }
    this.stats.rallyCurrent = rallyCount;
    if (rallyCount > this.stats.rallyBest) {
      this.stats.rallyBest = rallyCount;
    }
    if (isPower) {
      this.stats.powerShots += 1;
    }
    // Build 4D Chrono Charge
    const chargeGain = isPower ? 0.3 : timing === "PERFECT" ? 0.22 : 0.13;
    this.chronoCharge = Math.min(1, this.chronoCharge + chargeGain);

    if (isServe && isPower) {
      this.flashLedBanner(`POWER SERVE · ${speedKmh} KM/H`, "#ffea28", "#ff6b00", 1.7);
    } else if (isPower) {
      this.flashLedBanner(`HYPER SMASH · ${speedKmh} KM/H`, "#22d3ee", "#ffea28", 1.5);
    }
  }

  onPointAwarded({ winner, label = "" } = {}) {
    if (label === "Nice Shot!" && this.stats.rallyCurrent <= 1 && winner === "player") {
      this.stats.aces += 1;
    }
    this.stats.rallyCurrent = 0;
    this.tesseractPulse = 1.0;
    if (label) {
      this.flashLedBanner(
        label === "Nice Shot!" ? "WINNER · NICE SHOT!" : label.toUpperCase(),
        winner === "player" ? "#4ade80" : "#ff6b6b",
        "#ffffff",
        1.9,
      );
    }
  }

  getPhysicsTimeScale() {
    return this.timeScale;
  }

  _redrawLedCanvas() {
    if (!this.ledCtx) return;
    renderLedBannerCanvas(
      this.ledCtx,
      this.ledCanvas.width,
      this.ledCanvas.height,
      this.leagueId,
      this.ledScroll,
      this.ledFlash,
    );
    this.ledTexture.needsUpdate = true;
  }

  update(dt, elapsed) {
    // 1. Update 4D Chrono-Focus time dilation
    if (this.chronoActive) {
      this.chronoRemaining -= dt;
      if (this.chronoRemaining <= 0) {
        this.chronoActive = false;
        this.chronoRemaining = 0;
        document.body.classList.remove("fourd-chrono-active");
      }
    } else if (this.engine.phase === "RALLY") {
      // Passive gentle charge trickle during active rallies
      this.chronoCharge = Math.min(1, this.chronoCharge + dt * 0.025);
    }

    const targetTimeScale = this.chronoActive ? 0.42 : 1.0;
    this.timeScale = THREE.MathUtils.damp(this.timeScale, targetTimeScale, 9, dt);

    // 2. Smooth 4D head-tracking parallax & dynamic FOV response
    this.parallaxSmoothX = THREE.MathUtils.damp(this.parallaxSmoothX, this.pointerNormX, 5, dt);
    this.parallaxSmoothY = THREE.MathUtils.damp(this.parallaxSmoothY, this.pointerNormY, 5, dt);

    if (this.engine.camera) {
      const ballSpeed = this.engine.ball && this.engine.ball.inPlay ? this.engine.ball.vel.length() : 0;
      const targetFov = this.fourDEnabled
        ? this.chronoActive
          ? 52.5
          : 45 + THREE.MathUtils.clamp((ballSpeed - 12) * 0.38, 0, 5.5)
        : 45;
      const nextFov = THREE.MathUtils.damp(this.engine.camera.fov, targetFov, 6, dt);
      if (Math.abs(nextFov - this.engine.camera.fov) > 0.02) {
        this.engine.camera.fov = nextFov;
        this.engine.camera.updateProjectionMatrix();
      }
    }

    // 3. Scroll 3D LED court-side ad boards (~24fps canvas redraw for crisp smooth motion + low CPU)
    this.ledScroll += dt * (this.chronoActive ? 68 : 135);
    if (this.ledFlash) {
      this.ledFlash.timer -= dt;
      if (this.ledFlash.timer <= 0) this.ledFlash = null;
    }
    this.ledRedrawAccum += dt;
    if (this.ledRedrawAccum >= 0.042) {
      this.ledRedrawAccum = 0;
      this._redrawLedCanvas();
    }

    // 4. Update 4D visuals & seasonal weather
    this._updateTesseract(dt, elapsed);
    this._updateFutureTrajectory(elapsed);
    this._updateTemporalEchoes(dt);
    this._updateWeatherParticles(dt, elapsed);
  }

  /**
   * Applies subtle 4D stereographic parallax camera offset and Chrono-Focus roll banking.
   */
  applyCamera4DParallax(camera, lookTarget = null) {
    if (!camera) return;
    if (this.fourDEnabled) {
      const strength = this.chronoActive ? 0.95 : 0.52;
      camera.position.x += this.parallaxSmoothX * strength;
      camera.position.y += -this.parallaxSmoothY * (strength * 0.36);
    }
    if (lookTarget) {
      camera.lookAt(lookTarget);
    }
    if (this.fourDEnabled && this.chronoActive) {
      camera.rotation.z += this.parallaxSmoothX * 0.024;
    }
  }
}
