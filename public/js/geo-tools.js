/* Atelier de géométrie interactive (Équerre & Règle) — 100 % SVG + JS natif, PRISME */

import { hapticError, hapticSuccess, hapticTap } from './haptics.js?v=20261206-1';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LEG_LONG = 132;
const LEG_SHORT = 92;
const HANDLE_OFFSET = 22;

const ANGLE_TOLERANCE_DEG = 1.05;
const VERTEX_LINE_TOLERANCE = 2.5;
const POINT_LINE_TOLERANCE = 2.5;

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== null && v !== undefined) {
      el.setAttribute(k, String(v));
    }
  });
  return el;
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

function normAngle360(deg) {
  return ((deg % 360) + 360) % 360;
}

function angleDiffMod180(a, b) {
  let diff = ((a - b) % 180 + 180) % 180;
  if (diff > 90) diff = 180 - diff;
  return diff;
}

function distToInfiniteLine(pt, linePt, unitDir) {
  return Math.abs((pt.x - linePt.x) * -unitDir.y + (pt.y - linePt.y) * unitDir.x);
}

function projOnDir(pt, origin, unitDir) {
  return (pt.x - origin.x) * unitDir.x + (pt.y - origin.y) * unitDir.y;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Calcule les deux extrémités d'une droite infinie passant par `pt` de direction `u`
 * coupant le rectangle [pad, w - pad] × [pad, h - pad].
 */
function clipLineToBox(pt, u, w, h, pad = 10) {
  const candidates = [];
  const xMin = pad;
  const xMax = w - pad;
  const yMin = pad;
  const yMax = h - pad;

  if (Math.abs(u.x) > 1e-6) {
    for (const bx of [xMin, xMax]) {
      const t = (bx - pt.x) / u.x;
      const y = pt.y + t * u.y;
      if (y >= yMin - 1e-4 && y <= yMax + 1e-4) {
        candidates.push({ x: bx, y: clamp(y, yMin, yMax), t });
      }
    }
  }
  if (Math.abs(u.y) > 1e-6) {
    for (const by of [yMin, yMax]) {
      const t = (by - pt.y) / u.y;
      const x = pt.x + t * u.x;
      if (x >= xMin - 1e-4 && x <= xMax + 1e-4) {
        candidates.push({ x: clamp(x, xMin, xMax), y: by, t });
      }
    }
  }

  if (candidates.length < 2) {
    return {
      x1: pt.x - u.x * 200,
      y1: pt.y - u.y * 200,
      x2: pt.x + u.x * 200,
      y2: pt.y + u.y * 200,
    };
  }

  candidates.sort((a, b) => a.t - b.t);
  const first = candidates[0];
  const last = candidates[candidates.length - 1];
  return { x1: first.x, y1: first.y, x2: last.x, y2: last.y };
}

/**
 * Attache un comportement appui simple + maintien appuyé (rotation / translation fine)
 * sans zoom double-tap sur iOS Safari.
 */
function bindRepeatButton(btn, onStep) {
  let holdTimer = null;
  let repeatInterval = null;
  let activePid = null;

  const stop = () => {
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (repeatInterval) {
      window.clearInterval(repeatInterval);
      repeatInterval = null;
    }
    if (activePid !== null) {
      try {
        btn.releasePointerCapture(activePid);
      } catch {
        // Ignore
      }
      activePid = null;
    }
  };

  btn.addEventListener('dblclick', (e) => e.preventDefault());

  btn.addEventListener('pointerdown', (e) => {
    if (btn.disabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    activePid = e.pointerId;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    hapticTap();
    onStep();
    holdTimer = window.setTimeout(() => {
      repeatInterval = window.setInterval(() => {
        if (btn.disabled) {
          stop();
          return;
        }
        onStep();
      }, 65);
    }, 340);
  });

  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('lostpointercapture', stop);

  // Accessibilité clavier (Entrée / Espace)
  btn.addEventListener('keydown', (e) => {
    if (btn.disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      hapticTap();
      onStep();
    }
  });

  return stop;
}

/**
 * Construit le SVG de l'équerre semi-transparente avec graduations, repère d'angle droit
 * et poignée de rotation circulaire déportée à l'extérieur.
 */
function buildSetSquareSvg() {
  const rootG = svgEl('g', { class: 'geo-setsquare' });
  const shapeG = svgEl('g', { class: 'geo-setsquare-shape' });

  // Corps triangulaire rectangle (sommet en (0, 0), grand côté (L1, 0), petit côté (0, -L2))
  // Avec découpe intérieure triangulaire (fill-rule: evenodd) pour voir la figure à travers
  const outer = `M 0 0 L ${LEG_LONG} 0 L 0 ${-LEG_SHORT} Z`;
  const inner = `M 19 -14 L 91 -14 L 19 -62 Z`;
  const bodyPath = svgEl('path', {
    class: 'geo-setsquare-body',
    d: `${outer} ${inner}`,
    'fill-rule': 'evenodd',
  });
  shapeG.appendChild(bodyPath);

  // Surlignage subtil des deux côtés de l'angle droit (bords utiles)
  shapeG.appendChild(
    svgEl('polyline', {
      class: 'geo-setsquare-right-edges',
      points: `0,${-LEG_SHORT} 0,0 ${LEG_LONG},0`,
      fill: 'none',
    })
  );

  // Petit repère d'angle droit au sommet (0, 0)
  shapeG.appendChild(
    svgEl('polyline', {
      class: 'geo-setsquare-corner',
      points: '0,-9 9,-9 9,0',
      fill: 'none',
    })
  );

  // Point discret marquant le sommet de l'angle droit
  shapeG.appendChild(
    svgEl('circle', {
      class: 'geo-setsquare-vertex',
      cx: 0,
      cy: 0,
      r: 2.8,
    })
  );

  // Graduations fines le long du grand côté
  for (let x = 10; x <= LEG_LONG - 12; x += 10) {
    const isMajor = x % 20 === 0;
    shapeG.appendChild(
      svgEl('line', {
        class: isMajor ? 'geo-setsquare-tick is-major' : 'geo-setsquare-tick',
        x1: x,
        y1: 0,
        x2: x,
        y2: isMajor ? -7.5 : -4.5,
      })
    );
  }

  // Poignée circulaire bleue déportée à l'extérieur (ne masque ni le sommet ni le point A)
  const handleG = svgEl('g', { class: 'geo-rotate-handle' });
  const hx = LEG_LONG + HANDLE_OFFSET;

  handleG.appendChild(
    svgEl('line', {
      class: 'geo-rotate-stem',
      x1: LEG_LONG,
      y1: 0,
      x2: hx - 11,
      y2: 0,
    })
  );
  // Zone tactile élargie invisible (confort doigt iPhone)
  handleG.appendChild(
    svgEl('circle', {
      class: 'geo-rotate-hit',
      cx: hx,
      cy: 0,
      r: 22,
    })
  );
  handleG.appendChild(
    svgEl('circle', {
      class: 'geo-rotate-knob',
      cx: hx,
      cy: 0,
      r: 11.5,
    })
  );
  // Petite icône de rotation à l'intérieur de la poignée
  handleG.appendChild(
    svgEl('path', {
      class: 'geo-rotate-icon',
      d: `M ${hx - 4} -2.5 A 4.8 4.8 0 1 1 ${hx - 2.5} 4.2 M ${hx - 4.2} -5.2 L ${hx - 4.2} -2.1 L ${hx - 1.2} -2.1`,
      fill: 'none',
    })
  );

  rootG.append(shapeG, handleG);
  return { rootG, shapeG, handleG };
}

/**
 * Construit une règle graduée semi-transparente pour le mode « parallèle ».
 * Origine locale en (0, 0) sur son bord utile (axe +X), corps de largeur 24 vers +Y ou -Y.
 */
function buildRulerSvg(length, sideSign) {
  const g = svgEl('g', { class: 'geo-ruler' });
  const w = 24;
  const yTop = sideSign > 0 ? 0 : -w;

  g.appendChild(
    svgEl('rect', {
      class: 'geo-ruler-body',
      x: 0,
      y: yTop,
      width: length,
      height: w,
      rx: 3,
      ry: 3,
    })
  );

  // Bord de guidage (rail de glissement)
  g.appendChild(
    svgEl('line', {
      class: 'geo-ruler-edge',
      x1: 0,
      y1: 0,
      x2: length,
      y2: 0,
    })
  );

  for (let x = 10; x <= length - 10; x += 10) {
    const isMajor = x % 20 === 0;
    const tickLen = isMajor ? 8 : 4.5;
    g.appendChild(
      svgEl('line', {
        class: isMajor ? 'geo-ruler-tick is-major' : 'geo-ruler-tick',
        x1: x,
        y1: 0,
        x2: x,
        y2: sideSign > 0 ? tickLen : -tickLen,
      })
    );
  }

  return g;
}

/**
 * Calcule la scène de base commune : grille légère, droite (d), point A et calques de résultat.
 */
function buildBaseScene(scene) {
  const width = Number(scene?.width || 360);
  const height = Number(scene?.height || 260);
  const d = scene?.droite || { x1: 30, y1: 190, x2: 330, y2: 190, label: '(d)' };
  const pt = scene?.point || { x: 180, y: 80, label: 'A' };

  const dx = d.x2 - d.x1;
  const dy = d.y2 - d.y1;
  const dLen = Math.hypot(dx, dy) || 1;
  const ud = { x: dx / dLen, y: dy / dLen };
  const nd = { x: -ud.y, y: ud.x };
  const dAngleDeg = radToDeg(Math.atan2(ud.y, ud.x));

  const svg = svgEl('svg', {
    class: 'geo-tool-svg',
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'xMidYMid meet',
  });

  // 1. Fond discret façon feuille de brouillon géométrique
  const gridG = svgEl('g', { class: 'geo-tool-grid', 'aria-hidden': 'true' });
  for (let gx = 20; gx < width; gx += 20) {
    for (let gy = 20; gy < height; gy += 20) {
      gridG.appendChild(svgEl('circle', { cx: gx, cy: gy, r: 0.9 }));
    }
  }
  svg.appendChild(gridG);

  // 2. Calque de tracé résultat (sous les instruments ou au-dessus de la droite)
  const resultLayer = svgEl('g', { class: 'geo-result-layer' });
  svg.appendChild(resultLayer);

  // 3. Droite donnée (d)
  const givenG = svgEl('g', { class: 'geo-given-layer' });
  const clippedD = clipLineToBox({ x: d.x1, y: d.y1 }, ud, width, height, 12);
  givenG.appendChild(
    svgEl('line', {
      class: 'geo-given-line',
      x1: clippedD.x1.toFixed(1),
      y1: clippedD.y1.toFixed(1),
      x2: clippedD.x2.toFixed(1),
      y2: clippedD.y2.toFixed(1),
    })
  );

  // Étiquette (d) placée proprement près d'une extrémité de la droite
  const labelAnchorX = clamp(d.x2 - ud.x * 16 + nd.x * 14, 24, width - 24);
  const labelAnchorY = clamp(d.y2 - ud.y * 16 + nd.y * 14, 20, height - 14);
  const dLabelEl = svgEl('text', {
    class: 'geo-given-label',
    x: labelAnchorX.toFixed(1),
    y: labelAnchorY.toFixed(1),
    'text-anchor': 'middle',
  });
  dLabelEl.textContent = d.label || '(d)';
  givenG.appendChild(dLabelEl);

  // Point cible A (croix de géométrie collège + halo discret)
  const ptG = svgEl('g', { class: 'geo-target-point' });
  ptG.appendChild(svgEl('circle', { class: 'geo-point-halo', cx: pt.x, cy: pt.y, r: 9 }));
  ptG.appendChild(
    svgEl('line', { class: 'geo-point-cross', x1: pt.x - 4.5, y1: pt.y - 4.5, x2: pt.x + 4.5, y2: pt.y + 4.5 })
  );
  ptG.appendChild(
    svgEl('line', { class: 'geo-point-cross', x1: pt.x + 4.5, y1: pt.y - 4.5, x2: pt.x - 4.5, y2: pt.y + 4.5 })
  );

  // Étiquette du point décalée en diagonale (hors de (d) et hors de la perpendiculaire/parallèle)
  const signedSide = (pt.x - d.x1) * nd.x + (pt.y - d.y1) * nd.y;
  const offSign = signedSide >= 0 ? 1 : -1;
  const ptLblX = clamp(pt.x + nd.x * 14 * offSign + ud.x * 12, 16, width - 16);
  const ptLblY = clamp(pt.y + nd.y * 14 * offSign + ud.y * 12 - 3, 18, height - 14);
  const ptLabelEl = svgEl('text', {
    class: 'geo-point-label',
    x: ptLblX.toFixed(1),
    y: ptLblY.toFixed(1),
    'text-anchor': 'middle',
  });
  ptLabelEl.textContent = pt.label || 'A';
  ptG.appendChild(ptLabelEl);
  givenG.appendChild(ptG);

  svg.appendChild(givenG);

  // 4. Calque des instruments (règle + équerre)
  const rulerLayer = svgEl('g', { class: 'geo-ruler-layer' });
  const toolLayer = svgEl('g', { class: 'geo-tool-layer' });
  svg.append(rulerLayer, toolLayer);

  return {
    svg,
    width,
    height,
    d,
    pt,
    ud,
    nd,
    dAngleDeg,
    resultLayer,
    rulerLayer,
    toolLayer,
  };
}

/**
 * Calcule les vecteurs unitaires des deux côtés de l'angle droit de l'équerre.
 */
function getSetSquareLegs(angleDeg, flipped) {
  const rad = degToRad(angleDeg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    { id: 'long', u: { x: c, y: s }, L: LEG_LONG },
    { id: 'short', u: { x: flipped * s, y: -flipped * c }, L: LEG_SHORT },
  ];
}

/**
 * Dessine une droite animée (ou pointillée verte en cas d'erreur) + éventuel carré d'angle droit.
 */
function drawConstructedLine({ resultLayer, pt, dir, width, height, dashed = false, rightAngleAt = null, dDir = null }) {
  const seg = clipLineToBox(pt, dir, width, height, 10);
  const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
  const line = svgEl('line', {
    class: dashed ? 'geo-expected-line' : 'geo-drawn-line',
    x1: seg.x1.toFixed(1),
    y1: seg.y1.toFixed(1),
    x2: seg.x2.toFixed(1),
    y2: seg.y2.toFixed(1),
  });
  if (!dashed) {
    line.style.setProperty('--line-len', String(Math.ceil(len)));
  }
  resultLayer.appendChild(line);

  if (rightAngleAt && dDir) {
    const s = 11;
    // Oriente le petit carré vers le point A (ou côté positif de dir)
    const toA = { x: pt.x - rightAngleAt.x, y: pt.y - rightAngleAt.y };
    const dirSign = toA.x * dir.x + toA.y * dir.y >= 0 ? 1 : -1;
    const p1 = { x: rightAngleAt.x + dDir.x * s, y: rightAngleAt.y + dDir.y * s };
    const p2 = { x: p1.x + dir.x * s * dirSign, y: p1.y + dir.y * s * dirSign };
    const p3 = { x: rightAngleAt.x + dir.x * s * dirSign, y: rightAngleAt.y + dir.y * s * dirSign };
    resultLayer.appendChild(
      svgEl('polyline', {
        class: dashed ? 'geo-right-angle is-expected' : 'geo-right-angle',
        points: `${p1.x.toFixed(1)},${p1.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)} ${p3.x.toFixed(1)},${p3.y.toFixed(1)}`,
        fill: 'none',
      })
    );
  }
}

/**
 * Calcule une position de départ propre et décalée (ni déjà alignée, ni hors cadre).
 */
function computeInitialPose(base) {
  const { width, height, dAngleDeg } = base;
  const startAngle = normAngle360(dAngleDeg + 23);
  return {
    vx: Math.round(width * 0.34),
    vy: Math.round(height * 0.62),
    angleDeg: startAngle,
    flipped: 1,
  };
}

/* ============================================================================
 * MODE 1 : PERPENDICULAIRE (Équerre seule)
 * ============================================================================ */

function createPerpendicularMode({ scene, onStateChange }) {
  const base = buildBaseScene(scene);
  const { svg, width, height, d, pt, ud, nd, dAngleDeg, resultLayer, toolLayer } = base;
  const setSquare = buildSetSquareSvg();
  toolLayer.appendChild(setSquare.rootG);

  const initial = computeInitialPose(base);
  let vx = initial.vx;
  let vy = initial.vy;
  let angleDeg = initial.angleDeg;
  let flipped = initial.flipped;
  let hasInteracted = false;
  let locked = false;

  let dragMode = null; // 'move' | 'rotate'
  let activePid = null;
  let startPointerSvg = null;
  let startVx = 0;
  let startVy = 0;
  let startAngle = 0;
  let startPointerAngle = 0;

  const root = document.createElement('div');
  root.className = 'geo-tool-exercise';

  const stage = document.createElement('div');
  stage.className = 'geo-tool-stage';
  stage.appendChild(svg);

  const statusBar = document.createElement('div');
  statusBar.className = 'geo-tool-status';
  statusBar.textContent = `Glisse l'équerre et utilise la poignée bleue pour aligner l'angle droit sur ${d.label || '(d)'} et ${pt.label || 'A'}.`;

  const toolbar = document.createElement('div');
  toolbar.className = 'geo-tool-bar';

  const rotMinusBtn = document.createElement('button');
  rotMinusBtn.type = 'button';
  rotMinusBtn.className = 'geo-tool-btn';
  rotMinusBtn.dataset.geoAction = 'rot-minus';
  rotMinusBtn.textContent = '−1°';
  rotMinusBtn.setAttribute('aria-label', "Tourner l'équerre de 1 degré dans le sens antihoraire");

  const rotPlusBtn = document.createElement('button');
  rotPlusBtn.type = 'button';
  rotPlusBtn.className = 'geo-tool-btn';
  rotPlusBtn.dataset.geoAction = 'rot-plus';
  rotPlusBtn.textContent = '+1°';
  rotPlusBtn.setAttribute('aria-label', "Tourner l'équerre de 1 degré dans le sens horaire");

  const flipBtn = document.createElement('button');
  flipBtn.type = 'button';
  flipBtn.className = 'geo-tool-btn';
  flipBtn.dataset.geoAction = 'flip';
  flipBtn.textContent = 'Retourner';

  const centerBtn = document.createElement('button');
  centerBtn.type = 'button';
  centerBtn.className = 'geo-tool-btn';
  centerBtn.dataset.geoAction = 'center';
  centerBtn.textContent = 'Recentrer';

  toolbar.append(rotMinusBtn, rotPlusBtn, flipBtn, centerBtn);
  root.append(stage, statusBar, toolbar);

  function toSvgCoords(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: width / 2, y: height / 2 };
    return {
      x: ((clientX - rect.left) / rect.width) * width,
      y: ((clientY - rect.top) / rect.height) * height,
    };
  }

  function applyPose() {
    vx = clamp(vx, -20, width + 20);
    vy = clamp(vy, -20, height + 20);
    setSquare.rootG.setAttribute('transform', `translate(${vx.toFixed(2)}, ${vy.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`);
    setSquare.shapeG.setAttribute('transform', `scale(1, ${flipped})`);
  }

  function markInteracted() {
    if (!hasInteracted) {
      hasInteracted = true;
      if (typeof onStateChange === 'function') onStateChange();
    }
  }

  // Drag / Rotate sur le SVG
  setSquare.handleG.addEventListener('pointerdown', (e) => {
    if (locked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    dragMode = 'rotate';
    activePid = e.pointerId;
    startAngle = angleDeg;
    const p = toSvgCoords(e.clientX, e.clientY);
    startPointerAngle = radToDeg(Math.atan2(p.y - vy, p.x - vx));
    stage.classList.add('is-dragging');
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    markInteracted();
  });

  setSquare.shapeG.addEventListener('pointerdown', (e) => {
    if (locked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    dragMode = 'move';
    activePid = e.pointerId;
    startPointerSvg = toSvgCoords(e.clientX, e.clientY);
    startVx = vx;
    startVy = vy;
    stage.classList.add('is-dragging');
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    markInteracted();
  });

  svg.addEventListener('pointermove', (e) => {
    if (locked || !dragMode || e.pointerId !== activePid) return;
    e.preventDefault();
    const p = toSvgCoords(e.clientX, e.clientY);
    if (dragMode === 'move') {
      vx = startVx + (p.x - startPointerSvg.x);
      vy = startVy + (p.y - startPointerSvg.y);
    } else if (dragMode === 'rotate') {
      const curAngle = radToDeg(Math.atan2(p.y - vy, p.x - vx));
      angleDeg = normAngle360(startAngle + (curAngle - startPointerAngle));
    }
    applyPose();
  });

  function stopDrag(e) {
    if (!dragMode) return;
    if (e && e.pointerId !== activePid) return;
    try {
      svg.releasePointerCapture(activePid);
    } catch {
      // Ignore
    }
    dragMode = null;
    activePid = null;
    stage.classList.remove('is-dragging');
  }

  svg.addEventListener('pointerup', stopDrag);
  svg.addEventListener('pointercancel', stopDrag);

  const stopRotMinus = bindRepeatButton(rotMinusBtn, () => {
    if (locked) return;
    angleDeg = normAngle360(angleDeg - 1);
    applyPose();
    markInteracted();
  });

  const stopRotPlus = bindRepeatButton(rotPlusBtn, () => {
    if (locked) return;
    angleDeg = normAngle360(angleDeg + 1);
    applyPose();
    markInteracted();
  });

  flipBtn.addEventListener('click', () => {
    if (locked) return;
    hapticTap();
    flipped = -flipped;
    applyPose();
    markInteracted();
  });

  centerBtn.addEventListener('click', () => {
    if (locked) return;
    hapticTap();
    vx = Math.round(width * 0.5);
    vy = Math.round(height * 0.56);
    applyPose();
    markInteracted();
  });

  function evaluatePlacement() {
    const V = { x: vx, y: vy };
    const [leg1, leg2] = getSetSquareLegs(angleDeg, flipped);
    const pairs = [
      { onD: leg1, onA: leg2 },
      { onD: leg2, onA: leg1 },
    ];

    const vDistD = distToInfiniteLine(V, { x: d.x1, y: d.y1 }, ud);
    const dLabel = d.label || '(d)';
    const aLabel = pt.label || 'A';

    let bestAttempt = null;

    for (const pair of pairs) {
      const legDAngle = radToDeg(Math.atan2(pair.onD.u.y, pair.onD.u.x));
      const angErr = angleDiffMod180(legDAngle, dAngleDeg);
      const aDist = distToInfiniteLine(pt, V, pair.onA.u);
      const aProj = projOnDir(pt, V, pair.onA.u);

      const angOk = angErr <= ANGLE_TOLERANCE_DEG;
      const posDOk = vDistD <= VERTEX_LINE_TOLERANCE;
      const aLineOk = aDist <= POINT_LINE_TOLERANCE;
      const aSpanOk = aProj >= -POINT_LINE_TOLERANCE && aProj <= pair.onA.L + POINT_LINE_TOLERANCE;

      if (angOk && posDOk && aLineOk && aSpanOk) {
        return {
          isCorrect: true,
          summaryGiven: `Perpendiculaire à ${dLabel} passant par ${aLabel}`,
          detailMessage: `Bravo ! Un côté de l'angle droit est bien posé sur ${dLabel} et l'autre passe par ${aLabel}.`,
        };
      }

      if (!bestAttempt || angErr < bestAttempt.angErr) {
        bestAttempt = {
          angErr,
          vDistD,
          aDist,
          aProj,
          legLen: pair.onA.L,
          angOk,
          posDOk,
          aLineOk,
          aSpanOk,
        };
      }
    }

    let detailMessage;
    if (!bestAttempt.posDOk) {
      detailMessage = `Un côté de l'angle droit doit être posé contre la droite ${dLabel}.`;
    } else if (!bestAttempt.angOk) {
      detailMessage = `L'équerre est légèrement de travers par rapport à ${dLabel}.`;
    } else if (bestAttempt.aLineOk && bestAttempt.aProj > bestAttempt.legLen + POINT_LINE_TOLERANCE) {
      detailMessage = `Ce côté de l'équerre est trop court pour atteindre le point ${aLabel} : pose le petit côté contre ${dLabel} afin d'utiliser le grand côté jusqu'à ${aLabel}.`;
    } else {
      detailMessage = `L'autre côté de l'angle droit ne passe pas par le point ${aLabel}.`;
    }

    return {
      isCorrect: false,
      summaryGiven: 'Positionnement imprécis',
      detailMessage,
    };
  }

  function lock(evaluation) {
    locked = true;
    stopDrag();
    stopRotMinus();
    stopRotPlus();
    root.classList.add('is-locked');
    stage.classList.add('is-locked');
    [rotMinusBtn, rotPlusBtn, flipBtn, centerBtn].forEach((b) => {
      b.disabled = true;
    });
    setSquare.handleG.setAttribute('visibility', 'hidden');

    // Pied H de la perpendiculaire issue de A sur (d)
    const projH = projOnDir(pt, { x: d.x1, y: d.y1 }, ud);
    const H = { x: d.x1 + projH * ud.x, y: d.y1 + projH * ud.y };

    if (evaluation.isCorrect) {
      drawConstructedLine({
        resultLayer,
        pt,
        dir: nd,
        width,
        height,
        dashed: false,
        rightAngleAt: H,
        dDir: ud,
      });
      statusBar.textContent = evaluation.detailMessage;
      statusBar.classList.add('is-correct');
    } else {
      drawConstructedLine({
        resultLayer,
        pt,
        dir: nd,
        width,
        height,
        dashed: true,
        rightAngleAt: H,
        dDir: ud,
      });
      statusBar.textContent = evaluation.detailMessage;
      statusBar.classList.add('is-wrong');
    }
  }

  applyPose();

  return {
    element: root,
    getActionState: () => ({
      label: 'Valider',
      disabled: !hasInteracted || locked,
      kind: 'validate',
    }),
    handlePrimaryAction: () => {
      if (locked || !hasInteracted) return { consumed: true };
      return { consumed: false, evaluation: evaluatePlacement() };
    },
    lock,
  };
}

/* ============================================================================
 * MODE 2 : PARALLÈLE (Équerre + Règle en 2 étapes guidées)
 * ============================================================================ */

function createParallelMode({ scene, onStateChange }) {
  const base = buildBaseScene(scene);
  const { svg, width, height, d, pt, ud, nd, dAngleDeg, resultLayer, rulerLayer, toolLayer } = base;
  const setSquare = buildSetSquareSvg();
  toolLayer.appendChild(setSquare.rootG);

  const initial = computeInitialPose(base);
  let vx = initial.vx;
  let vy = initial.vy;
  let angleDeg = initial.angleDeg;
  let flipped = initial.flipped;

  let step = 1; // 1 = poser l'équerre sur (d) | 2 = glisser le long de la règle jusqu'à A
  let hasInteracted = false;
  let locked = false;

  // Données de rail pour l'étape 2
  let railOrigin = null; // { x, y } sommet verrouillé sur (d)
  let railDir = null; // vecteur unitaire ⊥ (d) orienté vers A
  let edgeParallelDir = null; // vecteur unitaire ∥ (d) (le bord utile de l'équerre)
  let edgeParallelLen = LEG_LONG;
  let slideT = 0;
  let slideMin = -80;
  let slideMax = 180;
  let targetSlideT = 0;

  let dragMode = null; // 'move' | 'rotate' | 'slide'
  let activePid = null;
  let startPointerSvg = null;
  let startVx = 0;
  let startVy = 0;
  let startAngle = 0;
  let startPointerAngle = 0;
  let startSlideT = 0;

  const dLabel = d.label || '(d)';
  const aLabel = pt.label || 'A';

  const root = document.createElement('div');
  root.className = 'geo-tool-exercise';

  // Indicateur d'étape 1 / 2 → 2 / 2 au-dessus de la figure
  const stepBanner = document.createElement('div');
  stepBanner.className = 'geo-step-banner';
  const stepPill = document.createElement('span');
  stepPill.className = 'geo-step-pill';
  const stepText = document.createElement('span');
  stepText.className = 'geo-step-text';
  stepBanner.append(stepPill, stepText);

  const stage = document.createElement('div');
  stage.className = 'geo-tool-stage';
  stage.appendChild(svg);

  const statusBar = document.createElement('div');
  statusBar.className = 'geo-tool-status';

  const toolbar = document.createElement('div');
  toolbar.className = 'geo-tool-bar';

  // Boutons Étape 1
  const rotMinusBtn = document.createElement('button');
  rotMinusBtn.type = 'button';
  rotMinusBtn.className = 'geo-tool-btn';
  rotMinusBtn.dataset.geoAction = 'rot-minus';
  rotMinusBtn.textContent = '−1°';

  const rotPlusBtn = document.createElement('button');
  rotPlusBtn.type = 'button';
  rotPlusBtn.className = 'geo-tool-btn';
  rotPlusBtn.dataset.geoAction = 'rot-plus';
  rotPlusBtn.textContent = '+1°';

  const flipBtn = document.createElement('button');
  flipBtn.type = 'button';
  flipBtn.className = 'geo-tool-btn';
  flipBtn.dataset.geoAction = 'flip';
  flipBtn.textContent = 'Retourner';

  const centerBtn = document.createElement('button');
  centerBtn.type = 'button';
  centerBtn.className = 'geo-tool-btn';
  centerBtn.dataset.geoAction = 'center';
  centerBtn.textContent = 'Recentrer';

  // Boutons Étape 2
  const slideMinusBtn = document.createElement('button');
  slideMinusBtn.type = 'button';
  slideMinusBtn.className = 'geo-tool-btn';
  slideMinusBtn.dataset.geoAction = 'slide-minus';
  slideMinusBtn.textContent = '◀ −2 px';

  const slidePlusBtn = document.createElement('button');
  slidePlusBtn.type = 'button';
  slidePlusBtn.className = 'geo-tool-btn';
  slidePlusBtn.dataset.geoAction = 'slide-plus';
  slidePlusBtn.textContent = '+2 px ▶';

  const backStepBtn = document.createElement('button');
  backStepBtn.type = 'button';
  backStepBtn.className = 'geo-tool-btn';
  backStepBtn.dataset.geoAction = 'repose';
  backStepBtn.textContent = "← Reposer l'équerre";

  root.append(stepBanner, stage, statusBar, toolbar);

  function toSvgCoords(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: width / 2, y: height / 2 };
    return {
      x: ((clientX - rect.left) / rect.width) * width,
      y: ((clientY - rect.top) / rect.height) * height,
    };
  }

  function applyPose() {
    vx = clamp(vx, -24, width + 24);
    vy = clamp(vy, -24, height + 24);
    setSquare.rootG.setAttribute('transform', `translate(${vx.toFixed(2)}, ${vy.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`);
    setSquare.shapeG.setAttribute('transform', `scale(1, ${flipped})`);
  }

  function syncStepUI() {
    statusBar.classList.remove('is-warn');
    if (step === 1) {
      stepPill.textContent = '1 / 2';
      stepText.textContent = `Pose un côté de l'angle droit contre ${dLabel}`;
      statusBar.textContent = `Aligne l'équerre sur ${dLabel}, puis clique sur « Poser la règle ».`;
      setSquare.handleG.setAttribute('visibility', locked ? 'hidden' : 'visible');
      rulerLayer.replaceChildren();
      toolbar.replaceChildren(rotMinusBtn, rotPlusBtn, flipBtn, centerBtn);
    } else {
      stepPill.textContent = '2 / 2';
      stepText.textContent = `Fais glisser l'équerre le long de la règle jusqu'à ${aLabel}`;
      statusBar.textContent = `La règle est verrouillée : fais glisser l'équerre jusqu'au point ${aLabel}.`;
      setSquare.handleG.setAttribute('visibility', 'hidden');
      toolbar.replaceChildren(slideMinusBtn, slidePlusBtn, backStepBtn);
    }
    if (typeof onStateChange === 'function') onStateChange();
  }

  function markInteracted() {
    if (!hasInteracted) {
      hasInteracted = true;
      if (typeof onStateChange === 'function') onStateChange();
    }
  }

  // Pointer Events (étape 1 = libre ; étape 2 = glissement 1D sur le rail de la règle)
  setSquare.handleG.addEventListener('pointerdown', (e) => {
    if (locked || step !== 1) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    dragMode = 'rotate';
    activePid = e.pointerId;
    startAngle = angleDeg;
    const p = toSvgCoords(e.clientX, e.clientY);
    startPointerAngle = radToDeg(Math.atan2(p.y - vy, p.x - vx));
    stage.classList.add('is-dragging');
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    markInteracted();
  });

  setSquare.shapeG.addEventListener('pointerdown', (e) => {
    if (locked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    activePid = e.pointerId;
    startPointerSvg = toSvgCoords(e.clientX, e.clientY);
    if (step === 1) {
      dragMode = 'move';
      startVx = vx;
      startVy = vy;
    } else {
      dragMode = 'slide';
      startSlideT = slideT;
    }
    stage.classList.add('is-dragging');
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    markInteracted();
  });

  svg.addEventListener('pointermove', (e) => {
    if (locked || !dragMode || e.pointerId !== activePid) return;
    e.preventDefault();
    const p = toSvgCoords(e.clientX, e.clientY);
    if (dragMode === 'move') {
      vx = startVx + (p.x - startPointerSvg.x);
      vy = startVy + (p.y - startPointerSvg.y);
      applyPose();
    } else if (dragMode === 'rotate') {
      const curAngle = radToDeg(Math.atan2(p.y - vy, p.x - vx));
      angleDeg = normAngle360(startAngle + (curAngle - startPointerAngle));
      applyPose();
    } else if (dragMode === 'slide' && railOrigin && railDir) {
      const delta = (p.x - startPointerSvg.x) * railDir.x + (p.y - startPointerSvg.y) * railDir.y;
      slideT = clamp(startSlideT + delta, slideMin, slideMax);
      vx = railOrigin.x + slideT * railDir.x;
      vy = railOrigin.y + slideT * railDir.y;
      applyPose();
    }
  });

  function stopDrag(e) {
    if (!dragMode) return;
    if (e && e.pointerId !== activePid) return;
    try {
      svg.releasePointerCapture(activePid);
    } catch {
      // Ignore
    }
    dragMode = null;
    activePid = null;
    stage.classList.remove('is-dragging');
  }

  svg.addEventListener('pointerup', stopDrag);
  svg.addEventListener('pointercancel', stopDrag);

  const stopRotMinus = bindRepeatButton(rotMinusBtn, () => {
    if (locked || step !== 1) return;
    angleDeg = normAngle360(angleDeg - 1);
    applyPose();
    markInteracted();
  });

  const stopRotPlus = bindRepeatButton(rotPlusBtn, () => {
    if (locked || step !== 1) return;
    angleDeg = normAngle360(angleDeg + 1);
    applyPose();
    markInteracted();
  });

  flipBtn.addEventListener('click', () => {
    if (locked || step !== 1) return;
    hapticTap();
    flipped = -flipped;
    applyPose();
    markInteracted();
  });

  centerBtn.addEventListener('click', () => {
    if (locked || step !== 1) return;
    hapticTap();
    vx = Math.round(width * 0.5);
    vy = Math.round(height * 0.56);
    applyPose();
    markInteracted();
  });

  const stopSlideMinus = bindRepeatButton(slideMinusBtn, () => {
    if (locked || step !== 2 || !railOrigin || !railDir) return;
    slideT = clamp(slideT - 2, slideMin, slideMax);
    vx = railOrigin.x + slideT * railDir.x;
    vy = railOrigin.y + slideT * railDir.y;
    applyPose();
  });

  const stopSlidePlus = bindRepeatButton(slidePlusBtn, () => {
    if (locked || step !== 2 || !railOrigin || !railDir) return;
    slideT = clamp(slideT + 2, slideMin, slideMax);
    vx = railOrigin.x + slideT * railDir.x;
    vy = railOrigin.y + slideT * railDir.y;
    applyPose();
  });

  backStepBtn.addEventListener('click', () => {
    if (locked || step !== 2) return;
    hapticTap();
    step = 1;
    syncStepUI();
  });

  /**
   * Tente de passer de l'étape 1 à l'étape 2 en verrouillant la règle contre l'autre côté de l'angle droit.
   */
  function tryLockRuler() {
    const V = { x: vx, y: vy };
    const [leg1, leg2] = getSetSquareLegs(angleDeg, flipped);
    const vDistD = distToInfiniteLine(V, { x: d.x1, y: d.y1 }, ud);

    const candidates = [
      { onD: leg1, rail: leg2 },
      { onD: leg2, rail: leg1 },
    ];

    let matched = null;
    let minAngErr = Infinity;

    for (const cand of candidates) {
      const legAng = radToDeg(Math.atan2(cand.onD.u.y, cand.onD.u.x));
      const angErr = angleDiffMod180(legAng, dAngleDeg);
      if (angErr < minAngErr) minAngErr = angErr;
      if (angErr <= ANGLE_TOLERANCE_DEG && vDistD <= VERTEX_LINE_TOLERANCE) {
        matched = cand;
        break;
      }
    }

    if (!matched) {
      hapticError();
      statusBar.classList.add('is-warn');
      if (vDistD > VERTEX_LINE_TOLERANCE) {
        statusBar.textContent = `Pose d'abord un côté de l'angle droit directement contre la droite ${dLabel}.`;
      } else {
        statusBar.textContent = `L'équerre est encore légèrement de travers (${minAngErr.toFixed(1).replace('.', ',')}°) par rapport à ${dLabel}.`;
      }
      return;
    }

    // Calcule la position micro-aimantée sur (d) avant de vérifier l'alignement face au point cible
    const projV = projOnDir(V, { x: d.x1, y: d.y1 }, ud);
    const snapVx = d.x1 + projV * ud.x;
    const snapVy = d.y1 + projV * ud.y;
    const legDAngle = radToDeg(Math.atan2(matched.onD.u.y, matched.onD.u.x));
    let deltaAng = dAngleDeg - legDAngle;
    deltaAng = ((deltaAng + 90) % 180 + 180) % 180 - 90;
    const snapAngle = normAngle360(angleDeg + deltaAng);

    const [snapped1, snapped2] = getSetSquareLegs(snapAngle, flipped);
    const snappedOnD = matched.onD.id === 'long' ? snapped1 : snapped2;
    const snappedRail = matched.rail.id === 'long' ? snapped1 : snapped2;

    // Vérifie que l'équerre est bien placée face au point A pour pouvoir le toucher en glissant
    const projAOnEdge = projOnDir(pt, { x: snapVx, y: snapVy }, snappedOnD.u);
    if (projAOnEdge < -POINT_LINE_TOLERANCE || projAOnEdge > snappedOnD.L + POINT_LINE_TOLERANCE) {
      hapticError();
      statusBar.classList.add('is-warn');
      statusBar.textContent = `Décale l'équerre le long de ${dLabel} face au point ${aLabel} afin qu'elle puisse le toucher en glissant.`;
      return;
    }

    hapticSuccess();
    vx = snapVx;
    vy = snapVy;
    angleDeg = snapAngle;
    applyPose();

    railOrigin = { x: vx, y: vy };
    edgeParallelDir = snappedOnD.u;
    edgeParallelLen = snappedOnD.L;

    // Oriente railDir vers le point A pour que "+2 px ▶" rapproche naturellement vers A
    const rawRail = snappedRail.u;
    const projToA = projOnDir(pt, railOrigin, rawRail);
    railDir = projToA >= 0 ? rawRail : { x: -rawRail.x, y: -rawRail.y };
    targetSlideT = Math.abs(projToA);
    slideT = 0;

    // Étendue confortable du rail (couvre largement la droite (d) jusqu'au-delà de A)
    slideMin = -48;
    slideMax = Math.max(targetSlideT + 68, 150);

    // Positionne la règle graduée plaquée contre l'extérieur du côté `snappedRail`
    const rulerStartT = Math.min(-64, slideMin - 24);
    const rulerEndT = Math.max(slideMax + 72, snappedRail.L + 36);
    const rulerLen = rulerEndT - rulerStartT;
    const rulerStartPt = {
      x: railOrigin.x + rulerStartT * railDir.x,
      y: railOrigin.y + rulerStartT * railDir.y,
    };
    const rulerAngleDeg = radToDeg(Math.atan2(railDir.y, railDir.x));
    // Détermine quel côté du rail est à l'EXTÉRIEUR de l'équerre (opposé à edgeParallelDir)
    const rulerLocalY = { x: -railDir.y, y: railDir.x };
    const sideSign = rulerLocalY.x * edgeParallelDir.x + rulerLocalY.y * edgeParallelDir.y >= 0 ? -1 : 1;

    const rulerEl = buildRulerSvg(rulerLen, sideSign);
    rulerEl.setAttribute(
      'transform',
      `translate(${rulerStartPt.x.toFixed(2)}, ${rulerStartPt.y.toFixed(2)}) rotate(${rulerAngleDeg.toFixed(2)})`
    );
    rulerLayer.replaceChildren(rulerEl);

    step = 2;
    syncStepUI();
  }

  function evaluateSlide() {
    const V = { x: vx, y: vy };
    const distA = distToInfiniteLine(pt, V, edgeParallelDir || ud);
    const projA = projOnDir(pt, V, edgeParallelDir || ud);
    const spanOk = projA >= -POINT_LINE_TOLERANCE && projA <= edgeParallelLen + POINT_LINE_TOLERANCE;

    if (distA <= POINT_LINE_TOLERANCE && spanOk) {
      const nearCorner = projA < 16;
      return {
        isCorrect: true,
        summaryGiven: `Parallèle à ${dLabel} passant par ${aLabel}`,
        detailMessage: nearCorner
          ? `Bravo ! Astuce : sur papier, décale légèrement l'équerre pour que la règle ne touche pas ${aLabel}.`
          : `Bravo ! L'équerre a bien glissé le long de la règle jusqu'au point ${aLabel}.`,
        tipMessage: nearCorner
          ? `Sur papier, décale légèrement l'équerre le long de $${dLabel}$ pour que la règle ne passe pas sur le point $${aLabel}$ (et que $${aLabel}$ tombe vers le milieu du bord de l'équerre, loin de l'angle droit) : tu pourras ainsi tracer la parallèle en un seul geste !`
          : '',
      };
    }

    return {
      isCorrect: false,
      summaryGiven: 'Positionnement imprécis',
      detailMessage: spanOk
        ? `Le bord de l'équerre parallèle à ${dLabel} doit toucher l'intersection de la croix du point ${aLabel}.`
        : `L'équerre n'atteint pas le point ${aLabel} : il faut la placer face à ${aLabel} le long de ${dLabel} avant de poser la règle.`,
    };
  }

  function lock(evaluation) {
    locked = true;
    stopDrag();
    stopRotMinus();
    stopRotPlus();
    stopSlideMinus();
    stopSlidePlus();
    root.classList.add('is-locked');
    stage.classList.add('is-locked');
    [rotMinusBtn, rotPlusBtn, flipBtn, centerBtn, slideMinusBtn, slidePlusBtn, backStepBtn].forEach((b) => {
      b.disabled = true;
    });
    setSquare.handleG.setAttribute('visibility', 'hidden');

    drawConstructedLine({
      resultLayer,
      pt,
      dir: ud,
      width,
      height,
      dashed: !evaluation.isCorrect,
    });
    statusBar.textContent = evaluation.detailMessage;
    statusBar.classList.remove('is-warn');
    statusBar.classList.add(evaluation.isCorrect ? 'is-correct' : 'is-wrong');
  }

  applyPose();
  syncStepUI();

  return {
    element: root,
    getActionState: () => {
      if (locked) {
        return { label: 'Valider', disabled: true, kind: 'validate' };
      }
      if (step === 1) {
        return {
          label: 'Poser la règle',
          disabled: !hasInteracted,
          kind: 'step',
        };
      }
      return {
        label: 'Valider',
        disabled: false,
        kind: 'validate',
      };
    },
    handlePrimaryAction: () => {
      if (locked) return { consumed: true };
      if (step === 1) {
        tryLockRuler();
        return { consumed: true };
      }
      return { consumed: false, evaluation: evaluateSlide() };
    },
    lock,
  };
}

/* ============================================================================
 * REGISTRE DE MODES (extensible pour un futur mode « rapporteur »)
 * ============================================================================ */

const MODE_BUILDERS = {
  perpendiculaire: createPerpendicularMode,
  parallele: createParallelMode,
};

export function createGeoToolsExercise({ mode, scene, onStateChange } = {}) {
  const builder = MODE_BUILDERS[mode] || createPerpendicularMode;
  return builder({ scene, onStateChange });
}
