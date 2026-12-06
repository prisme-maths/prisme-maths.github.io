/* Moteur générique « Se tester » — 100 % statique, pioche sans remise (localStorage) */

import { hapticError, hapticSuccess, hapticTap } from './haptics.js?v=20261206-1';
import { showToast } from './toast.js?v=20261206-1';
import { renderMathText } from './math.js?v=20261206-1';
import { createQuizCalculator } from './calculator.js?v=20261206-1';

const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const SEEN_STORAGE_PREFIX = 'prisme_quiz_seen_';
const TESTED_STORAGE_PREFIX = 'prisme_quiz_tested_';
const TOTAL_STORAGE_PREFIX = 'prisme_quiz_total_';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const ICONS = {
  check: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `,
  cross: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 6 6 18"></path>
      <path d="m6 6 12 12"></path>
    </svg>
  `,
  arrowRight: `
    <svg class="icon-shift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
  refresh: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36"></path>
      <polyline points="21 3 21 9 15 9"></polyline>
    </svg>
  `,
  chevronDown: `
    <svg class="mistakes-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  `,
  calculator: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="4" y="2" width="16" height="20" rx="2.5"></rect>
      <line x1="8" y1="6.5" x2="16" y2="6.5"></line>
      <line x1="8" y1="11" x2="8.01" y2="11"></line>
      <line x1="12" y1="11" x2="12.01" y2="11"></line>
      <line x1="16" y1="11" x2="16.01" y2="11"></line>
      <line x1="8" y1="15" x2="8.01" y2="15"></line>
      <line x1="12" y1="15" x2="12.01" y2="15"></line>
      <line x1="16" y1="15" x2="16.01" y2="15"></line>
      <line x1="8" y1="19" x2="12" y2="19"></line>
      <line x1="16" y1="19" x2="16.01" y2="19"></line>
    </svg>
  `,
};

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Formate de façon sûre les expressions mathématiques :
 * - KaTeX local pour $...$ et $$...$$
 * - Compatibilité avec [[frac:a:b]] et [[sup:n]] des banques existantes.
 */
export function formatMathHtml(text) {
  const rendered = renderMathText(text);
  return rendered
    .replace(/\[\[frac:([^:\]]+):([^\]]+)\]\]/g, (_, num, den) => {
      return `<span class="math-frac" aria-label="${num} sur ${den}"><span class="math-frac-num">${num}</span><span class="math-frac-den">${den}</span></span>`;
    })
    .replace(/\[\[sup:([^\]]+)\]\]/g, '<sup>$1</sup>');
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function readIdSet(storageKey, validIds) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    if (!validIds) {
      return new Set(parsed.filter((id) => typeof id === 'string'));
    }
    return new Set(parsed.filter((id) => typeof id === 'string' && validIds.has(id)));
  } catch {
    return new Set();
  }
}

function writeIdSet(storageKey, idSet) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify([...idSet]));
  } catch {
    // Stockage local indisponible (navigation privée stricte)
  }
}

function deriveQuizIdFromUrl(quizUrl) {
  const file = String(quizUrl || '').split('/').pop() || '';
  return file.replace(/\.json$/i, '');
}

/**
 * Lit de manière synchrone la progression stockée d'un quiz pour l'afficher sur le bouton « Se tester ».
 */
export function getStoredQuizProgress(quizUrl) {
  const quizId = deriveQuizIdFromUrl(quizUrl);
  if (!quizId) return null;
  try {
    const rawTested = readIdSet(`${TESTED_STORAGE_PREFIX}${quizId}`, null).size;
    const rawTotal = window.localStorage.getItem(`${TOTAL_STORAGE_PREFIX}${quizId}`);
    const parsedTotal = rawTotal ? Number.parseInt(rawTotal, 10) : 0;
    const total = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;
    const tested = total > 0 ? Math.min(rawTested, total) : rawTested;
    return { tested, total };
  } catch {
    return null;
  }
}

function storeQuizTotal(quizData) {
  try {
    window.localStorage.setItem(
      `${TOTAL_STORAGE_PREFIX}${quizData.id}`,
      String(quizData.questions.length)
    );
  } catch {
    // Ignore
  }
}

/**
 * Normalise les questions d'un quiz en garantissant des identifiants uniques et stables.
 */
function normalizeQuizQuestions(quizData) {
  const seenIds = new Set();
  const questions = (quizData.questions || []).map((q, index) => {
    let id = typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `${quizData.id}-q${index + 1}`;
    if (seenIds.has(id)) {
      let suffix = 2;
      while (seenIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    seenIds.add(id);
    return { ...q, id };
  });
  return { ...quizData, questions };
}

/**
 * Pioche `count` questions dans `pool` en équilibrant les compétences.
 */
function pickBalancedFromPool(pool, count, existingCounts = new Map()) {
  if (count <= 0 || pool.length === 0) return [];
  if (pool.length <= count) return shuffle(pool);

  const byComp = new Map();
  shuffle(pool).forEach((q) => {
    if (!byComp.has(q.competence)) {
      byComp.set(q.competence, []);
    }
    byComp.get(q.competence).push(q);
  });

  const compCounts = new Map(existingCounts);
  byComp.forEach((_, compId) => {
    if (!compCounts.has(compId)) compCounts.set(compId, 0);
  });

  const picked = [];

  while (picked.length < count) {
    const availableComps = [...byComp.entries()]
      .filter(([, list]) => list.length > 0)
      .map(([compId]) => compId);

    if (availableComps.length === 0) break;

    let minCount = Infinity;
    availableComps.forEach((compId) => {
      const c = compCounts.get(compId) ?? 0;
      if (c < minCount) minCount = c;
    });

    const leastRepresented = shuffle(
      availableComps.filter((compId) => (compCounts.get(compId) ?? 0) === minCount)
    );

    const chosenComp = leastRepresented[0];
    const nextQ = byComp.get(chosenComp).pop();
    picked.push(nextQ);
    compCounts.set(chosenComp, (compCounts.get(chosenComp) ?? 0) + 1);
  }

  return picked;
}

/**
 * Pioche strictement sans remise persistée dans localStorage :
 * - Une question n'est consommée dans le cycle qu'au moment où l'élève y répond réellement
 *   (fermer la modale en cours de série ne brûle jamais les questions non encore vues).
 * - Tant que toutes les questions du quiz n'ont pas été répondues au moins une fois,
 *   on pioche exclusivement parmi les questions jamais répondues.
 * - S'il reste moins de K questions non répondues dans le cycle, elles sont toutes posées
 *   EN PREMIER dans la série ; les emplacements restants ouvrent ensuite le cycle suivant
 *   sans doublon dans la série.
 */
function drawWithoutReplacement(quizData) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  const seenKey = `${SEEN_STORAGE_PREFIX}${quizData.id}`;
  const testedKey = `${TESTED_STORAGE_PREFIX}${quizData.id}`;
  const targetCount = Math.min(
    quizData.nombreQuestionsSerie || 10,
    quizData.questions.length
  );

  const testedIds = readIdSet(testedKey, validIds);
  let seenIds = readIdSet(seenKey, validIds);

  // Premier tour complet : garantit que toutes les questions jamais répondues passent d'abord
  if (testedIds.size < validIds.size) {
    seenIds = new Set(testedIds);
    writeIdSet(seenKey, seenIds);
  } else if (seenIds.size >= validIds.size) {
    seenIds = new Set();
    writeIdSet(seenKey, seenIds);
  }

  const unseen = quizData.questions.filter((q) => !seenIds.has(q.id));

  let orderedSelected = [];
  let cycleReset = false;

  if (unseen.length >= targetCount) {
    orderedSelected = shuffle(pickBalancedFromPool(unseen, targetCount));
  } else {
    cycleReset = seenIds.size > 0;
    // Toutes les questions restantes du cycle actuel passent en premier
    const remainingFirst = shuffle(unseen);
    const remainingIds = new Set(remainingFirst.map((q) => q.id));

    const needed = targetCount - remainingFirst.length;
    let nextCycleExtras = [];

    if (needed > 0) {
      const existingCounts = new Map();
      remainingFirst.forEach((q) => {
        existingCounts.set(q.competence, (existingCounts.get(q.competence) ?? 0) + 1);
      });

      const refillPool = quizData.questions.filter((q) => !remainingIds.has(q.id));
      nextCycleExtras = shuffle(pickBalancedFromPool(refillPool, needed, existingCounts));
    }

    orderedSelected = [...remainingFirst, ...nextCycleExtras];
  }

  const questions = orderedSelected.map((q) => {
    if (q.type === 'qcm') {
      return { ...q, choixMelanges: shuffle(q.choix) };
    }
    return { ...q };
  });

  return { questions, cycleReset };
}

function recordTestedQuestion(quizData, questionId) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  if (!validIds.has(questionId)) return getTestedCount(quizData);

  const testedKey = `${TESTED_STORAGE_PREFIX}${quizData.id}`;
  const testedIds = readIdSet(testedKey, validIds);
  const wasFirstFullCycle = testedIds.size < validIds.size;
  testedIds.add(questionId);
  writeIdSet(testedKey, testedIds);

  const seenKey = `${SEEN_STORAGE_PREFIX}${quizData.id}`;
  const seenIds = wasFirstFullCycle ? new Set(testedIds) : readIdSet(seenKey, validIds);
  seenIds.add(questionId);

  // Dès que tout le cycle a été effectivement répondu, on repart sur un cycle neuf
  if (seenIds.size >= validIds.size) {
    writeIdSet(seenKey, new Set());
  } else {
    writeIdSet(seenKey, seenIds);
  }

  return testedIds.size;
}

function getTestedCount(quizData) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  const testedKey = `${TESTED_STORAGE_PREFIX}${quizData.id}`;
  return readIdSet(testedKey, validIds).size;
}

function formatAnswerDisplay(question, value) {
  if (question.type === 'vrai-faux') {
    return value === true ? 'Vrai' : 'Faux';
  }
  return String(value);
}

function animateScoreNumber(el, targetScore) {
  if (targetScore <= 0 || window.matchMedia(REDUCED_MOTION_QUERY).matches) {
    el.textContent = String(targetScore);
    return;
  }

  const duration = 420;
  const start = performance.now();

  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(eased * targetScore));
    if (t < 1) {
      window.requestAnimationFrame(tick);
    }
  };

  el.textContent = '0';
  window.requestAnimationFrame(tick);
}

export function createQuizModule({ onProgressChange } = {}) {
  const overlay = document.getElementById('quiz-overlay');
  const dialog = document.getElementById('quiz-dialog');
  const kickerEl = document.getElementById('quiz-kicker');
  const titleEl = document.getElementById('quiz-title');
  const counterEl = document.getElementById('quiz-counter');
  const progressFillEl = document.getElementById('quiz-progress-fill');
  const closeBtn = document.getElementById('quiz-close');
  const bodyEl = document.getElementById('quiz-body');

  const cache = new Map();

  let isOpen = false;
  let openRequestId = 0;
  let lastTriggerEl = null;
  let currentQuiz = null;
  let session = null;
  let activeCalcTrigger = null;

  function isCalculatorAllowed(question) {
    if (typeof question?.calculatrice === 'boolean') return question.calculatrice;
    if (typeof currentQuiz?.calculatrice === 'boolean') return currentQuiz.calculatrice;
    return true;
  }

  function syncCalculatorUI() {
    const calcOpen = calculator.isOpen();
    if (activeCalcTrigger) {
      activeCalcTrigger.classList.toggle('is-active', calcOpen);
      activeCalcTrigger.setAttribute('aria-expanded', String(calcOpen));
    }
    bodyEl.classList.toggle('has-calc-open', calcOpen);
    if (calcOpen) {
      window.requestAnimationFrame(() => {
        const h = Math.round(calculator.getOccupiedBottomHeight());
        if (h > 0) {
          bodyEl.style.setProperty('--calc-sheet-h', `${h}px`);
        }
      });
    } else {
      bodyEl.style.removeProperty('--calc-sheet-h');
    }
  }

  const calculator = createQuizCalculator({
    mountEl: overlay,
    onToggle: () => {
      syncCalculatorUI();
    },
  });

  function setProgressRatio(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    progressFillEl.style.transform = `scaleX(${clamped})`;
  }

  async function loadQuizData(url) {
    if (cache.has(url)) {
      return cache.get(url);
    }
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const raw = await response.json();
    const data = normalizeQuizQuestions(raw);
    storeQuizTotal(data);
    // Nettoie d'éventuels anciens identifiants si la banque a été modifiée
    const validIds = new Set(data.questions.map((q) => q.id));
    writeIdSet(`${TESTED_STORAGE_PREFIX}${data.id}`, readIdSet(`${TESTED_STORAGE_PREFIX}${data.id}`, validIds));
    writeIdSet(`${SEEN_STORAGE_PREFIX}${data.id}`, readIdSet(`${SEEN_STORAGE_PREFIX}${data.id}`, validIds));
    if (typeof onProgressChange === 'function') {
      onProgressChange();
    }
    cache.set(url, data);
    return data;
  }

  function startNewSeries({ notify = false } = {}) {
    if (!currentQuiz) return;

    const { questions, cycleReset } = drawWithoutReplacement(currentQuiz);
    const compMap = new Map(currentQuiz.competences.map((c) => [c.id, c]));

    session = {
      questions,
      compMap,
      index: 0,
      selectedValue: null,
      validated: false,
      results: [],
    };

    renderQuestion({ slideForward: false });

    if (notify) {
      showToast(
        cycleReset
          ? `Nouveau cycle · ${questions.length} questions prêtes`
          : `Nouvelle série de ${questions.length} questions prête`
      );
    }
  }

  async function open({ niveau, chapitre, triggerEl }) {
    const reqId = ++openRequestId;
    lastTriggerEl = triggerEl || null;

    kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Se tester`;
    titleEl.textContent = chapitre.titre;
    counterEl.textContent = '';
    setProgressRatio(0);

    isOpen = true;
    document.body.classList.add('drawer-open');

    const revealOverlay = () => {
      if (!isOpen || reqId !== openRequestId) return;
      if (overlay.classList.contains('is-open')) return;
      overlay.setAttribute('aria-hidden', 'false');
      void dialog.offsetHeight;
      window.requestAnimationFrame(() => {
        if (!isOpen || reqId !== openRequestId) return;
        overlay.classList.add('is-open');
        const numericInput = bodyEl.querySelector('#quiz-numeric-input');
        if (numericInput) {
          numericInput.focus({ preventScroll: true });
        } else {
          closeBtn.focus({ preventScroll: true });
        }
      });
    };

    // Charge les questions avant d'ouvrir la modale (évite le saut de hauteur & freeze du flou Safari)
    let slowTimer = null;
    if (!cache.has(chapitre.quiz)) {
      slowTimer = window.setTimeout(() => {
        if (!isOpen || reqId !== openRequestId || overlay.classList.contains('is-open')) return;
        bodyEl.innerHTML = `<div class="quiz-card"><p class="empty-desc" style="margin:0">Chargement de la série…</p></div>`;
        revealOverlay();
      }, 140);
    }

    try {
      currentQuiz = await loadQuizData(chapitre.quiz);
      if (slowTimer) window.clearTimeout(slowTimer);
      if (!isOpen || reqId !== openRequestId) return;
      startNewSeries();
      revealOverlay();
    } catch (error) {
      if (slowTimer) window.clearTimeout(slowTimer);
      console.error('Erreur lors du chargement du quiz :', error);
      if (!isOpen || reqId !== openRequestId) return;
      bodyEl.innerHTML = `
        <div class="quiz-card">
          <p class="empty-title">Impossible de charger le questionnaire</p>
          <p class="empty-desc">Vérifiez le fichier <code>${escapeHtml(chapitre.quiz)}</code>.</p>
          <button type="button" class="quiz-btn quiz-btn--secondary" id="quiz-error-close">Fermer</button>
        </div>
      `;
      bodyEl.querySelector('#quiz-error-close')?.addEventListener('click', close);
      revealOverlay();
    }
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    openRequestId += 1;
    calculator.close();
    calculator.reset();
    activeCalcTrigger = null;
    document.body.classList.remove('drawer-open');
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');

    if (typeof onProgressChange === 'function') {
      onProgressChange();
    }

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  function getCurrentQuestion() {
    return session?.questions[session.index] || null;
  }

  function checkAnswer(question, rawValue) {
    if (question.type === 'numerique') {
      const cleaned = String(rawValue ?? '').replace(/\s+/g, '');
      if (!/^-?\d+$/.test(cleaned)) return { valid: false, isCorrect: false, parsed: null };
      const parsed = Number.parseInt(cleaned, 10);
      return { valid: true, isCorrect: parsed === question.reponse, parsed };
    }
    return { valid: rawValue !== null && rawValue !== undefined, isCorrect: rawValue === question.reponse, parsed: rawValue };
  }

  function renderQuestion({ slideForward = true } = {}) {
    const q = getCurrentQuestion();
    if (!q) {
      renderSummary();
      return;
    }

    // Réinitialise l'écran à chaque nouvelle question et referme si désactivée
    calculator.reset();
    const allowCalc = isCalculatorAllowed(q);
    if (!allowCalc) {
      calculator.close();
    }

    const total = session.questions.length;
    const stepNum = session.index + 1;
    const comp = session.compMap.get(q.competence);

    counterEl.textContent = `Question ${stepNum} / ${total}`;
    setProgressRatio((session.index + (session.validated ? 1 : 0)) / total);

    const stage = document.createElement('div');
    stage.className = slideForward ? 'quiz-stage quiz-stage--slide' : 'quiz-stage';

    const card = document.createElement('div');
    card.className = 'quiz-card';
    card.dataset.questionId = q.id;

    // Badge compétence
    const compPill = document.createElement('div');
    compPill.className = 'quiz-competence-pill';
    compPill.textContent = comp ? comp.nom : q.competence;

    // Énoncé
    const prompt = document.createElement('p');
    prompt.className = 'quiz-prompt';
    prompt.innerHTML = formatMathHtml(q.enonce);

    card.append(compPill, prompt);

    // Figure géométrique SVG optionnelle
    if (q.svg) {
      const fig = document.createElement('figure');
      fig.className = 'geo-figure geo-figure--quiz';
      const caption =
        q.svgLegende === '' || q.svgLegende === false
          ? ''
          : `<figcaption class="geo-figure-caption">${escapeHtml(q.svgLegende || "Figure non à l'échelle")}</figcaption>`;
      fig.innerHTML = `<div class="geo-figure-canvas">${q.svg}</div>${caption}`;
      card.appendChild(fig);
    }

    // Zone de réponse selon le type
    let validateBtn = null;
    let numericInput = null;

    if (q.type === 'qcm') {
      const opts = document.createElement('div');
      opts.className = 'quiz-options';
      opts.setAttribute('role', 'radiogroup');
      opts.setAttribute('aria-label', 'Choix de réponse');

      q.choixMelanges.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.dataset.choice = choice;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.innerHTML = `
          <span class="quiz-option-key" aria-hidden="true">${OPTION_KEYS[idx] || idx + 1}</span>
          <span class="quiz-option-text">${formatMathHtml(choice)}</span>
        `;

        btn.addEventListener('click', () => {
          if (session.validated) return;
          session.selectedValue = choice;
          opts.querySelectorAll('.quiz-option').forEach((el) => {
            const selected = el === btn;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-checked', String(selected));
          });
          if (validateBtn) validateBtn.disabled = false;
        });

        opts.appendChild(btn);
      });

      card.appendChild(opts);
    } else if (q.type === 'vrai-faux') {
      const opts = document.createElement('div');
      opts.className = 'quiz-options quiz-options--binary';
      opts.setAttribute('role', 'radiogroup');
      opts.setAttribute('aria-label', 'Vrai ou Faux');

      [
        { label: 'Vrai', value: true },
        { label: 'Faux', value: false },
      ].forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.dataset.bool = String(item.value);
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.innerHTML = `<span class="quiz-option-text">${item.label}</span>`;

        btn.addEventListener('click', () => {
          if (session.validated) return;
          session.selectedValue = item.value;
          opts.querySelectorAll('.quiz-option').forEach((el) => {
            const selected = el === btn;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-checked', String(selected));
          });
          if (validateBtn) validateBtn.disabled = false;
        });

        opts.appendChild(btn);
      });

      card.appendChild(opts);
    } else if (q.type === 'numerique') {
      const field = document.createElement('div');
      field.className = 'quiz-number-field';

      const label = document.createElement('label');
      label.className = 'quiz-number-label';
      label.htmlFor = 'quiz-numeric-input';
      label.textContent = 'Saisis un nombre entier :';

      numericInput = document.createElement('input');
      numericInput.id = 'quiz-numeric-input';
      numericInput.className = 'quiz-number-input';
      numericInput.type = 'text';
      numericInput.inputMode = 'numeric';
      numericInput.pattern = '[0-9]*';
      numericInput.autocomplete = 'off';
      numericInput.placeholder = 'Ta réponse…';

      numericInput.addEventListener('input', () => {
        if (session.validated) return;
        const cleaned = numericInput.value.replace(/[^\d]/g, '');
        if (numericInput.value !== cleaned) {
          numericInput.value = cleaned;
        }
        session.selectedValue = cleaned;
        if (validateBtn) validateBtn.disabled = cleaned.length === 0;
      });

      numericInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !session.validated && numericInput.value.trim().length > 0) {
          event.preventDefault();
          validateCurrentAnswer(card, feedbackSlot, actionsRow);
        }
      });

      field.append(label, numericInput);
      card.appendChild(field);
    }

    const feedbackSlot = document.createElement('div');
    card.appendChild(feedbackSlot);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'quiz-footer-actions';

    if (allowCalc) {
      const calcBtn = document.createElement('button');
      calcBtn.type = 'button';
      calcBtn.className = 'quiz-calc-trigger';
      calcBtn.setAttribute('aria-controls', 'quiz-calc-panel');
      calcBtn.setAttribute('aria-expanded', String(calculator.isOpen()));
      calcBtn.setAttribute('aria-label', 'Calculatrice');
      calcBtn.innerHTML = `${ICONS.calculator}<span class="quiz-calc-trigger-label">Calculatrice</span>`;
      calcBtn.addEventListener('click', () => {
        hapticTap();
        calculator.toggle();
      });
      activeCalcTrigger = calcBtn;
      actionsRow.appendChild(calcBtn);
    } else {
      activeCalcTrigger = null;
    }

    validateBtn = document.createElement('button');
    validateBtn.type = 'button';
    validateBtn.className = 'quiz-btn quiz-btn--primary';
    validateBtn.id = 'quiz-validate-btn';
    validateBtn.textContent = 'Valider';
    validateBtn.disabled = true;
    validateBtn.addEventListener('click', () => {
      validateCurrentAnswer(card, feedbackSlot, actionsRow);
    });

    actionsRow.appendChild(validateBtn);
    card.appendChild(actionsRow);
    stage.appendChild(card);
    bodyEl.replaceChildren(stage);
    bodyEl.scrollTop = 0;
    syncCalculatorUI();

    if (numericInput && !calculator.isOpen()) {
      window.requestAnimationFrame(() => numericInput.focus());
    }
  }

  function validateCurrentAnswer(card, feedbackSlot, actionsRow) {
    if (session.validated) return;
    const q = getCurrentQuestion();
    const { valid, isCorrect, parsed } = checkAnswer(q, session.selectedValue);
    if (!valid) return;

    session.validated = true;
    if (isCorrect) {
      hapticSuccess();
    } else {
      hapticError();
    }
    session.results.push({
      question: q,
      given: parsed,
      isCorrect,
    });
    recordTestedQuestion(currentQuiz, q.id);
    if (typeof onProgressChange === 'function') {
      onProgressChange();
    }

    const total = session.questions.length;
    setProgressRatio((session.index + 1) / total);

    // Verrouillage visuel des options / saisie
    if (q.type === 'qcm') {
      card.querySelectorAll('.quiz-option').forEach((btn) => {
        btn.disabled = true;
        const val = btn.dataset.choice;
        if (val === q.reponse) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-correct');
        } else if (val === parsed) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-wrong');
        } else {
          btn.classList.add('is-dimmed');
        }
      });
    } else if (q.type === 'vrai-faux') {
      card.querySelectorAll('.quiz-option').forEach((btn) => {
        btn.disabled = true;
        const val = btn.dataset.bool === 'true';
        if (val === q.reponse) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-correct');
        } else if (val === parsed) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-wrong');
        } else {
          btn.classList.add('is-dimmed');
        }
      });
    } else if (q.type === 'numerique') {
      const input = card.querySelector('#quiz-numeric-input');
      if (input) {
        input.disabled = true;
        input.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      }
    }

    // Affichage immédiat du corrigé
    const fb = document.createElement('div');
    fb.className = `quiz-feedback ${isCorrect ? 'quiz-feedback--correct' : 'quiz-feedback--wrong'}`;
    fb.setAttribute('role', 'status');

    const expectedDisplay = formatMathHtml(formatAnswerDisplay(q, q.reponse));
    fb.innerHTML = `
      <div class="quiz-feedback-head">
        ${isCorrect ? ICONS.check : ICONS.cross}
        <span>${isCorrect ? 'Bonne réponse' : 'Réponse incorrecte'}</span>
      </div>
      ${
        isCorrect
          ? ''
          : `<p class="quiz-feedback-answer"><strong>Bonne réponse :</strong> ${expectedDisplay}</p>`
      }
      <p class="quiz-feedback-text">${formatMathHtml(q.explication)}</p>
    `;
    feedbackSlot.replaceChildren(fb);

    // Bouton Question suivante / Voir le bilan
    const isLast = session.index === total - 1;
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'quiz-btn quiz-btn--primary';
    nextBtn.id = 'quiz-next-btn';
    nextBtn.innerHTML = `
      <span>${isLast ? 'Voir le bilan' : 'Question suivante'}</span>
      ${ICONS.arrowRight}
    `;
    nextBtn.addEventListener('click', () => {
      session.index += 1;
      session.selectedValue = null;
      session.validated = false;
      renderQuestion({ slideForward: true });
    });

    const oldValidateBtn = actionsRow.querySelector('#quiz-validate-btn');
    if (oldValidateBtn) {
      oldValidateBtn.replaceWith(nextBtn);
    } else {
      actionsRow.appendChild(nextBtn);
    }
    if (!calculator.isOpen()) {
      nextBtn.focus({ preventScroll: true });
    }
  }

  function renderSummary() {
    calculator.close();
    calculator.reset();
    activeCalcTrigger = null;
    const total = session.questions.length;
    const score = session.results.filter((r) => r.isCorrect).length;
    const scoreRatio = total > 0 ? score / total : 0;
    const mistakes = session.results.filter((r) => !r.isCorrect);
    const bankSize = currentQuiz.questions.length;
    const testedCount = getTestedCount(currentQuiz);

    counterEl.textContent = 'Bilan';
    setProgressRatio(1);

    const statsByComp = currentQuiz.competences
      .map((comp) => {
        const items = session.results.filter((r) => r.question.competence === comp.id);
        const ok = items.filter((r) => r.isCorrect).length;
        return { comp, ok, total: items.length };
      })
      .filter((entry) => entry.total > 0);

    const toReview = statsByComp.filter((entry) => entry.ok < entry.total);

    let verdict =
      'Les notions essentielles demandent encore de l’entraînement : reprends les conseils ci-dessous puis relance une série.';
    if (score === total) {
      verdict = 'Maîtrise complète sur cette série — toutes les compétences du chapitre sont validées.';
    } else if (score >= Math.ceil(total * 0.8)) {
      verdict = 'Très solide. Un rapide point sur les quelques erreurs suffira à consolider le chapitre.';
    } else if (score >= Math.ceil(total * 0.5)) {
      verdict = 'De bonnes bases. Consolide les points à retravailler ci-dessous avant une nouvelle série.';
    }

    const wrap = document.createElement('div');
    wrap.className = 'quiz-summary';

    // 1. Score global + jauge GPU + progression dans la banque
    const scoreCard = document.createElement('div');
    scoreCard.className = 'summary-score-card';
    scoreCard.innerHTML = `
      <div class="summary-score-top">
        <div class="summary-score-main">
          <span class="summary-score-label">Résultat de la série</span>
          <div class="summary-score-value"><span id="summary-score-num">${score}</span><span class="summary-score-total"> / ${total}</span></div>
          <span class="summary-bank-progress">${testedCount} / ${bankSize} questions différentes testées</span>
        </div>
        <p class="summary-verdict">${escapeHtml(verdict)}</p>
      </div>
      <div class="summary-gauge-track" aria-hidden="true">
        <div class="summary-gauge-fill ${score === total ? 'is-perfect' : ''}" style="--ratio: ${scoreRatio}"></div>
      </div>
    `;
    wrap.appendChild(scoreCard);

    // 2. Détail visuel par compétence
    const compSection = document.createElement('section');
    compSection.className = 'summary-section';
    compSection.innerHTML = `<h4 class="summary-section-title">Détail par compétence</h4>`;

    const compList = document.createElement('div');
    compList.className = 'competence-breakdown';

    statsByComp.forEach(({ comp, ok, total: compTotal }, idx) => {
      const isPerfect = ok === compTotal;
      const ratio = compTotal > 0 ? ok / compTotal : 0;

      const row = document.createElement('div');
      row.className = 'comp-row';
      row.innerHTML = `
        <div class="comp-row-head">
          <span class="comp-name">${escapeHtml(comp.nom)}</span>
          <span class="comp-score ${isPerfect ? 'is-perfect' : 'is-needs-work'}">${ok} / ${compTotal}</span>
        </div>
        <div class="comp-bar-track" aria-hidden="true">
          <div class="comp-bar-fill ${isPerfect ? 'is-perfect' : ''}" style="--ratio: ${ratio}; --bar-index: ${idx}"></div>
        </div>
      `;
      compList.appendChild(row);
    });

    compSection.appendChild(compList);
    wrap.appendChild(compSection);

    // 3. Points à retravailler
    const adviceSection = document.createElement('section');
    adviceSection.className = 'summary-section';
    adviceSection.innerHTML = `<h4 class="summary-section-title">${
      toReview.length > 0 ? 'Points à retravailler' : 'Bilan des compétences'
    }</h4>`;

    if (toReview.length === 0) {
      const perfect = document.createElement('div');
      perfect.className = 'perfect-banner';
      perfect.innerHTML = `
        ${ICONS.check}
        <span>Aucune erreur sur cette série : chaque compétence évaluée est maîtrisée. Tu peux lancer une nouvelle série pour confirmer sur d'autres questions.</span>
      `;
      adviceSection.appendChild(perfect);
    } else {
      const adviceList = document.createElement('div');
      adviceList.className = 'advice-list';

      toReview.forEach(({ comp, ok, total: compTotal }) => {
        const item = document.createElement('div');
        item.className = 'advice-item';
        item.innerHTML = `
          <p class="advice-item-title">${escapeHtml(comp.nom)} (${ok} / ${compTotal})</p>
          <p class="advice-item-text">${formatMathHtml(comp.conseil)}</p>
        `;
        adviceList.appendChild(item);
      });

      adviceSection.appendChild(adviceList);
    }
    wrap.appendChild(adviceSection);

    // 4. Détail des erreurs de la série
    if (mistakes.length > 0) {
      const details = document.createElement('details');
      details.className = 'mistakes-details';

      const summary = document.createElement('summary');
      summary.className = 'mistakes-summary';
      summary.innerHTML = `
        <span>Revoir le détail des erreurs (${mistakes.length})</span>
        ${ICONS.chevronDown}
      `;

      const list = document.createElement('div');
      list.className = 'mistakes-list';

      mistakes.forEach(({ question, given }) => {
        const comp = session.compMap.get(question.competence);
        const card = document.createElement('article');
        card.className = 'mistake-card';
        card.innerHTML = `
          <p class="mistake-comp">${escapeHtml(comp ? comp.nom : question.competence)}</p>
          <p class="mistake-prompt">${formatMathHtml(question.enonce)}</p>
          <div class="mistake-answers">
            <span class="mistake-given">Ta réponse : ${formatMathHtml(formatAnswerDisplay(question, given))}</span>
            <span class="mistake-expected">Bonne réponse : ${formatMathHtml(formatAnswerDisplay(question, question.reponse))}</span>
          </div>
          <p class="mistake-expl">${formatMathHtml(question.explication)}</p>
        `;
        list.appendChild(card);
      });

      details.append(summary, list);
      wrap.appendChild(details);
    }

    // 5. Actions finales
    const actions = document.createElement('div');
    actions.className = 'summary-actions';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'quiz-btn quiz-btn--primary';
    retryBtn.innerHTML = `
      ${ICONS.refresh}
      <span>Refaire une série (${total} nouvelles questions)</span>
    `;
    retryBtn.addEventListener('click', () => startNewSeries({ notify: true }));

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'quiz-btn quiz-btn--secondary';
    doneBtn.textContent = 'Retour aux cours';
    doneBtn.addEventListener('click', close);

    actions.append(retryBtn, doneBtn);
    wrap.appendChild(actions);

    bodyEl.replaceChildren(wrap);
    bodyEl.scrollTop = 0;

    // Anime le compteur de score et les barres GPU après le montage dans le DOM
    const scoreNumEl = wrap.querySelector('#summary-score-num');
    if (scoreNumEl) {
      animateScoreNumber(scoreNumEl, score);
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        wrap.classList.add('is-animated');
      });
    });

    retryBtn.focus({ preventScroll: true });
  }

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  dialog.addEventListener('keydown', (event) => {
    if (!isOpen || !session || calculator.isOpen()) return;
    if (event.key === 'Enter' && session.validated) {
      const nextBtn = bodyEl.querySelector('#quiz-next-btn');
      if (nextBtn && document.activeElement !== closeBtn) {
        event.preventDefault();
        nextBtn.click();
      }
    }
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}
