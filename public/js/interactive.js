/* Composants d'exercices interactifs natifs (SVG + JS vanilla) — PRISME */

import { hapticTap } from './haptics.js?v=20261206-1';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== null && v !== undefined) {
      el.setAttribute(k, String(v));
    }
  });
  return el;
}

/**
 * Nettoie les artefacts IEEE 754 (ex. -1.4000000000000001 -> -1.4, -0 -> 0).
 */
export function cleanDecimal(val) {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toPrecision(12));
  return Math.abs(rounded) < 1e-12 ? 0 : rounded;
}

/**
 * Formate un nombre décimal ou entier à la française (virgule, sans zéros inutiles).
 */
export function formatFrenchNumber(value, { typographicMinus = false } = {}) {
  const n = cleanDecimal(Number(value));
  if (n === 0) return '0';
  const raw = String(n).replace('.', ',');
  return typographicMinus ? raw.replace('-', '−') : raw;
}

function isMultipleOf(value, step) {
  if (!step || step <= 0) return false;
  const q = value / step;
  return Math.abs(q - Math.round(q)) < 1e-7;
}

/**
 * Génère la liste ordonnée des graduations aimantées (multiples de pasSecondaire dans [min, max]).
 */
function buildTickValues(min, max, step) {
  const values = [];
  const startIdx = Math.ceil(min / step - 1e-9);
  const endIdx = Math.floor(max / step + 1e-9);
  for (let k = startIdx; k <= endIdx; k += 1) {
    const v = cleanDecimal(k * step);
    if (v >= min - 1e-9 && v <= max + 1e-9) {
      values.push(v);
    }
  }
  return values;
}

/**
 * Crée un exercice interactif « Droite graduée » (clic, glisser Pointer Events, boutons crans, clavier).
 * IMPORTANT : tant que `lock()` n'est pas appelé, aucune valeur numérique n'est affichée sur le marqueur.
 */
export function createNumberLineExercise({ droite, onChange, onSubmit } = {}) {
  const min = Number(droite?.min ?? -5);
  const max = Number(droite?.max ?? 5);
  const pasPrincipal = Number(droite?.pasPrincipal ?? 1);
  const pasSecondaire = Number(droite?.pasSecondaire ?? pasPrincipal);
  const pointLabel = String(droite?.pointLabel || 'A').trim() || 'A';

  const ticks = buildTickValues(min, max, pasSecondaire);
  const hasExplicitLabels = Array.isArray(droite?.etiquettes) && droite.etiquettes.length > 0;
  const labelValues = hasExplicitLabels
    ? droite.etiquettes
        .map((v) => cleanDecimal(Number(v)))
        .filter((v) => Number.isFinite(v) && v >= min - 1e-9 && v <= max + 1e-9)
    : buildTickValues(min, max, pasPrincipal);

  // Géométrie du SVG (responsive, net sur ordinateur et iPhone 390px)
  const VB_W = 360;
  const VB_H = 122;
  const AXIS_Y = 74;
  const X_MIN = 26;
  const X_MAX = 326;
  const SPAN_X = X_MAX - X_MIN;

  const valToX = (v) => X_MIN + ((v - min) / (max - min)) * SPAN_X;

  let currentIndex = -1; // -1 tant que l'élève n'a pas posé le point
  let locked = false;
  let activePointerId = null;

  const root = document.createElement('div');
  root.className = 'nl-exercise';

  const stage = document.createElement('div');
  stage.className = 'nl-stage';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'application');
  stage.setAttribute(
    'aria-label',
    `Droite graduée interactive pour placer le point ${pointLabel}. Utilise le clic, le glisser ou les flèches gauche et droite.`
  );

  const svg = svgEl('svg', {
    class: 'nl-svg',
    viewBox: `0 0 ${VB_W} ${VB_H}`,
    preserveAspectRatio: 'xMidYMid meet',
  });

  // 1. Axe principal + flèche droite
  svg.appendChild(
    svgEl('line', {
      class: 'nl-axis',
      x1: 14,
      y1: AXIS_Y,
      x2: 344,
      y2: AXIS_Y,
    })
  );
  svg.appendChild(
    svgEl('polyline', {
      class: 'nl-arrow',
      points: `338,${AXIS_Y - 4.5} 345,${AXIS_Y} 338,${AXIS_Y + 4.5}`,
      fill: 'none',
    })
  );

  // 2. Graduations (principales, secondaires et origine 0)
  const ticksGroup = svgEl('g', { class: 'nl-ticks' });
  const labelSet = new Set(labelValues.map((v) => v.toFixed(6)));

  ticks.forEach((v) => {
    const x = valToX(v);
    const isZero = Math.abs(v) < 1e-9;
    const isMajor = isMultipleOf(v, pasPrincipal) || labelSet.has(v.toFixed(6));
    const halfH = isZero ? 10 : isMajor ? 7.5 : 4.5;
    const cls = isZero
      ? 'nl-tick nl-tick--zero'
      : isMajor
        ? 'nl-tick nl-tick--major'
        : 'nl-tick nl-tick--minor';

    ticksGroup.appendChild(
      svgEl('line', {
        class: cls,
        x1: x.toFixed(2),
        y1: (AXIS_Y - halfH).toFixed(2),
        x2: x.toFixed(2),
        y2: (AXIS_Y + halfH).toFixed(2),
      })
    );
  });
  svg.appendChild(ticksGroup);

  // 3. Étiquettes sous l'axe
  const labelsGroup = svgEl('g', { class: 'nl-labels' });
  labelValues.forEach((v) => {
    const x = valToX(v);
    const isZero = Math.abs(v) < 1e-9;
    const txt = svgEl('text', {
      class: isZero ? 'nl-label nl-label--zero' : 'nl-label',
      x: x.toFixed(2),
      y: AXIS_Y + 25,
      'text-anchor': 'middle',
    });
    txt.textContent = formatFrenchNumber(v, { typographicMinus: true });
    labelsGroup.appendChild(txt);
  });
  svg.appendChild(labelsGroup);

  // 4. Calque de correction (rempli uniquement après validation si faux)
  const expectedLayer = svgEl('g', { class: 'nl-marker nl-marker--expected', visibility: 'hidden' });
  const expectedStem = svgEl('line', { class: 'nl-marker-stem', x1: 0, y1: AXIS_Y - 6, x2: 0, y2: AXIS_Y - 22 });
  const expectedDot = svgEl('circle', { class: 'nl-marker-dot', cx: 0, cy: AXIS_Y, r: 5.8 });
  const expectedBadgeBg = svgEl('rect', { class: 'nl-badge-bg', rx: 6, ry: 6, height: 19 });
  const expectedBadgeText = svgEl('text', {
    class: 'nl-badge-text',
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
  });
  expectedLayer.append(expectedStem, expectedDot, expectedBadgeBg, expectedBadgeText);
  svg.appendChild(expectedLayer);

  // 5. Marqueur de l'élève (invisible tant qu'il n'a pas cliqué/glissé)
  const studentLayer = svgEl('g', { class: 'nl-marker nl-marker--student', visibility: 'hidden' });
  const studentHalo = svgEl('circle', { class: 'nl-marker-halo', cx: 0, cy: AXIS_Y, r: 12 });
  const studentStem = svgEl('line', { class: 'nl-marker-stem', x1: 0, y1: AXIS_Y - 6, x2: 0, y2: AXIS_Y - 20 });
  const studentDot = svgEl('circle', { class: 'nl-marker-dot', cx: 0, cy: AXIS_Y, r: 6.2 });
  const studentLabel = svgEl('text', {
    class: 'nl-marker-label',
    x: 0,
    y: AXIS_Y - 26,
    'text-anchor': 'middle',
  });
  studentLabel.textContent = pointLabel;
  // Badge utilisé uniquement APRÈS validation pour afficher la valeur lue
  const studentBadgeBg = svgEl('rect', {
    class: 'nl-badge-bg',
    rx: 6,
    ry: 6,
    height: 19,
    visibility: 'hidden',
  });
  const studentBadgeText = svgEl('text', {
    class: 'nl-badge-text',
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
    visibility: 'hidden',
  });
  studentLayer.append(studentHalo, studentStem, studentDot, studentLabel, studentBadgeBg, studentBadgeText);
  svg.appendChild(studentLayer);

  stage.appendChild(svg);

  // 6. Barre de précision mobile & clavier sous le SVG
  const controls = document.createElement('div');
  controls.className = 'nl-controls';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'nl-step-btn';
  prevBtn.dataset.step = '-1';
  prevBtn.setAttribute('aria-label', `Déplacer ${pointLabel} d'un cran vers la gauche`);
  prevBtn.textContent = '← −1 cran';

  const hintEl = document.createElement('span');
  hintEl.className = 'nl-hint';
  hintEl.textContent = `Clique ou glisse pour placer ${pointLabel}`;

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'nl-step-btn';
  nextBtn.dataset.step = '1';
  nextBtn.setAttribute('aria-label', `Déplacer ${pointLabel} d'un cran vers la droite`);
  nextBtn.textContent = '+1 cran →';

  controls.append(prevBtn, hintEl, nextBtn);
  root.append(stage, controls);

  function positionBadge(bgEl, textEl, stemEl, anchorX, badgeCenterY, labelStr) {
    const estWidth = Math.max(38, labelStr.length * 6.8 + 14);
    const clampedCx = Math.min(VB_W - estWidth / 2 - 6, Math.max(estWidth / 2 + 6, anchorX));
    const rectY = badgeCenterY - 9.5;
    bgEl.setAttribute('x', (clampedCx - estWidth / 2).toFixed(2));
    bgEl.setAttribute('y', rectY.toFixed(2));
    bgEl.setAttribute('width', estWidth.toFixed(2));
    textEl.setAttribute('x', clampedCx.toFixed(2));
    textEl.setAttribute('y', badgeCenterY.toFixed(2));
    textEl.textContent = labelStr;
    if (stemEl) {
      stemEl.setAttribute('x1', anchorX.toFixed(2));
      stemEl.setAttribute('x2', anchorX.toFixed(2));
      stemEl.setAttribute('y1', (AXIS_Y - 6).toFixed(2));
      stemEl.setAttribute('y2', (rectY + 19).toFixed(2));
    }
  }

  function renderStudentMarker() {
    if (currentIndex < 0 || currentIndex >= ticks.length) return;
    const x = valToX(ticks[currentIndex]);
    const xStr = x.toFixed(2);
    studentHalo.setAttribute('cx', xStr);
    studentDot.setAttribute('cx', xStr);
    studentStem.setAttribute('x1', xStr);
    studentStem.setAttribute('x2', xStr);
    studentStem.setAttribute('y1', (AXIS_Y - 6).toFixed(2));
    studentStem.setAttribute('y2', (AXIS_Y - 20).toFixed(2));
    studentLabel.setAttribute('x', xStr);
    studentLayer.setAttribute('visibility', 'visible');

    prevBtn.disabled = locked || currentIndex <= 0;
    nextBtn.disabled = locked || currentIndex >= ticks.length - 1;
    if (!locked) {
      hintEl.textContent = `Point ${pointLabel} placé · Ajuste avec ← →`;
    }
  }

  function setTickIndex(nextIdx, { emitHaptic = true } = {}) {
    if (locked || ticks.length === 0) return;
    const clamped = Math.max(0, Math.min(ticks.length - 1, nextIdx));
    if (clamped === currentIndex) return;
    currentIndex = clamped;
    if (emitHaptic) {
      hapticTap();
    }
    renderStudentMarker();
    if (typeof onChange === 'function') {
      onChange(ticks[currentIndex]);
    }
  }

  function clientXToTickIndex(clientX) {
    const rect = svg.getBoundingClientRect();
    if (!rect || rect.width <= 0) return currentIndex >= 0 ? currentIndex : Math.floor(ticks.length / 2);
    const svgX = ((clientX - rect.left) / rect.width) * VB_W;
    const clampedX = Math.max(X_MIN, Math.min(X_MAX, svgX));
    const rawVal = min + ((clampedX - X_MIN) / SPAN_X) * (max - min);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < ticks.length; i += 1) {
      const dist = Math.abs(ticks[i] - rawVal);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function nudge(delta) {
    if (locked || ticks.length === 0) return;
    if (currentIndex < 0) {
      // Premier appui clavier/bouton : démarre au milieu de la droite
      setTickIndex(Math.floor(ticks.length / 2));
      return;
    }
    setTickIndex(currentIndex + delta);
  }

  // Pointer Events (clic direct + glisser fluide sans scroll mobile)
  stage.addEventListener('pointerdown', (event) => {
    if (locked) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    activePointerId = event.pointerId;
    stage.classList.add('is-dragging');
    stage.focus({ preventScroll: true });
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // Ignore si non supporté
    }
    setTickIndex(clientXToTickIndex(event.clientX));
  });

  stage.addEventListener('pointermove', (event) => {
    if (locked || activePointerId === null || event.pointerId !== activePointerId) return;
    event.preventDefault();
    setTickIndex(clientXToTickIndex(event.clientX));
  });

  function stopDrag(event) {
    if (activePointerId === null) return;
    if (event && event.pointerId !== activePointerId) return;
    try {
      stage.releasePointerCapture(activePointerId);
    } catch {
      // Ignore
    }
    activePointerId = null;
    stage.classList.remove('is-dragging');
  }

  stage.addEventListener('pointerup', stopDrag);
  stage.addEventListener('pointercancel', stopDrag);

  // Pilotage clavier ← / → (et Entrée pour valider une fois le point posé)
  stage.addEventListener('keydown', (event) => {
    if (locked) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      nudge(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      nudge(1);
    } else if (event.key === 'Enter' && currentIndex >= 0 && typeof onSubmit === 'function') {
      event.preventDefault();
      onSubmit();
    }
  });

  const isFinePointer = () =>
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const bindStepButton = (btn, delta) => {
    btn.addEventListener('dblclick', (event) => {
      event.preventDefault();
    });
    btn.addEventListener('click', () => {
      nudge(delta);
      if (isFinePointer()) {
        stage.focus({ preventScroll: true });
      }
    });
  };

  bindStepButton(prevBtn, -1);
  bindStepButton(nextBtn, 1);

  function lock({ given, expected, isCorrect }) {
    locked = true;
    stopDrag();
    root.classList.add('is-locked');
    stage.classList.add('is-locked');
    prevBtn.disabled = true;
    nextBtn.disabled = true;

    const givenVal = cleanDecimal(Number(given));
    const expectedVal = cleanDecimal(Number(expected));
    const xGiven = valToX(givenVal);
    const xExpected = valToX(expectedVal);

    studentLabel.setAttribute('visibility', 'hidden');
    studentBadgeBg.setAttribute('visibility', 'visible');
    studentBadgeText.setAttribute('visibility', 'visible');

    const givenText = formatFrenchNumber(givenVal, { typographicMinus: true });
    const expectedText = formatFrenchNumber(expectedVal, { typographicMinus: true });

    if (isCorrect) {
      studentLayer.classList.add('is-correct');
      positionBadge(studentBadgeBg, studentBadgeText, studentStem, xGiven, 36, `${pointLabel} (${givenText})`);
      hintEl.textContent = `Exact : ${pointLabel} a bien pour abscisse ${givenText}`;
    } else {
      studentLayer.classList.add('is-wrong');
      expectedDot.setAttribute('cx', xExpected.toFixed(2));
      expectedLayer.setAttribute('visibility', 'visible');

      const close = Math.abs(xGiven - xExpected) < 76;
      const expectedY = close ? 17 : 34;
      const studentY = close ? 41 : 34;

      positionBadge(expectedBadgeBg, expectedBadgeText, expectedStem, xExpected, expectedY, `${pointLabel} (${expectedText})`);
      positionBadge(studentBadgeBg, studentBadgeText, studentStem, xGiven, studentY, `Toi : ${givenText}`);
      hintEl.textContent = `Tu as placé ${givenText} · Attendu : ${expectedText}`;
    }
  }

  return {
    element: root,
    lock,
    getValue: () => (currentIndex >= 0 ? ticks[currentIndex] : null),
    focus: () => stage.focus({ preventScroll: true }),
  };
}
