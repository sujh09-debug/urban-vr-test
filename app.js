
/* Urban Scale VR - A-Frame 1.8.0
 * 4 Rounds / 8 GLB Models
 * Collision-aware joystick movement
 * PC / VR Height Control
 * Real-time PC camera height monitoring
 */

(function () {
  'use strict';

  const cfg = window.URBAN_VR_CONFIG;

  if (!cfg || !Array.isArray(cfg.rounds)) {
    throw Error('config.js is not loaded');
  }

  const scene = document.getElementById('scene');
  const env = document.getElementById('environment');
  const rig = document.getElementById('rig');
  const vrMenu = document.getElementById('vrMenu');
  const heightRig = document.getElementById('heightRig');
  const status = document.getElementById('status');

  // ==========================================
  // HEIGHT CONTROL - 신장 설정
  // ==========================================

  const EYE_HEIGHTS = {
    150: 1.40,
    160: 1.50,
    170: 1.60,
    180: 1.70
  };

  let selectedHeight = 170;
  let calibrationToken = 0;
  let heightStatus = 'READY';

  // 실제 카메라 월드 좌표 높이 측정

  function getCameraY() {

    if (!scene.camera) return null;

    return scene.camera.getWorldPosition(
      new AFRAME.THREE.Vector3()
    ).y;
  }

  // VR 모드 확인

  function isVR() {

    return scene.is('vr-mode') ||
      Boolean(scene.renderer?.xr?.isPresenting);
  }

  // ==========================================
  // HEIGHT MENU UPDATE
  // ==========================================

  function updateHeightMenu() {

    vrMenu.querySelectorAll('[data-height-choice]')
      .forEach(button => {

        const active =
          Number(button.dataset.heightChoice) === selectedHeight;

        button.setAttribute(
          'color',
          active ? '#EFB56C' : '#436B7C'
        );
      });

    vrMenu.querySelectorAll('[data-height-text]')
      .forEach(text => {

        const active =
          Number(text.dataset.heightText) === selectedHeight;

        text.setAttribute(
          'color',
          active ? '#172B38' : '#FFFFFF'
        );
      });

    document.querySelectorAll('[data-desktop-height]')
      .forEach(button => {

        button.classList.toggle(
          'active',
          Number(button.dataset.desktopHeight) === selectedHeight
        );
      });

    const label = document.getElementById('heightReadout');

    if (label) {

      label.setAttribute(
        'value',
        `${selectedHeight}cm / ${EYE_HEIGHTS[selectedHeight].toFixed(2)}m ${heightStatus}`
      );
    }
  }

  // ==========================================
  // PC CAMERA HEIGHT CONTROL
  // ==========================================

  function applyDesktopHeight() {

    if (!heightRig || !scene.camera) {

      heightStatus = 'RETRY';
      updateHeightMenu();
      return;
    }

    const targetHeight = EYE_HEIGHTS[selectedHeight];

    const actualHeight = getCameraY();

    if (!Number.isFinite(actualHeight)) return;

    const currentOffset = heightRig.object3D.position.y;

    const newOffset =
      currentOffset + targetHeight - actualHeight;

    heightRig.setAttribute(
      'position',
      `0 ${newOffset} 0`
    );

    heightRig.object3D.updateMatrixWorld(true);

    const finalHeight = getCameraY();

    heightStatus =
      Math.abs(finalHeight - targetHeight) < 0.01
        ? 'PC OK'
        : 'PC RETRY';

    updateHeightMenu();
    updateDesktopHeightInfo();

    console.log(
      '[PC HEIGHT]',
      'Selected:', selectedHeight,
      'Target:', targetHeight.toFixed(3),
      'Actual:', finalHeight.toFixed(3)
    );
  }

  // ==========================================
  // VR CAMERA HEIGHT CALIBRATION
  // ==========================================

  function calibrateEyeHeight() {

    const token = ++calibrationToken;

    if (!heightRig) {

      heightStatus = 'RETRY';
      updateHeightMenu();
      return;
    }

    heightStatus = 'CALIBRATING';
    updateHeightMenu();

    let sessionAttempts = 0;

    function startCalibration() {

      if (token !== calibrationToken) return;

      const xr = scene.renderer?.xr;
      const session = xr?.getSession();

      if (!session) {

        if (++sessionAttempts < 60) {

          setTimeout(startCalibration, 50);

        } else {

          heightStatus = 'RETRY';
          updateHeightMenu();
        }

        return;
      }

      let frameAttempts = 0;

      function calibrate(time, frame) {

        if (token !== calibrationToken) return;

        if (xr.getSession() !== session) return;

        const referenceSpace = xr.getReferenceSpace();

        const pose = referenceSpace
          ? frame.getViewerPose(referenceSpace)
          : null;

        if (!pose ||
            !Number.isFinite(pose.transform.position.y)) {

          if (++frameAttempts < 180) {

            session.requestAnimationFrame(calibrate);

          } else {

            heightStatus = 'RETRY';
            updateHeightMenu();
          }

          return;
        }

        const actualEyeHeight =
          pose.transform.position.y;

        const targetEyeHeight =
          EYE_HEIGHTS[selectedHeight];

        const rigHeight =
          rig.object3D.position.y;

        const heightOffset =
          targetEyeHeight - actualEyeHeight - rigHeight;

        heightRig.setAttribute(
          'position',
          `0 ${heightOffset} 0`
        );

        heightRig.object3D.updateMatrixWorld(true);

        heightStatus = 'OK';

        updateHeightMenu();

        console.log(
          '[VR HEIGHT]',
          'Selected:', selectedHeight,
          'Tracked:', actualEyeHeight,
          'Target:', targetEyeHeight,
          'Offset:', heightOffset
        );
      }

      session.requestAnimationFrame(calibrate);
    }

    startCalibration();
  }

  // ==========================================
  // USER HEIGHT SELECTION
  // ==========================================

  function setUserHeight(cm) {

    if (!Object.prototype.hasOwnProperty.call(EYE_HEIGHTS, cm)) {
      return;
    }

    selectedHeight = cm;

    if (isVR()) {

      calibrateEyeHeight();

    } else {

      applyDesktopHeight();
    }

    updateHeightMenu();
  }

  // VR 최초 접속 시 170cm 자동 설정

  scene.addEventListener('enter-vr', () => {

    selectedHeight = 170;

    calibrateEyeHeight();
  });

  // VR 종료 후 PC 기본 눈높이 복귀

  scene.addEventListener('exit-vr', () => {

    calibrationToken++;

    selectedHeight = 170;
    heightStatus = 'READY';

    if (heightRig) {

      heightRig.setAttribute(
        'position',
        '0 0 0'
      );
    }

    updateHeightMenu();

    setTimeout(() => {

      if (!isVR()) {

        applyDesktopHeight();
      }

    }, 100);
  });

  // ==========================================
  // PC HEIGHT MONITOR
  // ==========================================

  function updateDesktopHeightInfo() {

    const info = document.getElementById(
      'desktopHeightInfo'
    );

    if (!info || !scene.camera || isVR()) return;

    const actualHeight = getCameraY();

    if (!Number.isFinite(actualHeight)) return;

    const targetHeight = EYE_HEIGHTS[selectedHeight];

    const isCorrect =
      Math.abs(actualHeight - targetHeight) < 0.01;

    info.style.color =
      isCorrect ? '#b6f0d1' : '#ffbfab';

    info.innerHTML = `
      선택 신장: ${selectedHeight}cm<br>
      목표 눈높이: ${targetHeight.toFixed(2)}m<br>
      실제 카메라: ${actualHeight.toFixed(3)}m<br>
      상태: ${isCorrect ? 'OK' : 'HEIGHT ERROR'}
    `;
  }

  // ==========================================
  // PC HEIGHT BUTTONS
  // ==========================================

  function createDesktopHeightPanel() {

    const area = document.getElementById(
      'desktopHeightButtons'
    );

    const resetButton = document.getElementById(
      'desktopHeightReset'
    );

    if (!area || !resetButton) return;

    clearChildren(area);

    [150, 160, 170, 180].forEach(cm => {

      const button = document.createElement('button');

      button.textContent = `${cm}cm`;

      button.dataset.desktopHeight = cm;

      button.addEventListener('click', () => {

        setUserHeight(cm);
      });

      area.appendChild(button);
    });

    resetButton.addEventListener('click', () => {

      setUserHeight(170);
    });

    updateHeightMenu();
    updateDesktopHeightInfo();

    setInterval(updateDesktopHeightInfo, 250);
  }

  // ==========================================
  // SCENE STATE
  // ==========================================

  const state = {
    round: cfg.start.round,
    variant: cfg.start.variant,
    view: 'P1',
    token: 0
  };

  let roundButtons = [];
  let variantButtons = [];
  let viewButtons = [];

  function E(tag, attrs, parent) {

    const e = document.createElement(tag);

    Object.entries(attrs || {}).forEach(([k, v]) => {

      e.setAttribute(k, String(v));
    });

    if (parent) parent.appendChild(e);

    return e;
  }

  function currentRound() {

    return cfg.rounds.find(
      r => r.number === state.round
    );
  }

  function currentVariant() {

    return currentRound().variants.find(
      v => v.id === state.variant
    );
  }

  function message(msg, error) {

    status.textContent = msg;

    status.style.color =
      error ? '#ffbfab' : '#b6f0d1';

    const t = document.getElementById('vrStatus');

    if (t) {

      t.setAttribute(
        'value',
        error ? 'FILE ERROR' : msg.slice(0, 25).toUpperCase()
      );
    }
  }

  function clearChildren(el) {

    while (el.firstChild) {

      el.removeChild(el.firstChild);
    }
  }

  // ==========================================
  // DEMO GEOMETRY
  // ==========================================

  function box(parent, pos, size, color, extra = {}) {

    return E('a-box', {
      position: `${pos[0]} ${pos[1]} ${pos[2]}`,
      width: size[0],
      height: size[1],
      depth: size[2],
      color,
      ...extra
    }, parent);
  }

  function cyl(parent, pos, height = 1.7, color = '#D49360') {

    return E('a-cylinder', {
      position: `${pos[0]} ${pos[1]} ${pos[2]}`,
      radius: 0.18,
      height,
      color
    }, parent);
  }

  function ground(parent) {

    box(
      parent,
      [0, -.18, 0],
      [140, .3, 140],
      '#91A39A'
    );
  }

  function windows(parent, x, h, length, facadeSide) {

    const rows = Math.min(
      6,
      Math.floor((h - 2.5) / 3)
    );

    const n = Math.min(
      6,
      Math.floor(length / 7)
    );

    for (let i = 0; i < rows; i++) {

      for (let j = 0; j < n; j++) {

        const z = -length / 2 + 4 + j * 7;
        const y = 3.3 + i * 3;

        box(
          parent,
          [x + facadeSide * 0.06, y, z],
          [.06, 1.2, 2.4],
          '#B4D6E4'
        );
      }
    }
  }

  function buildStreet(
    parent,
    v,
    zShift = 0,
    segmentLength = null
  ) {

    const w = v.width;
    const h = v.height;
    const len = segmentLength || v.length || 42;

    box(
      parent,
      [0, -.015, zShift],
      [w, .035, len],
      '#A9B0B6'
    );

    const bx = w / 2 + 3;

    box(
      parent,
      [-bx, h / 2, zShift],
      [6, h, len],
      '#8C9EAF'
    );

    box(
      parent,
      [bx, h / 2, zShift],
      [6, h, len],
      '#90A5B5'
    );

    box(
      parent,
      [-w / 2 - .015, 1.5, zShift],
      [.09, 3, len],
      '#D7BA8B'
    );

    box(
      parent,
      [w / 2 + .015, 1.5, zShift],
      [.09, 3, len],
      '#D7BA8B'
    );

    windows(parent, -w / 2, h, len, +1);
    windows(parent, w / 2, h, len, -1);

    cyl(
      parent,
      [Math.min(w / 2 - 1.0, 2), .85, zShift - 3.5]
    );

    box(
      parent,
      [Math.min(w / 2 - 1.2, 3), .38, zShift + 4],
      [1.2, .75, .55],
      '#7D6D5E'
    );
  }

  function buildPlaza(parent, width, depth, cz = 0) {

    box(
      parent,
      [0, .02, cz],
      [width, .07, depth],
      '#C4BDAA'
    );

    const treeX = width / 2 - 2.3;
    const treeZ = depth / 2 - 2.3;

    [
      [-treeX, -treeZ],
      [treeX, -treeZ],
      [-treeX, treeZ],
      [treeX, treeZ]
    ].forEach(([x, z]) => {

      box(
        parent,
        [x, .7, cz + z],
        [.28, 1.4, .28],
        '#836C53'
      );

      E('a-sphere', {
        position: `${x} 2.0 ${cz + z}`,
        radius: 1.15,
        color: '#6E9274',
        segmentsWidth: 7,
        segmentsHeight: 5
      }, parent);
    });

    cyl(parent, [1.1, .85, cz + 1.1]);

    box(
      parent,
      [-1, .34, cz - 1.5],
      [1.5, .68, .55],
      '#9A8768'
    );

    box(
      parent,
      [0, 6, cz - depth / 2 - 3.0],
      [width + 5, 12, 6],
      '#8F9FAE'
    );
  }

  function buildPodium(parent, v) {

    const w = v.width;
    const h = v.height;
    const len = v.length || 50;

    box(
      parent,
      [0, -0.015, 0],
      [w, .04, len],
      '#A9B0B6'
    );

    const plinthH = 10;
    const retreat = 5;

    for (const side of [-1, 1]) {

      const podiumCenter =
        side * (w / 2 + 9);

      const upperCenter =
        side * (w / 2 + retreat + 5);

      box(
        parent,
        [podiumCenter, plinthH / 2, 0],
        [18, plinthH, len],
        '#A1B7C8'
      );

      box(
        parent,
        [upperCenter, plinthH + (h - plinthH) / 2, 0],
        [10, h - plinthH, len],
        '#7D94A6'
      );
    }

    cyl(parent, [1.4, .85, 4]);
  }

  function makeDemo(v) {

    const group = E('a-entity', {}, env);

    ground(group);

    if (v.type === 'street') {

      buildStreet(group, v);

    } else if (v.type === 'podium') {

      buildPodium(group, v);

    } else if (v.type === 'plaza') {

      buildPlaza(
        group,
        v.plazaWidth,
        v.plazaDepth
      );

    } else if (v.type === 'mixed') {

      buildStreet(group, v, 8, 40);

      buildPlaza(
        group,
        v.plazaWidth,
        v.plazaDepth,
        -12 - v.plazaDepth / 2
      );
    }

    return group;
  }

  // ==========================================
  // COLLISION-AWARE WALKING
  // ==========================================

  function prepareWalk(root, token, loadedMessage) {

    if (token !== state.token) return;

    const walk = rig.components['quest-free-walk'];

    if (!walk) {

      message(
        '이동 준비 실패: 새로고침해 주세요',
        true
      );

      return;
    }

    message(
      `R${state.round} ${state.variant} / PREPARING`
    );

    walk.setEnvironment(root).then(ready => {

      if (ready && token === state.token) {

        message(loadedMessage);
      }

    }).catch(error => {

      if (token === state.token) {

        console.error(
          'Movement preparation failed',
          error
        );

        message(
          '이동 준비 실패: 새로고침해 주세요',
          true
        );
      }
    });
  }

  // ==========================================
  // GLB MODEL LOADING
  // ==========================================

  function makeProduction(v, token) {

    const group = E('a-entity', {}, env);
    const model = E('a-entity', {}, group);

    const timeout = setTimeout(() => {

      if (token === state.token) {

        message(
          'GLB 장시간 로딩: 파일 크기·Wi-Fi 확인',
          true
        );
      }

    }, 12000);

    model.addEventListener('model-loaded', event => {

      clearTimeout(timeout);

      if (token === state.token) {

        prepareWalk(
          event.detail.model,
          token,
          `R${state.round} ${state.variant} / GLB loaded`
        );
      }

    }, { once: true });

    model.addEventListener('model-error', () => {

      clearTimeout(timeout);

      if (token === state.token) {

        message(
          `R${state.round} ${state.variant}: GLB FILE ERROR`,
          true
        );
      }

    }, { once: true });

    model.setAttribute(
      'gltf-model',
      `url(${v.file})`
    );

    return group;
  }

  // ==========================================
  // P1 / P2 VIEW POSITION
  // ==========================================

  function goView(id) {

    const v = currentVariant();

    const p =
      v.views.find(a => a.id === id) || v.views[0];

    state.view = p.id;

    rig.setAttribute(
      'position',
      `${p.x} 0 ${p.z}`
    );

    const camera = document.getElementById('camera');

    const forward = new AFRAME.THREE.Vector3(
      0, 0, -1
    ).applyQuaternion(camera.object3D.quaternion);

    const headYaw = AFRAME.THREE.MathUtils.radToDeg(
      Math.atan2(-forward.x, -forward.z)
    );

    rig.setAttribute(
      'rotation',
      `0 ${(p.yaw || 0) - headYaw} 0`
    );

    const title = document.getElementById('vrTitle');

    if (title) {

      title.setAttribute(
        'value',
        `R${state.round} ${currentRound().label} | SPACE ${state.variant} | ${state.view}`
      );
    }

    updateButtons();

    // PC에서 시점 변경 후에도 선택한 높이 유지

    if (!isVR()) {

      applyDesktopHeight();
    }
  }

  // ==========================================
  // ROUND / SPACE CHANGE
  // ==========================================

  function show(roundNum, variantId) {

    const r = cfg.rounds.find(
      x => x.number === roundNum
    );

    if (!r) return;

    const v =
      r.variants.find(x => x.id === variantId)
      || r.variants[0];

    state.round = r.number;
    state.variant = v.id;
    state.view = 'P1';
    state.token++;

    const token = state.token;

    rig.components['quest-free-walk']?.clearEnvironment();

    clearChildren(env);

    if (cfg.mode === 'demo') {

      makeDemo(v);

      setTimeout(() => {

        if (token === state.token) {

          prepareWalk(
            env.object3D,
            token,
            `R${state.round} ${state.variant} / DEMO`
          );
        }

      }, 0);

    } else {

      message(
        `R${state.round} ${state.variant} / LOADING`
      );

      makeProduction(v, token);
    }

    goView(v.views[0].id);

    renderDesktop();
    renderVrMenu();
  }

  // ==========================================
  // DESKTOP MENU
  // ==========================================

  function mkBtn(parent, label, active, fn) {

    const b = document.createElement('button');

    b.textContent = label;

    if (active) {

      b.classList.add('active');
    }

    b.addEventListener('click', fn);

    parent.appendChild(b);

    return b;
  }

  function renderDesktop() {

    const rb = document.getElementById('roundButtons');
    const vb = document.getElementById('variantButtons');
    const pb = document.getElementById('viewButtons');

    clearChildren(rb);
    clearChildren(vb);
    clearChildren(pb);

    roundButtons = cfg.rounds.map(r => mkBtn(
      rb,
      `R${r.number} ${r.label}`,
      r.number === state.round,
      () => show(r.number, r.variants[0].id)
    ));

    variantButtons = currentRound().variants.map(v => mkBtn(
      vb,
      `SPACE ${v.id}`,
      v.id === state.variant,
      () => show(state.round, v.id)
    ));

    viewButtons = currentVariant().views.map(p => mkBtn(
      pb,
      `VIEW ${p.id}`,
      p.id === state.view,
      () => goView(p.id)
    ));
  }

  function updateButtons() {

    viewButtons.forEach((b, i) => {

      b.classList.toggle(
        'active',
        currentVariant().views[i]?.id === state.view
      );
    });

    for (const c of vrMenu.querySelectorAll('[data-view]')) {

      c.setAttribute(
        'color',
        c.dataset.view === state.view
          ? '#EFB56C'
          : '#436B7C'
      );
    }
  }

  // ==========================================
  // VR BUTTON
  // ==========================================

  function vrButton(
    x,
    y,
    label,
    cb,
    active = false,
    view = '',
    buttonWidth = .285,
    textWidth = 1.6,
    buttonHeight = .155
  ) {

    const rect = E('a-plane', {
      position: `${x} ${y} 0.016`,
      width: buttonWidth,
      height: buttonHeight,
      color: active ? '#EFB56C' : '#436B7C',
      material: 'shader:flat',
      class: 'vr-clickable'
    }, vrMenu);

    if (view) {

      rect.dataset.view = view;
    }

    E('a-text', {
      value: label,
      align: 'center',
      color: active ? '#172B38' : '#FFFFFF',
      width: textWidth,
      'white-space': 'nowrap',
      position: `${x} ${y - .014} 0.023`
    }, vrMenu);

    rect.addEventListener('click', cb);

    return rect;
  }

  // ==========================================
  // VR HEIGHT SELECTION MENU
  // ==========================================

  function renderHeightMenu() {

    // 신장 메뉴 배경

    E('a-plane', {
      position: '0 -0.69 0.005',
      width: 1.95,
      height: 0.38,
      color: '#183047',
      opacity: 0.95,
      material: 'transparent:true; shader:flat'
    }, vrMenu);

    // 150 / 160 / 170 / 180 버튼

    const heights = [150, 160, 170, 180];

    const heightXs = [-0.66, -0.22, 0.22, 0.66];

    heights.forEach((cm, i) => {

      const x = heightXs[i];

      const button = E('a-plane', {
        position: `${x} -0.60 0.016`,
        width: 0.39,
        height: 0.14,
        color: cm === selectedHeight
          ? '#EFB56C'
          : '#436B7C',
        material: 'shader:flat',
        class: 'vr-clickable'
      }, vrMenu);

      button.dataset.heightChoice = cm;

      const text = E('a-text', {
        value: `${cm}cm`,
        align: 'center',
        color: cm === selectedHeight
          ? '#172B38'
          : '#FFFFFF',
        width: 1.65,
        position: `${x} -0.61 0.025`
      }, vrMenu);

      text.dataset.heightText = cm;

      button.addEventListener('click', () => {

        setUserHeight(cm);
      });
    });

    // HEIGHT RESET 버튼

    const resetButton = E('a-plane', {
      position: '-0.48 -0.78 0.016',
      width: 0.85,
      height: 0.14,
      color: '#287B61',
      material: 'shader:flat',
      class: 'vr-clickable'
    }, vrMenu);

    E('a-text', {
      value: 'HEIGHT RESET',
      align: 'center',
      color: '#FFFFFF',
      width: 1.85,
      position: '-0.48 -0.79 0.025'
    }, vrMenu);

    resetButton.addEventListener('click', () => {

      setUserHeight(170);
    });

    // VR 선택 신장 및 목표 높이

    E('a-text', {
      id: 'heightReadout',
      value: '',
      align: 'center',
      color: '#B6F0D1',
      width: 1.30,
      'white-space': 'nowrap',
      position: '0.47 -0.78 0.025'
    }, vrMenu);

    updateHeightMenu();
  }

  // ==========================================
  // VR MAIN MENU
  // ==========================================

  function renderVrMenu() {

    clearChildren(vrMenu);

    E('a-plane', {
      width: 1.95,
      height: 1.0,
      color: '#183047',
      opacity: .89,
      material: 'transparent:true;shader:flat'
    }, vrMenu);

    E('a-text', {
      id: 'vrTitle',
      value: `R${state.round} ${currentRound().label} | SPACE ${state.variant} | ${state.view}`,
      width: 2.1,
      align: 'center',
      color: '#FFFFFF',
      position: '0 0.40 0.022'
    }, vrMenu);

    // 기존 라운드 버튼

    const rXs = [-.46, .46];

    cfg.rounds.forEach((r, i) => vrButton(

      rXs[i % 2],

      .18 - Math.floor(i / 2) * .22,

      `R${r.number} ${r.label}`,

      () => show(r.number, r.variants[0].id),

      r.number === state.round,

      '',

      .86,

      2.0,

      .18

    ));

    // A / B 선택

    const varXs = [-.67, -.32, .03];

    currentRound().variants.forEach((v, i) => vrButton(

      varXs[i],

      -.29,

      v.id,

      () => show(state.round, v.id),

      v.id === state.variant

    ));

    // P1 / P2 선택

    currentVariant().views.forEach((p, i) => vrButton(

      .43 + i * .35,

      -.29,

      p.id,

      () => goView(p.id),

      p.id === state.view,

      p.id

    ));

    E('a-text', {
      id: 'vrStatus',
      value: status.textContent ||
        (cfg.mode === 'demo' ? 'DEMO' : 'GLB'),
      width: 1.15,
      align: 'center',
      color: '#B6F0D1',
      position: '0 -0.43 0.022'
    }, vrMenu);

    // 신장 선택 메뉴 연결

    renderHeightMenu();
  }

  // ==========================================
  // INITIALIZATION
  // ==========================================

  function init() {

    const c = cfg.rounds.find(
      r => r.number === state.round
    ) || cfg.rounds[0];

    show(c.number, state.variant);

    // PC 신장 선택 메뉴 실행

    createDesktopHeightPanel();

    // 최초 눈높이 170cm 기준

    setUserHeight(170);

    // 기존 키보드 단축키

    window.addEventListener('keydown', e => {

      if (['1', '2', '3', '4'].includes(e.key)) {

        const r = cfg.rounds[Number(e.key) - 1];

        if (r) {

          show(r.number, r.variants[0].id);
        }

      } else if (
        ['a', 'b', 'c'].includes(e.key.toLowerCase())
      ) {

        show(
          state.round,
          e.key.toUpperCase()
        );

      } else if (e.key.toLowerCase() === 'p') {

        goView('P1');

      } else if (e.key.toLowerCase() === 'v') {

        goView('P2');

      }

    });
  }

  if (scene.hasLoaded) {

    init();

  } else {

    scene.addEventListener(
      'loaded',
      init,
      { once: true }
    );
  }

})();
