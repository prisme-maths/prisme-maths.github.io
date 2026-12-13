/* Moteur générique « Quiz » — 100 % statique, sous-thèmes & Bilan mélangé */

import { hapticError, hapticSuccess, hapticTap } from './haptics.js?v=20261206-1';
import { showToast } from './toast.js?v=20261206-1';
import { renderMathText } from './math.js?v=20261206-1';
import { createQuizCalculator } from './calculator.js?v=20261213-1';
import { getValidMethods } from './methods.js?v=20261210-2';
import { createNumberLineExercise, formatFrenchNumber } from './interactive.js?v=20261213-3';
import { createGeoToolsExercise } from './geo-tools.js?v=20261213-9';

const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const SEEN_STORAGE_PREFIX = 'prisme_quiz_seen_';
const SUBSEEN_STORAGE_PREFIX = 'prisme_quiz_subseen_';
const TESTED_STORAGE_PREFIX = 'prisme_quiz_tested_';
const MASTERED_STORAGE_PREFIX = 'prisme_quiz_mastered_';
const TOTAL_STORAGE_PREFIX = 'prisme_quiz_total_';
const SUBSCORES_STORAGE_PREFIX = 'prisme_quiz_subscores_';
const DEFAULT_MIXED_COUNT = 12;
const MAX_SUBTHEME_DIRECT_COUNT = 15;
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
    <svg class="icon-shift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
  arrowLeft: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M19 12H5"></path>
      <path d="m12 19-7-7 7-7"></path>
    </svg>
  `,
  refresh: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36"></path>
      <polyline points="21 3 21 9 15 9"></polyline>
    </svg>
  `,
  methods: `
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="7.5 5 19.5 12 7.5 19"></polygon>
    </svg>
  `,
  flashcards: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="14" height="13" rx="2.5"></rect>
      <path d="M7 7V5.5A2.5 2.5 0 0 1 9.5 3H19a2.5 2.5 0 0 1 2.5 2.5V15a2.5 2.5 0 0 1-2.5 2.5H17"></path>
    </svg>
  `,
  shuffle: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="16 3 21 3 21 8"></polyline>
      <line x1="4" y1="20" x2="21" y2="3"></line>
      <polyline points="21 16 21 21 16 21"></polyline>
      <line x1="15" y1="15" x2="21" y2="21"></line>
      <line x1="4" y1="4" x2="9" y2="9"></line>
    </svg>
  `,
  chevronDown: `
    <svg class="mistakes-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  `,
  link: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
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

function readSubthemeScores(quizId) {
  try {
    const raw = window.localStorage.getItem(`${SUBSCORES_STORAGE_PREFIX}${quizId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean = {};
    Object.entries(parsed).forEach(([key, val]) => {
      if (
        val &&
        typeof val === 'object' &&
        Number.isFinite(val.best) &&
        Number.isFinite(val.total) &&
        val.total > 0 &&
        val.best >= 0
      ) {
        clean[key] = {
          best: Math.min(Math.round(val.best), Math.round(val.total)),
          total: Math.round(val.total),
        };
      }
    });
    return clean;
  } catch {
    return {};
  }
}

function recordSubthemeScore(quizId, subthemeId, score, total) {
  if (!quizId || !subthemeId || total <= 0) return;
  try {
    const scores = readSubthemeScores(quizId);
    const prev = scores[subthemeId];
    const prevRatio = prev && prev.total > 0 ? prev.best / prev.total : -1;
    const nextRatio = score / total;
    if (!prev || nextRatio > prevRatio || (nextRatio === prevRatio && total >= prev.total)) {
      scores[subthemeId] = { best: score, total };
      window.localStorage.setItem(`${SUBSCORES_STORAGE_PREFIX}${quizId}`, JSON.stringify(scores));
    }
  } catch {
    // Ignore si stockage indisponible
  }
}

function deriveQuizIdFromUrl(quizUrl) {
  const file = String(quizUrl || '').split('/').pop() || '';
  return file.replace(/\.json$/i, '');
}

/**
 * Lit de manière synchrone la progression stockée d'un quiz pour l'afficher sur la carte du chapitre.
 */
export function getStoredQuizProgress(quizUrl) {
  const quizId = deriveQuizIdFromUrl(quizUrl);
  if (!quizId) return null;
  try {
    const rawTested = readIdSet(`${TESTED_STORAGE_PREFIX}${quizId}`, null).size;
    const rawMastered = readIdSet(`${MASTERED_STORAGE_PREFIX}${quizId}`, null).size;
    const rawTotal = window.localStorage.getItem(`${TOTAL_STORAGE_PREFIX}${quizId}`);
    const parsedTotal = rawTotal ? Number.parseInt(rawTotal, 10) : 0;
    const total = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;
    const tested = total > 0 ? Math.min(rawTested, total) : rawTested;
    const mastered = total > 0 ? Math.min(rawMastered, total) : rawMastered;
    return { mastered, tested, total };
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
 * Normalise la structure d'un quiz (schéma `subthemes` + `subthemeId`,
 * avec compatibilité ascendante pour l'ancien schéma `competences` + `competence`).
 */
function normalizeQuizData(raw) {
  const quizId = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : 'quiz';
  const rawSubthemes = Array.isArray(raw?.subthemes)
    ? raw.subthemes
    : Array.isArray(raw?.competences)
      ? raw.competences
      : [];

  const subthemes = [];
  const subthemeIds = new Set();

  rawSubthemes.forEach((st, idx) => {
    const id = typeof st?.id === 'string' && st.id.trim() ? st.id.trim() : `st-${idx + 1}`;
    if (subthemeIds.has(id)) return;
    subthemeIds.add(id);
    subthemes.push({
      id,
      titre: String(st?.titre || st?.nom || id).trim(),
      conseil: String(st?.conseil || '').trim(),
    });
  });

  const seenQuestionIds = new Set();
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map((q, index) => {
    let id = typeof q?.id === 'string' && q.id.trim() ? q.id.trim() : `${quizId}-q${index + 1}`;
    if (seenQuestionIds.has(id)) {
      let suffix = 2;
      while (seenQuestionIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    seenQuestionIds.add(id);

    const resolvedSubthemeId =
      (typeof q?.subthemeId === 'string' && q.subthemeId.trim()) ||
      (typeof q?.competence === 'string' && q.competence.trim()) ||
      '';

    if (resolvedSubthemeId && !subthemeIds.has(resolvedSubthemeId)) {
      subthemeIds.add(resolvedSubthemeId);
      subthemes.push({
        id: resolvedSubthemeId,
        titre: resolvedSubthemeId,
        conseil: '',
      });
    }

    return {
      ...q,
      id,
      subthemeId: resolvedSubthemeId,
    };
  });

  return {
    ...raw,
    id: quizId,
    subthemes,
    questions,
  };
}

function getSubthemeQuestions(quizData, subthemeId) {
  return quizData.questions.filter((q) => q.subthemeId === subthemeId);
}

/**
 * Uniquement les sous-thèmes possédant au moins 1 question sont affichés dans le Quiz.
 */
function getVisibleSubthemes(quizData) {
  return quizData.subthemes.filter((st) => getSubthemeQuestions(quizData, st.id).length > 0);
}

/**
 * Pioche `count` questions dans `pool` en équilibrant les sous-thèmes.
 */
function pickBalancedFromPool(pool, count, existingCounts = new Map()) {
  if (count <= 0 || pool.length === 0) return [];
  if (pool.length <= count) return shuffle(pool);

  const bySub = new Map();
  shuffle(pool).forEach((q) => {
    const key = q.subthemeId || '_default';
    if (!bySub.has(key)) {
      bySub.set(key, []);
    }
    bySub.get(key).push(q);
  });

  const subCounts = new Map(existingCounts);
  bySub.forEach((_, subId) => {
    if (!subCounts.has(subId)) subCounts.set(subId, 0);
  });

  const picked = [];

  while (picked.length < count) {
    const available = [...bySub.entries()]
      .filter(([, list]) => list.length > 0)
      .map(([subId]) => subId);

    if (available.length === 0) break;

    let minCount = Infinity;
    available.forEach((subId) => {
      const c = subCounts.get(subId) ?? 0;
      if (c < minCount) minCount = c;
    });

    const leastRepresented = shuffle(
      available.filter((subId) => (subCounts.get(subId) ?? 0) === minCount)
    );

    const chosenSub = leastRepresented[0];
    const nextQ = bySub.get(chosenSub).pop();
    picked.push(nextQ);
    subCounts.set(chosenSub, (subCounts.get(chosenSub) ?? 0) + 1);
  }

  return picked;
}

/**
 * Pioche strictement sans remise pour le mode « Bilan mélangé », persistée dans localStorage.
 */
function drawMixedWithoutReplacement(quizData) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  const seenKey = `${SEEN_STORAGE_PREFIX}${quizData.id}`;
  const testedKey = `${TESTED_STORAGE_PREFIX}${quizData.id}`;
  const targetCount = Math.min(
    quizData.nombreQuestionsSerie || DEFAULT_MIXED_COUNT,
    quizData.questions.length
  );

  const testedIds = readIdSet(testedKey, validIds);
  let seenIds = readIdSet(seenKey, validIds);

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
    const remainingFirst = shuffle(unseen);
    const remainingIds = new Set(remainingFirst.map((q) => q.id));

    const needed = targetCount - remainingFirst.length;
    let nextCycleExtras = [];

    if (needed > 0) {
      const existingCounts = new Map();
      remainingFirst.forEach((q) => {
        const key = q.subthemeId || '_default';
        existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
      });

      const refillPool = quizData.questions.filter((q) => !remainingIds.has(q.id));
      nextCycleExtras = shuffle(pickBalancedFromPool(refillPool, needed, existingCounts));
    }

    orderedSelected = shuffle([...remainingFirst, ...nextCycleExtras]);
  }

  const questions = orderedSelected.map((q) =>
    q.type === 'qcm' ? { ...q, choixMelanges: shuffle(q.choix) } : { ...q }
  );

  return { questions, cycleReset };
}

/**
 * Pioche et mélange systématiquement les questions d'un sous-thème donné.
 */
function drawSubthemeQuestions(quizData, subtheme, lastFirstQuestionId = null) {
  const pool = getSubthemeQuestions(quizData, subtheme.id);
  if (pool.length === 0) return { questions: [], cycleReset: false };

  let orderedSelected = [];
  let cycleReset = false;

  if (pool.length <= MAX_SUBTHEME_DIRECT_COUNT) {
    orderedSelected = shuffle(pool);
  } else {
    const validIds = new Set(pool.map((q) => q.id));
    const seenKey = `${SUBSEEN_STORAGE_PREFIX}${quizData.id}_${subtheme.id}`;
    const targetCount = Math.min(quizData.nombreQuestionsSerie || DEFAULT_MIXED_COUNT, pool.length);
    let seenIds = readIdSet(seenKey, validIds);
    if (seenIds.size >= validIds.size) {
      seenIds = new Set();
      writeIdSet(seenKey, seenIds);
    }

    const unseen = pool.filter((q) => !seenIds.has(q.id));
    if (unseen.length >= targetCount) {
      orderedSelected = shuffle(unseen).slice(0, targetCount);
    } else {
      cycleReset = seenIds.size > 0;
      const remainingFirst = shuffle(unseen);
      const remainingIds = new Set(remainingFirst.map((q) => q.id));
      const needed = targetCount - remainingFirst.length;
      const extras = shuffle(pool.filter((q) => !remainingIds.has(q.id))).slice(0, needed);
      orderedSelected = shuffle([...remainingFirst, ...extras]);
    }
  }

  // Évite de retomber immédiatement sur la même première question lorsqu'on relance le sous-thème
  if (lastFirstQuestionId && orderedSelected.length > 1 && orderedSelected[0].id === lastFirstQuestionId) {
    const swapIdx = 1 + Math.floor(Math.random() * (orderedSelected.length - 1));
    [orderedSelected[0], orderedSelected[swapIdx]] = [orderedSelected[swapIdx], orderedSelected[0]];
  }

  const questions = orderedSelected.map((q) =>
    q.type === 'qcm' ? { ...q, choixMelanges: shuffle(q.choix) } : { ...q }
  );

  return { questions, cycleReset };
}

function recordTestedQuestion(quizData, questionId, { mode = 'mixed', subthemeId = null } = {}) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  if (!validIds.has(questionId)) return getTestedCount(quizData);

  const testedKey = `${TESTED_STORAGE_PREFIX}${quizData.id}`;
  const testedIds = readIdSet(testedKey, validIds);
  const wasFirstFullCycle = testedIds.size < validIds.size;
  testedIds.add(questionId);
  writeIdSet(testedKey, testedIds);

  if (mode === 'mixed') {
    const seenKey = `${SEEN_STORAGE_PREFIX}${quizData.id}`;
    const seenIds = wasFirstFullCycle ? new Set(testedIds) : readIdSet(seenKey, validIds);
    seenIds.add(questionId);
    if (seenIds.size >= validIds.size) {
      writeIdSet(seenKey, new Set());
    } else {
      writeIdSet(seenKey, seenIds);
    }
  } else if (subthemeId) {
    const subPool = getSubthemeQuestions(quizData, subthemeId);
    if (subPool.length > MAX_SUBTHEME_DIRECT_COUNT) {
      const subValidIds = new Set(subPool.map((q) => q.id));
      const subSeenKey = `${SUBSEEN_STORAGE_PREFIX}${quizData.id}_${subthemeId}`;
      const subSeenIds = readIdSet(subSeenKey, subValidIds);
      subSeenIds.add(questionId);
      if (subSeenIds.size >= subValidIds.size) {
        writeIdSet(subSeenKey, new Set());
      } else {
        writeIdSet(subSeenKey, subSeenIds);
      }
    }
  }

  return testedIds.size;
}

function recordMasteredQuestion(quizData, questionId) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  if (!validIds.has(questionId)) return 0;

  const masteredKey = `${MASTERED_STORAGE_PREFIX}${quizData.id}`;
  const masteredIds = readIdSet(masteredKey, validIds);
  masteredIds.add(questionId);
  writeIdSet(masteredKey, masteredIds);
  return masteredIds.size;
}

function getTestedIdSet(quizData) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  return readIdSet(`${TESTED_STORAGE_PREFIX}${quizData.id}`, validIds);
}

function getMasteredIdSet(quizData) {
  const validIds = new Set(quizData.questions.map((q) => q.id));
  return readIdSet(`${MASTERED_STORAGE_PREFIX}${quizData.id}`, validIds);
}

function getTestedCount(quizData) {
  return getTestedIdSet(quizData).size;
}

function resetQuizProgress(quizData) {
  if (!quizData?.id) return;
  try {
    window.localStorage.removeItem(`${MASTERED_STORAGE_PREFIX}${quizData.id}`);
    window.localStorage.removeItem(`${TESTED_STORAGE_PREFIX}${quizData.id}`);
    window.localStorage.removeItem(`${SEEN_STORAGE_PREFIX}${quizData.id}`);
    window.localStorage.removeItem(`${SUBSCORES_STORAGE_PREFIX}${quizData.id}`);
    const subPrefix = `${SUBSEEN_STORAGE_PREFIX}${quizData.id}_`;
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(subPrefix)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Stockage local indisponible
  }
}

function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1n;
}

function parseFractionSpec(raw) {
  if (raw && typeof raw === 'object' && raw.num !== undefined && raw.den !== undefined) {
    const num = Number.parseInt(String(raw.num).trim(), 10);
    const den = Number.parseInt(String(raw.den).trim(), 10);
    if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den === 0) return null;
    return den < 0 ? { num: -num, den: -den } : { num, den };
  }
  const str = String(raw ?? '')
    .trim()
    .replace(/−/g, '-')
    .replace(/\s+/g, '');
  const m = str.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
  if (m) {
    const num = Number.parseInt(m[1], 10);
    const den = Number.parseInt(m[2], 10);
    if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den === 0) return null;
    return den < 0 ? { num: -num, den: -den } : { num, den };
  }
  if (/^-?\d+$/.test(str)) {
    const num = Number.parseInt(str, 10);
    if (!Number.isSafeInteger(num)) return null;
    return { num, den: 1 };
  }
  return null;
}

function formatFractionLatex(frac) {
  if (!frac) return '';
  const { num, den } = frac;
  if (den === 1) return `$${num}$`;
  if (num < 0) return `$-\\dfrac{${Math.abs(num)}}{${den}}$`;
  return `$\\dfrac{${num}}{${den}}$`;
}

function formatAnswerDisplay(question, value) {
  if (question.type === 'vrai-faux') {
    return value === true ? 'Vrai' : 'Faux';
  }
  if (question.type === 'droite-graduee' || question.type === 'numerique') {
    return formatFrenchNumber(value);
  }
  if (question.type === 'fraction') {
    const parsed = parseFractionSpec(value);
    return parsed ? formatFractionLatex(parsed) : String(value);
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

export function createQuizModule({ onProgressChange, onOpenMethods, onOpenFlashcards } = {}) {
  const overlay = document.getElementById('quiz-overlay');
  const dialog = document.getElementById('quiz-dialog');
  const backBtn = document.getElementById('quiz-back');
  const kickerEl = document.getElementById('quiz-kicker');
  const titleEl = document.getElementById('quiz-title');
  const counterEl = document.getElementById('quiz-counter');
  const shareBtn = document.getElementById('quiz-share-btn');
  const progressFillEl = document.getElementById('quiz-progress-fill');
  const closeBtn = document.getElementById('quiz-close');
  const bodyEl = document.getElementById('quiz-body');

  const cache = new Map();

  let isOpen = false;
  let openRequestId = 0;
  let lastTriggerEl = null;
  let currentContext = null; // { niveau, chapitre }
  let currentQuiz = null;
  let view = 'hub'; // 'hub' | 'question' | 'summary'
  let session = null;
  let activeCalcTrigger = null;
  let resetConfirmTimer = null;
  let shareResetTimer = null;

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
    }
  }

  function buildQuizShareUrl(subthemeId = null) {
    if (!currentContext?.niveau || !currentContext?.chapitre) return '';
    const base = window.location.href.split('#')[0];
    const niv = currentContext.niveau.id;
    const chNum = String(currentContext.chapitre.numero).padStart(2, '0');
    const suffix = subthemeId ? `/${encodeURIComponent(subthemeId)}` : '';
    return `${base}#${niv}/ch${chNum}/quiz${suffix}`;
  }

  function getHeaderShareDescriptor() {
    if (view !== 'hub' && session) {
      const isSub =
        (session.mode === 'subtheme' || (session.mode === 'retry' && session.originMode === 'subtheme')) &&
        session.subtheme;
      if (isSub) {
        return {
          subthemeId: session.subtheme.id,
          label: `Copier le lien direct vers « ${session.subtheme.titre} »`,
          toast: 'Lien du savoir-faire copié',
        };
      }
      return {
        subthemeId: 'bilan',
        label: 'Copier le lien direct vers le bilan mélangé',
        toast: 'Lien du bilan mélangé copié',
      };
    }
    return {
      subthemeId: null,
      label: 'Copier le lien direct vers ce quiz',
      toast: 'Lien du quiz copié',
    };
  }

  function syncQuizShareButton() {
    if (dialog) {
      dialog.dataset.quizView = view;
    }
    if (!shareBtn) return;
    const desc = getHeaderShareDescriptor();
    if (!shareBtn.classList.contains('is-copied')) {
      shareBtn.title = desc.label;
      shareBtn.setAttribute('aria-label', desc.label);
    }
  }

  function isCalculatorAllowed(question) {
    if (typeof question?.calculatrice === 'boolean') return question.calculatrice;
    if (typeof currentQuiz?.calculatrice === 'boolean') return currentQuiz.calculatrice;
    return true;
  }

  function isNegativeAllowed(question) {
    if (typeof question?.autoriserNegatif === 'boolean') return question.autoriserNegatif;
    if (typeof currentQuiz?.autoriserNegatif === 'boolean') return currentQuiz.autoriserNegatif;
    return false;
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

  function setBackVisible(visible) {
    if (!backBtn) return;
    backBtn.hidden = !visible;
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
    const data = normalizeQuizData(raw);
    storeQuizTotal(data);
    // Nettoie d'éventuels anciens identifiants si la banque a été modifiée
    const validIds = new Set(data.questions.map((q) => q.id));
    writeIdSet(`${TESTED_STORAGE_PREFIX}${data.id}`, readIdSet(`${TESTED_STORAGE_PREFIX}${data.id}`, validIds));
    writeIdSet(`${MASTERED_STORAGE_PREFIX}${data.id}`, readIdSet(`${MASTERED_STORAGE_PREFIX}${data.id}`, validIds));
    writeIdSet(`${SEEN_STORAGE_PREFIX}${data.id}`, readIdSet(`${SEEN_STORAGE_PREFIX}${data.id}`, validIds));
    if (typeof onProgressChange === 'function') {
      onProgressChange();
    }
    cache.set(url, data);
    return data;
  }

  function prefetchQuiz(url) {
    if (!url || cache.has(url)) return;
    loadQuizData(url).catch(() => {
      // Préchargement silencieux
    });
  }

  const lastSubthemeFirstQuestion = new Map();

  function startSubthemeSeries(subtheme, { notify = false } = {}) {
    if (!currentQuiz || !subtheme) return;
    const subKey = `${currentQuiz.id}:${subtheme.id}`;
    const { questions, cycleReset } = drawSubthemeQuestions(
      currentQuiz,
      subtheme,
      lastSubthemeFirstQuestion.get(subKey) || null
    );
    if (questions.length === 0) return;
    lastSubthemeFirstQuestion.set(subKey, questions[0].id);

    const subthemeMap = new Map(currentQuiz.subthemes.map((st) => [st.id, st]));

    view = 'question';
    session = {
      mode: 'subtheme',
      subtheme,
      questions,
      subthemeMap,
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

  function startMixedSeries({ notify = false } = {}) {
    if (!currentQuiz || currentQuiz.questions.length === 0) return;

    const { questions, cycleReset } = drawMixedWithoutReplacement(currentQuiz);
    const subthemeMap = new Map(currentQuiz.subthemes.map((st) => [st.id, st]));

    view = 'question';
    session = {
      mode: 'mixed',
      subtheme: null,
      questions,
      subthemeMap,
      index: 0,
      selectedValue: null,
      validated: false,
      results: [],
    };

    renderQuestion({ slideForward: false });

    if (notify) {
      showToast(
        cycleReset
          ? `Nouveau cycle · ${questions.length} questions mélangées`
          : `Nouveau bilan de ${questions.length} questions prêt`
      );
    }
  }

  function startRetryMistakesSeries(mistakeQuestions, { originMode = 'mixed', originSubtheme = null } = {}) {
    if (!currentQuiz || !Array.isArray(mistakeQuestions) || mistakeQuestions.length === 0) return;

    const questions = shuffle(mistakeQuestions).map((q) =>
      q.type === 'qcm' ? { ...q, choixMelanges: shuffle(q.choix) } : { ...q }
    );
    const subthemeMap = new Map(currentQuiz.subthemes.map((st) => [st.id, st]));

    view = 'question';
    session = {
      mode: 'retry',
      originMode,
      subtheme: originSubtheme,
      questions,
      subthemeMap,
      index: 0,
      selectedValue: null,
      validated: false,
      results: [],
    };

    renderQuestion({ slideForward: false });
    showToast(
      questions.length > 1
        ? `Reprise de tes ${questions.length} erreurs`
        : 'Reprise de ton erreur'
    );
  }

  function renderHub() {
    if (!currentQuiz || !currentContext) return;

    window.clearTimeout(resetConfirmTimer);
    resetConfirmTimer = null;
    calculator.close();
    calculator.reset();
    activeCalcTrigger = null;
    session = null;
    view = 'hub';

    const { niveau, chapitre } = currentContext;
    const visibleSubthemes = getVisibleSubthemes(currentQuiz);

    // Repli sécurité si un fichier ne déclare aucun sous-thème
    if (visibleSubthemes.length === 0 && currentQuiz.questions.length > 0) {
      startMixedSeries();
      return;
    }

    const totalQuestions = currentQuiz.questions.length;
    const masteredIds = getMasteredIdSet(currentQuiz);
    const masteredCount = masteredIds.size;
    const testedCount = getTestedCount(currentQuiz);
    const subScores = readSubthemeScores(currentQuiz.id);
    const hasProgress =
      masteredCount > 0 || testedCount > 0 || Object.keys(subScores).length > 0;

    setBackVisible(false);
    syncQuizShareButton();
    kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Quiz`;
    titleEl.textContent = chapitre.titre;
    counterEl.textContent =
      masteredCount > 0
        ? `${masteredCount} / ${totalQuestions} maîtrisées`
        : `${totalQuestions} ${totalQuestions > 1 ? 'questions' : 'question'}`;
    setProgressRatio(totalQuestions > 0 ? masteredCount / totalQuestions : 0);

    const hub = document.createElement('div');
    hub.className = 'quiz-hub quiz-stage';

    // 1. Liste des sous-thèmes avec questions uniquement
    if (visibleSubthemes.length > 0) {
      const section = document.createElement('section');
      section.className = 'quiz-hub-section';

      const sectionHead = document.createElement('div');
      sectionHead.className = 'quiz-hub-section-head';
      sectionHead.innerHTML = `<h4 class="quiz-hub-kicker">S'entraîner par savoir-faire</h4>`;

      if (hasProgress) {
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'quiz-hub-reset-btn';
        resetBtn.id = 'quiz-hub-reset';
        resetBtn.setAttribute('aria-label', 'Réinitialiser la progression de ce quiz');
        resetBtn.innerHTML = `${ICONS.refresh}<span>Réinitialiser</span>`;

        let confirming = false;
        resetBtn.addEventListener('click', () => {
          hapticTap();
          if (!confirming) {
            confirming = true;
            resetBtn.classList.add('is-confirming');
            resetBtn.innerHTML = `${ICONS.refresh}<span>Confirmer ?</span>`;
            window.clearTimeout(resetConfirmTimer);
            resetConfirmTimer = window.setTimeout(() => {
              confirming = false;
              if (resetBtn.isConnected) {
                resetBtn.classList.remove('is-confirming');
                resetBtn.innerHTML = `${ICONS.refresh}<span>Réinitialiser</span>`;
              }
            }, 4000);
            return;
          }
          window.clearTimeout(resetConfirmTimer);
          resetConfirmTimer = null;
          resetQuizProgress(currentQuiz);
          if (typeof onProgressChange === 'function') {
            onProgressChange();
          }
          renderHub();
          showToast('Progression du quiz réinitialisée');
        });

        sectionHead.appendChild(resetBtn);
      }

      section.appendChild(sectionHead);

      const list = document.createElement('div');
      list.className = 'quiz-subthemes-list';

      visibleSubthemes.forEach((st, idx) => {
        const stQuestions = getSubthemeQuestions(currentQuiz, st.id);
        const qCount = stQuestions.length;
        const stMastered = stQuestions.filter((q) => masteredIds.has(q.id)).length;
        const isComplete = stMastered >= qCount;
        const ratio = stMastered / qCount;
        const bestEntry = subScores[st.id];
        const indexStr = String(idx + 1).padStart(2, '0');

        const metaParts = [`<span>${qCount} ${qCount > 1 ? 'questions' : 'question'}</span>`];
        if (stMastered > 0) {
          metaParts.push(
            `<span class="quiz-subtheme-dot" aria-hidden="true">·</span><span class="quiz-subtheme-progress-label${isComplete ? ' is-done' : ''}">${stMastered} / ${qCount} maîtrisées</span>`
          );
        }
        if (bestEntry && bestEntry.total > 0) {
          metaParts.push(
            `<span class="quiz-subtheme-dot" aria-hidden="true">·</span><span class="quiz-subtheme-score">Meilleur : ${bestEntry.best}/${bestEntry.total}</span>`
          );
        }

        const progressHtml =
          stMastered > 0
            ? `
              <span class="quiz-subtheme-bar" aria-hidden="true">
                <span class="quiz-subtheme-bar-fill${isComplete ? ' is-done' : ''}" style="--ratio: ${ratio}"></span>
              </span>
            `
            : '';

        const row = document.createElement('div');
        row.className = 'quiz-subtheme-row';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `quiz-subtheme-card${isComplete ? ' is-done' : ''}`;
        btn.innerHTML = `
          <span class="quiz-subtheme-index${isComplete ? ' is-done' : ''}" aria-hidden="true">${
            isComplete ? ICONS.check : indexStr
          }</span>
          <span class="quiz-subtheme-copy">
            <span class="quiz-subtheme-title">${escapeHtml(st.titre)}</span>
            <span class="quiz-subtheme-meta">${metaParts.join('')}</span>
            ${progressHtml}
          </span>
          <span class="quiz-subtheme-arrow" aria-hidden="true">${ICONS.arrowRight}</span>
        `;
        btn.addEventListener('click', () => {
          hapticTap();
          startSubthemeSeries(st);
        });

        const copySubBtn = document.createElement('button');
        copySubBtn.type = 'button';
        copySubBtn.className = 'quiz-subtheme-copy-btn';
        const copyLabel = `Copier le lien direct vers « ${st.titre} »`;
        copySubBtn.setAttribute('aria-label', copyLabel);
        copySubBtn.title = copyLabel;
        copySubBtn.innerHTML = ICONS.link;
        let subCopyTimer = null;
        copySubBtn.addEventListener('click', async () => {
          hapticTap();
          const url = buildQuizShareUrl(st.id);
          if (!url) return;
          await copyText(url);
          copySubBtn.classList.add('is-copied');
          copySubBtn.innerHTML = ICONS.check;
          showToast('Lien du savoir-faire copié');
          window.clearTimeout(subCopyTimer);
          subCopyTimer = window.setTimeout(() => {
            if (copySubBtn.isConnected) {
              copySubBtn.classList.remove('is-copied');
              copySubBtn.innerHTML = ICONS.link;
            }
          }, 1600);
        });

        row.append(btn, copySubBtn);
        list.appendChild(row);
      });

      section.appendChild(list);
      hub.appendChild(section);
    }

    // 2. Mode « Bilan mélangé »
    if (totalQuestions > 0) {
      const mixedCount = Math.min(
        currentQuiz.nombreQuestionsSerie || DEFAULT_MIXED_COUNT,
        totalQuestions
      );
      const mixedCard = document.createElement('section');
      mixedCard.className = 'quiz-mixed-card';
      mixedCard.setAttribute('aria-label', 'Bilan mélangé du chapitre');

      const mixedInfo = document.createElement('div');
      mixedInfo.className = 'quiz-mixed-info';
      mixedInfo.innerHTML = `
        <span class="quiz-mixed-icon" aria-hidden="true">${ICONS.shuffle}</span>
        <div class="quiz-mixed-copy">
          <div class="quiz-mixed-heading">
            <h4 class="quiz-mixed-title">Bilan mélangé</h4>
            <span class="quiz-mixed-badge">${mixedCount} questions</span>
          </div>
          <p class="quiz-mixed-desc">Questions aléatoires sur tous les savoir-faire du chapitre, en conditions de contrôle.</p>
        </div>
      `;

      const mixedBtn = document.createElement('button');
      mixedBtn.type = 'button';
      mixedBtn.className = 'quiz-btn quiz-btn--primary quiz-mixed-btn';
      mixedBtn.id = 'quiz-mixed-launch';
      mixedBtn.innerHTML = `<span>Lancer</span>${ICONS.arrowRight}`;
      mixedBtn.addEventListener('click', () => {
        hapticTap();
        startMixedSeries();
      });

      mixedCard.append(mixedInfo, mixedBtn);
      hub.appendChild(mixedCard);
    }

    bodyEl.replaceChildren(hub);
    bodyEl.scrollTop = 0;
  }

  async function open({ niveau, chapitre, triggerEl, initialSubthemeId = null }) {
    const reqId = ++openRequestId;
    lastTriggerEl = triggerEl || null;
    currentContext = { niveau, chapitre };

    setBackVisible(false);
    kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Quiz`;
    titleEl.textContent = chapitre.titre;
    counterEl.textContent = '';
    setProgressRatio(0);
    syncQuizShareButton();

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
        closeBtn.focus({ preventScroll: true });
      });
    };

    // Charge les questions avant d'ouvrir la modale (évite le saut de hauteur & freeze du flou Safari)
    let slowTimer = null;
    if (!cache.has(chapitre.quiz)) {
      slowTimer = window.setTimeout(() => {
        if (!isOpen || reqId !== openRequestId || overlay.classList.contains('is-open')) return;
        bodyEl.innerHTML = `<div class="quiz-card"><p class="empty-desc" style="margin:0">Chargement du quiz…</p></div>`;
        revealOverlay();
      }, 140);
    }

    try {
      currentQuiz = await loadQuizData(chapitre.quiz);
      if (slowTimer) window.clearTimeout(slowTimer);
      if (!isOpen || reqId !== openRequestId) return;

      const targetSub = typeof initialSubthemeId === 'string' ? initialSubthemeId.trim() : '';
      if (targetSub === 'bilan' || targetSub === 'mixed') {
        startMixedSeries();
      } else if (targetSub) {
        const matchedSt = getVisibleSubthemes(currentQuiz).find((st) => st.id === targetSub);
        if (matchedSt) {
          startSubthemeSeries(matchedSt);
        } else {
          renderHub();
        }
      } else {
        renderHub();
      }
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
    window.clearTimeout(resetConfirmTimer);
    resetConfirmTimer = null;
    window.clearTimeout(shareResetTimer);
    shareResetTimer = null;
    if (shareBtn) shareBtn.classList.remove('is-copied');
    calculator.close();
    calculator.reset();
    activeCalcTrigger = null;
    session = null;
    view = 'hub';
    setBackVisible(false);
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

  const DECIMAL_VALUE_RE = /^-?\d+(?:[.,]\d+)?$/;

  function sanitizeDecimalInput(nextRaw) {
    const raw = String(nextRaw ?? '').replace(/−/g, '-').replace(/\s+/g, '');
    const isNeg = raw.startsWith('-');
    let sepSeen = false;
    let body = '';
    for (const ch of raw) {
      if (ch >= '0' && ch <= '9') {
        body += ch;
      } else if ((ch === ',' || ch === '.') && !sepSeen) {
        sepSeen = true;
        body += ch;
      }
    }
    return isNeg ? `-${body}` : body;
  }

  function parseDecimalAnswer(rawValue) {
    const cleaned = String(rawValue ?? '').replace(/\s+/g, '').replace(/−/g, '-');
    if (!DECIMAL_VALUE_RE.test(cleaned)) return null;
    const parsed = Number(cleaned.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }

  function checkAnswer(question, rawValue) {
    if (question.type === 'numerique') {
      const parsed = parseDecimalAnswer(rawValue);
      if (parsed === null) return { valid: false, isCorrect: false, parsed: null };
      const expected = Number(question.reponse);
      return {
        valid: true,
        isCorrect: Math.abs(parsed - expected) < 1e-9,
        parsed,
      };
    }
    if (question.type === 'fraction') {
      if (!rawValue || typeof rawValue !== 'object') {
        return { valid: false, isCorrect: false, parsed: null };
      }
      const numStr = String(rawValue.num ?? '').replace(/\s+/g, '').replace(/−/g, '-');
      const denStr = String(rawValue.den ?? '').replace(/\s+/g, '').replace(/−/g, '-');
      if (!/^-?\d+$/.test(numStr) || !/^-?\d+$/.test(denStr)) {
        return { valid: false, isCorrect: false, parsed: null };
      }
      let gNum = Number.parseInt(numStr, 10);
      let gDen = Number.parseInt(denStr, 10);
      if (!Number.isSafeInteger(gNum) || !Number.isSafeInteger(gDen) || gDen === 0) {
        return { valid: false, isCorrect: false, parsed: null };
      }
      if (gDen < 0) {
        gNum = -gNum;
        gDen = -gDen;
      }
      const expected = parseFractionSpec(question.reponse);
      if (!expected) {
        return { valid: false, isCorrect: false, parsed: null };
      }
      const isEqual = BigInt(gNum) * BigInt(expected.den) === BigInt(expected.num) * BigInt(gDen);
      const parsed = { num: gNum, den: gDen };
      if (isEqual && question.irreductible === true) {
        const g = gcdBigInt(BigInt(gNum), BigInt(gDen));
        if (g > 1n) {
          return {
            valid: true,
            isCorrect: false,
            parsed,
            detailMessage:
              "Ta fraction est bien égale à la bonne réponse, mais elle n'est pas encore irréductible : tu peux encore simplifier le numérateur et le dénominateur.",
          };
        }
      }
      return { valid: true, isCorrect: isEqual, parsed };
    }
    if (question.type === 'droite-graduee') {
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
        return { valid: false, isCorrect: false, parsed: null };
      }
      const expected = Number(question.reponse);
      return {
        valid: true,
        isCorrect: Math.abs(rawValue - expected) < 1e-9,
        parsed: rawValue,
      };
    }
    if (question.type === 'geometrie-outils') {
      if (!rawValue || typeof rawValue !== 'object' || typeof rawValue.isCorrect !== 'boolean') {
        return { valid: false, isCorrect: false, parsed: null };
      }
      return {
        valid: true,
        isCorrect: rawValue.isCorrect,
        parsed: rawValue.summaryGiven || (rawValue.isCorrect ? question.reponse : 'Positionnement imprécis'),
        detailMessage: rawValue.detailMessage || '',
        tipMessage: rawValue.tipMessage || '',
        rawEvaluation: rawValue,
      };
    }
    return {
      valid: rawValue !== null && rawValue !== undefined,
      isCorrect: rawValue === question.reponse,
      parsed: rawValue,
    };
  }

  function renderQuestion({ slideForward = true } = {}) {
    const q = getCurrentQuestion();
    if (!q) {
      renderSummary();
      return;
    }

    // Vide la ligne active à chaque nouvelle question (conserve l'historique durant la session)
    // et referme automatiquement la calculatrice si la question suivante ne l'autorise pas
    calculator.clearLine();
    const allowCalc = isCalculatorAllowed(q);
    if (!allowCalc) {
      calculator.close();
    }

    const total = session.questions.length;
    const stepNum = session.index + 1;
    const subtheme = session.subthemeMap.get(q.subthemeId);

    const hasHub = getVisibleSubthemes(currentQuiz).length > 0;
    setBackVisible(hasHub);
    syncQuizShareButton();

    if (currentContext) {
      const { niveau, chapitre } = currentContext;
      if (session.mode === 'retry') {
        kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Reprise des erreurs`;
        titleEl.textContent = session.subtheme ? session.subtheme.titre : chapitre.titre;
      } else if (session.mode === 'subtheme' && session.subtheme) {
        kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Savoir-faire`;
        titleEl.textContent = session.subtheme.titre;
      } else {
        kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Bilan mélangé`;
        titleEl.textContent = chapitre.titre;
      }
    }

    counterEl.textContent = `Question ${stepNum} / ${total}`;
    setProgressRatio((session.index + (session.validated ? 1 : 0)) / total);

    const stage = document.createElement('div');
    stage.className = slideForward ? 'quiz-stage quiz-stage--slide' : 'quiz-stage';

    const card = document.createElement('div');
    card.className = 'quiz-card';
    card.dataset.questionId = q.id;

    // Badge savoir-faire
    if (subtheme) {
      const compPill = document.createElement('div');
      compPill.className = 'quiz-competence-pill';
      compPill.textContent = subtheme.titre;
      card.appendChild(compPill);
    }

    // Énoncé
    const prompt = document.createElement('p');
    prompt.className = 'quiz-prompt';
    prompt.innerHTML = formatMathHtml(q.enonce);
    card.appendChild(prompt);

    // Figure géométrique SVG optionnelle (cliquable pour agrandir)
    if (q.svg) {
      const fig = document.createElement('figure');
      fig.className = 'geo-figure geo-figure--quiz';
      fig.tabIndex = 0;
      fig.setAttribute('role', 'button');
      fig.setAttribute('aria-label', 'Agrandir la figure');
      fig.title = 'Toucher ou cliquer pour agrandir';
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
    let fractionNumInput = null;
    let syncGeoActionBtn = null;
    session.interactiveWidget = null;
    session.geoToolWidget = null;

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
      label.textContent = 'Saisis un nombre :';

      numericInput = document.createElement('input');
      numericInput.id = 'quiz-numeric-input';
      numericInput.className = 'quiz-number-input';
      numericInput.type = 'text';
      numericInput.inputMode = 'decimal';
      numericInput.autocomplete = 'off';
      numericInput.placeholder = 'Ta réponse…';

      const syncNumericValue = (nextRaw) => {
        const cleaned = sanitizeDecimalInput(nextRaw);
        if (numericInput.value !== cleaned) {
          numericInput.value = cleaned;
        }
        session.selectedValue = cleaned;
        if (validateBtn) validateBtn.disabled = !DECIMAL_VALUE_RE.test(cleaned);
      };

      numericInput.addEventListener('input', () => {
        if (session.validated) return;
        syncNumericValue(numericInput.value);
      });

      numericInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !session.validated && DECIMAL_VALUE_RE.test(numericInput.value.trim())) {
          event.preventDefault();
          validateCurrentAnswer(card, feedbackSlot, actionsRow);
        }
      });

      if (isNegativeAllowed(q)) {
        const inputRow = document.createElement('div');
        inputRow.className = 'quiz-number-input-row';

        const signBtn = document.createElement('button');
        signBtn.type = 'button';
        signBtn.id = 'quiz-sign-toggle';
        signBtn.className = 'quiz-sign-btn';
        signBtn.textContent = '+/−';
        signBtn.setAttribute('aria-label', 'Changer le signe du nombre');
        signBtn.title = 'Changer le signe (+ / −)';
        signBtn.addEventListener('click', () => {
          if (session.validated) return;
          hapticTap();
          const cur = numericInput.value;
          syncNumericValue(cur.startsWith('-') ? cur.slice(1) : `-${cur}`);
          numericInput.focus({ preventScroll: true });
        });

        inputRow.append(numericInput, signBtn);
        field.append(label, inputRow);
      } else {
        field.append(label, numericInput);
      }
      card.appendChild(field);
    } else if (q.type === 'fraction') {
      const field = document.createElement('div');
      field.className = 'quiz-fraction-field';

      const label = document.createElement('p');
      label.className = 'quiz-number-label';
      label.textContent = q.irreductible
        ? 'Saisis la fraction irréductible :'
        : 'Saisis la fraction :';

      const row = document.createElement('div');
      row.className = 'quiz-fraction-row';

      const stack = document.createElement('div');
      stack.className = 'quiz-fraction-stack';

      const numInput = document.createElement('input');
      numInput.id = 'quiz-frac-num';
      numInput.className = 'quiz-fraction-input';
      numInput.type = 'text';
      numInput.inputMode = 'numeric';
      numInput.autocomplete = 'off';
      numInput.placeholder = 'Num.';
      numInput.setAttribute('aria-label', 'Numérateur');
      fractionNumInput = numInput;

      const bar = document.createElement('span');
      bar.className = 'quiz-fraction-bar';
      bar.setAttribute('aria-hidden', 'true');

      const denInput = document.createElement('input');
      denInput.id = 'quiz-frac-den';
      denInput.className = 'quiz-fraction-input';
      denInput.type = 'text';
      denInput.inputMode = 'numeric';
      denInput.autocomplete = 'off';
      denInput.placeholder = 'Dén.';
      denInput.setAttribute('aria-label', 'Dénominateur');

      const hintEl = document.createElement('p');
      hintEl.className = 'quiz-fraction-hint';
      hintEl.hidden = true;
      hintEl.textContent = 'Le dénominateur ne peut pas être égal à 0.';

      const cleanInt = (val, allowMinus) => {
        const s = String(val ?? '').replace(/−/g, '-');
        const neg = allowMinus && s.startsWith('-');
        const digits = s.replace(/[^\d]/g, '');
        return neg ? `-${digits}` : digits;
      };

      const isFractionReady = () => {
        const n = numInput.value.trim();
        const d = denInput.value.trim();
        if (!/^-?\d+$/.test(n) || !/^\d+$/.test(d)) return false;
        return Number.parseInt(d, 10) !== 0;
      };

      const syncFractionValue = () => {
        const cleanedNum = cleanInt(numInput.value, true);
        if (numInput.value !== cleanedNum) numInput.value = cleanedNum;
        const cleanedDen = cleanInt(denInput.value, false);
        if (denInput.value !== cleanedDen) denInput.value = cleanedDen;

        const isZeroDen = /^\d+$/.test(cleanedDen) && Number.parseInt(cleanedDen, 10) === 0;
        hintEl.hidden = !isZeroDen;
        denInput.classList.toggle('is-invalid-zero', isZeroDen);

        session.selectedValue = { num: cleanedNum, den: cleanedDen };
        if (validateBtn) validateBtn.disabled = !isFractionReady();
      };

      numInput.addEventListener('input', () => {
        if (session.validated) return;
        syncFractionValue();
      });
      denInput.addEventListener('input', () => {
        if (session.validated) return;
        syncFractionValue();
      });

      numInput.addEventListener('keydown', (event) => {
        if (session.validated) return;
        if (event.key === '/' || event.key === 'ArrowDown') {
          event.preventDefault();
          denInput.focus({ preventScroll: true });
          return;
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          if (!denInput.value.trim()) {
            denInput.focus({ preventScroll: true });
          } else if (isFractionReady()) {
            validateCurrentAnswer(card, feedbackSlot, actionsRow);
          }
        }
      });

      denInput.addEventListener('keydown', (event) => {
        if (session.validated) return;
        if (event.key === 'ArrowUp' || (event.key === 'Backspace' && denInput.value === '')) {
          event.preventDefault();
          numInput.focus({ preventScroll: true });
          return;
        }
        if (event.key === 'Enter' && isFractionReady()) {
          event.preventDefault();
          validateCurrentAnswer(card, feedbackSlot, actionsRow);
        }
      });

      stack.append(numInput, bar, denInput);

      if (isNegativeAllowed(q)) {
        const signBtn = document.createElement('button');
        signBtn.type = 'button';
        signBtn.id = 'quiz-sign-toggle';
        signBtn.className = 'quiz-sign-btn';
        signBtn.textContent = '+/−';
        signBtn.setAttribute('aria-label', 'Changer le signe de la fraction');
        signBtn.title = 'Changer le signe (+ / −)';
        signBtn.addEventListener('click', () => {
          if (session.validated) return;
          hapticTap();
          const cur = numInput.value;
          numInput.value = cur.startsWith('-') ? cur.slice(1) : `-${cur}`;
          syncFractionValue();
          numInput.focus({ preventScroll: true });
        });
        row.append(signBtn, stack);
      } else {
        row.append(stack);
      }

      field.append(label, row, hintEl);
      card.appendChild(field);
    } else if (q.type === 'droite-graduee' && q.droite) {
      const widget = createNumberLineExercise({
        droite: q.droite,
        onChange: (val) => {
          if (session.validated) return;
          session.selectedValue = val;
          if (validateBtn) validateBtn.disabled = false;
        },
        onSubmit: () => {
          if (!session.validated && session.selectedValue !== null) {
            validateCurrentAnswer(card, feedbackSlot, actionsRow);
          }
        },
      });
      session.interactiveWidget = widget;
      card.appendChild(widget.element);
    } else if (q.type === 'geometrie-outils' && q.scene) {
      const geoWidget = createGeoToolsExercise({
        mode: q.mode,
        scene: q.scene,
        onStateChange: () => {
          if (typeof syncGeoActionBtn === 'function') syncGeoActionBtn();
        },
      });
      session.geoToolWidget = geoWidget;
      card.appendChild(geoWidget.element);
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

    if (q.type === 'geometrie-outils' && session.geoToolWidget) {
      syncGeoActionBtn = () => {
        if (session.validated || !validateBtn || !session.geoToolWidget) return;
        const st = session.geoToolWidget.getActionState();
        validateBtn.textContent = st.label;
        validateBtn.disabled = st.disabled;
      };
      syncGeoActionBtn();
      validateBtn.addEventListener('click', () => {
        if (session.validated || !session.geoToolWidget) return;
        const res = session.geoToolWidget.handlePrimaryAction();
        if (res.consumed) {
          syncGeoActionBtn();
          return;
        }
        if (res.evaluation) {
          session.selectedValue = res.evaluation;
          validateCurrentAnswer(card, feedbackSlot, actionsRow);
        }
      });
    } else {
      validateBtn.addEventListener('click', () => {
        validateCurrentAnswer(card, feedbackSlot, actionsRow);
      });
    }

    actionsRow.appendChild(validateBtn);
    card.appendChild(actionsRow);
    stage.appendChild(card);
    bodyEl.replaceChildren(stage);
    bodyEl.scrollTop = 0;
    syncCalculatorUI();

    const firstTextInput = numericInput || fractionNumInput;
    if (firstTextInput && !calculator.isOpen()) {
      window.requestAnimationFrame(() => firstTextInput.focus());
    }
  }

  function validateCurrentAnswer(card, feedbackSlot, actionsRow) {
    if (session.validated) return;
    const q = getCurrentQuestion();
    const checkRes = checkAnswer(q, session.selectedValue);
    const { valid, isCorrect, parsed } = checkRes;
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
    recordTestedQuestion(currentQuiz, q.id, {
      mode: session.mode,
      subthemeId: session.subtheme?.id || q.subthemeId,
    });
    if (isCorrect) {
      recordMasteredQuestion(currentQuiz, q.id);
    }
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
      const signBtn = card.querySelector('#quiz-sign-toggle');
      if (signBtn) {
        signBtn.disabled = true;
      }
    } else if (q.type === 'fraction') {
      const nInput = card.querySelector('#quiz-frac-num');
      const dInput = card.querySelector('#quiz-frac-den');
      [nInput, dInput].forEach((inp) => {
        if (inp) {
          inp.disabled = true;
          inp.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
        }
      });
      const signBtn = card.querySelector('#quiz-sign-toggle');
      if (signBtn) {
        signBtn.disabled = true;
      }
    } else if (q.type === 'droite-graduee') {
      session.interactiveWidget?.lock({
        given: parsed,
        expected: q.reponse,
        isCorrect,
      });
    } else if (q.type === 'geometrie-outils') {
      session.geoToolWidget?.lock(checkRes.rawEvaluation);
    }

    // Affichage immédiat du corrigé
    const fb = document.createElement('div');
    fb.className = `quiz-feedback ${isCorrect ? 'quiz-feedback--correct' : 'quiz-feedback--wrong'}`;
    fb.setAttribute('role', 'status');

    const expectedDisplay = formatMathHtml(formatAnswerDisplay(q, q.reponse));
    const diagnosticHtml =
      !isCorrect && checkRes.detailMessage
        ? `<p class="quiz-feedback-answer"><strong>Diagnostic :</strong> ${escapeHtml(checkRes.detailMessage)}</p>`
        : '';
    const tipHtml =
      isCorrect && checkRes.tipMessage
        ? `<p class="quiz-feedback-answer"><strong>Astuce pratique :</strong> ${formatMathHtml(checkRes.tipMessage)}</p>`
        : '';
    fb.innerHTML = `
      <div class="quiz-feedback-head">
        ${isCorrect ? ICONS.check : ICONS.cross}
        <span>${isCorrect ? 'Bonne réponse' : 'Réponse incorrecte'}</span>
      </div>
      ${
        isCorrect
          ? tipHtml
          : `${diagnosticHtml}<p class="quiz-feedback-answer"><strong>Bonne réponse :</strong> ${expectedDisplay}</p>`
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
    view = 'summary';

    const total = session.questions.length;
    const score = session.results.filter((r) => r.isCorrect).length;
    const scoreRatio = total > 0 ? score / total : 0;
    const mistakes = session.results.filter((r) => !r.isCorrect);
    const isRetryMode = session.mode === 'retry';
    const isSubthemeMode = session.mode === 'subtheme' && Boolean(session.subtheme);
    const originIsSubtheme =
      isSubthemeMode || (isRetryMode && session.originMode === 'subtheme' && Boolean(session.subtheme));

    if (isSubthemeMode) {
      recordSubthemeScore(currentQuiz.id, session.subtheme.id, score, total);
    }

    const bankSize = originIsSubtheme
      ? getSubthemeQuestions(currentQuiz, session.subtheme.id).length
      : currentQuiz.questions.length;
    const testedCount = originIsSubtheme
      ? getSubthemeQuestions(currentQuiz, session.subtheme.id).filter((q) =>
          getTestedIdSet(currentQuiz).has(q.id)
        ).length
      : getTestedCount(currentQuiz);

    const hasHub = getVisibleSubthemes(currentQuiz).length > 0;
    setBackVisible(hasHub);
    syncQuizShareButton();
    counterEl.textContent = 'Bilan';
    setProgressRatio(1);

    const statsBySub = currentQuiz.subthemes
      .map((st) => {
        const items = session.results.filter((r) => r.question.subthemeId === st.id);
        const ok = items.filter((r) => r.isCorrect).length;
        return { subtheme: st, ok, total: items.length };
      })
      .filter((entry) => entry.total > 0);

    const toReview = statsBySub.filter((entry) => entry.ok < entry.total);

    let verdict =
      "Les notions essentielles demandent encore de l'entraînement : reprends les conseils ci-dessous puis relance une série.";
    if (score === total) {
      verdict = isRetryMode
        ? 'Bravo ! Toutes tes erreurs précédentes sont maintenant corrigées.'
        : isSubthemeMode
          ? 'Maîtrise complète sur ce savoir-faire — tu peux passer au thème suivant ou tenter le bilan mélangé.'
          : 'Maîtrise complète sur ce bilan — tous les savoir-faire évalués sont validés.';
    } else if (score >= Math.ceil(total * 0.8)) {
      verdict = 'Très solide. Un rapide point sur les quelques erreurs suffira à consolider la méthode.';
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
          <span class="summary-score-label">${
            isRetryMode
              ? 'Résultat de la reprise des erreurs'
              : isSubthemeMode
                ? 'Résultat du savoir-faire'
                : 'Résultat du bilan mélangé'
          }</span>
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

    // 2. Détail visuel par savoir-faire (Bilan mélangé)
    if (statsBySub.length > 1) {
      const compSection = document.createElement('section');
      compSection.className = 'summary-section';
      compSection.innerHTML = `<h4 class="summary-section-title">Détail par savoir-faire</h4>`;

      const compList = document.createElement('div');
      compList.className = 'competence-breakdown';

      statsBySub.forEach(({ subtheme, ok, total: subTotal }, idx) => {
        const isPerfect = ok === subTotal;
        const ratio = subTotal > 0 ? ok / subTotal : 0;

        const row = document.createElement('div');
        row.className = 'comp-row';
        row.innerHTML = `
          <div class="comp-row-head">
            <span class="comp-name">${escapeHtml(subtheme.titre)}</span>
            <span class="comp-score ${isPerfect ? 'is-perfect' : 'is-needs-work'}">${ok} / ${subTotal}</span>
          </div>
          <div class="comp-bar-track" aria-hidden="true">
            <div class="comp-bar-fill ${isPerfect ? 'is-perfect' : ''}" style="--ratio: ${ratio}; --bar-index: ${idx}"></div>
          </div>
        `;
        compList.appendChild(row);
      });

      compSection.appendChild(compList);
      wrap.appendChild(compSection);
    }

    // 3. Points à retravailler
    const adviceSection = document.createElement('section');
    adviceSection.className = 'summary-section';
    adviceSection.innerHTML = `<h4 class="summary-section-title">${
      toReview.length > 0 ? 'Points à retravailler' : 'Bilan des savoir-faire'
    }</h4>`;

    if (toReview.length === 0) {
      const perfect = document.createElement('div');
      perfect.className = 'perfect-banner';
      perfect.innerHTML = `
        ${ICONS.check}
        <span>Aucune erreur sur cette série : chaque savoir-faire évalué est maîtrisé.</span>
      `;
      adviceSection.appendChild(perfect);
    } else {
      const adviceList = document.createElement('div');
      adviceList.className = 'advice-list';

      toReview.forEach(({ subtheme, ok, total: subTotal }) => {
        const item = document.createElement('div');
        item.className = 'advice-item';
        item.innerHTML = `
          <p class="advice-item-title">${escapeHtml(subtheme.titre)} (${ok} / ${subTotal})</p>
          ${subtheme.conseil ? `<p class="advice-item-text">${formatMathHtml(subtheme.conseil)}</p>` : ''}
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
        const subtheme = session.subthemeMap.get(question.subthemeId);
        const card = document.createElement('article');
        card.className = 'mistake-card';
        card.innerHTML = `
          <p class="mistake-comp">${escapeHtml(subtheme ? subtheme.titre : question.subthemeId)}</p>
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

    // 4 bis. Passerelle discrète « Erreur → Méthodes / Flashcards » si score < 80 %
    if (mistakes.length > 0 && scoreRatio < 0.8 && currentContext?.chapitre) {
      const ch = currentContext.chapitre;
      const canMethods = getValidMethods(ch).length > 0 && typeof onOpenMethods === 'function';
      const canFlashcards = Boolean(ch.flashcards) && typeof onOpenFlashcards === 'function';

      if (canMethods || canFlashcards) {
        const bridge = document.createElement('div');
        bridge.className = 'summary-bridge';
        bridge.innerHTML = `<p class="summary-bridge-label">Besoin d'un rappel avant de retenter ?</p>`;

        const bridgeLinks = document.createElement('div');
        bridgeLinks.className = 'summary-bridge-actions';

        if (canMethods) {
          const mBtn = document.createElement('button');
          mBtn.type = 'button';
          mBtn.className = 'summary-bridge-btn';
          mBtn.id = 'quiz-bridge-methods';
          mBtn.innerHTML = `${ICONS.methods}<span>Revoir les vidéos de méthode</span>`;
          mBtn.addEventListener('click', () => {
            hapticTap();
            onOpenMethods({
              niveau: currentContext.niveau,
              chapitre: ch,
              triggerEl: mBtn,
              fromQuizBilan: true,
            });
          });
          bridgeLinks.appendChild(mBtn);
        }

        if (canFlashcards) {
          const fcBtn = document.createElement('button');
          fcBtn.type = 'button';
          fcBtn.className = 'summary-bridge-btn';
          fcBtn.id = 'quiz-bridge-flashcards';
          fcBtn.innerHTML = `${ICONS.flashcards}<span>Réviser les flashcards</span>`;
          fcBtn.addEventListener('click', () => {
            hapticTap();
            onOpenFlashcards({
              niveau: currentContext.niveau,
              chapitre: ch,
              triggerEl: fcBtn,
              fromQuizBilan: true,
            });
          });
          bridgeLinks.appendChild(fcBtn);
        }

        bridge.appendChild(bridgeLinks);
        wrap.appendChild(bridge);
      }
    }

    // 5. Actions finales
    const actions = document.createElement('div');
    actions.className = 'summary-actions';

    let primaryFocusBtn = null;

    if (mistakes.length > 0) {
      const retryMistakesBtn = document.createElement('button');
      retryMistakesBtn.type = 'button';
      retryMistakesBtn.id = 'quiz-retry-mistakes-btn';
      retryMistakesBtn.className = 'quiz-btn quiz-btn--primary';
      retryMistakesBtn.innerHTML = `${ICONS.refresh}<span>Refaire mes erreurs (${mistakes.length})</span>`;
      const mistakeQuestions = mistakes.map((m) => m.question);
      const originMode = originIsSubtheme ? 'subtheme' : 'mixed';
      const originSubtheme = originIsSubtheme ? session.subtheme : null;
      retryMistakesBtn.addEventListener('click', () => {
        hapticTap();
        startRetryMistakesSeries(mistakeQuestions, { originMode, originSubtheme });
      });
      actions.appendChild(retryMistakesBtn);
      primaryFocusBtn = retryMistakesBtn;
    }

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = mistakes.length > 0 ? 'quiz-btn quiz-btn--secondary' : 'quiz-btn quiz-btn--primary';
    retryBtn.innerHTML = originIsSubtheme
      ? `${ICONS.refresh}<span>Recommencer ce savoir-faire</span>`
      : `${ICONS.refresh}<span>Nouveau bilan mélangé</span>`;
    retryBtn.addEventListener('click', () => {
      hapticTap();
      if (originIsSubtheme) {
        startSubthemeSeries(session.subtheme, { notify: true });
      } else {
        startMixedSeries({ notify: true });
      }
    });

    actions.appendChild(retryBtn);
    if (!primaryFocusBtn) primaryFocusBtn = retryBtn;

    if (hasHub) {
      const hubBtn = document.createElement('button');
      hubBtn.type = 'button';
      hubBtn.className = 'quiz-btn quiz-btn--secondary';
      hubBtn.innerHTML = `${ICONS.arrowLeft}<span>Tous les sous-thèmes</span>`;
      hubBtn.addEventListener('click', () => {
        hapticTap();
        renderHub();
      });
      actions.appendChild(hubBtn);
    } else {
      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'quiz-btn quiz-btn--secondary';
      doneBtn.textContent = 'Retour aux cours';
      doneBtn.addEventListener('click', close);
      actions.appendChild(doneBtn);
    }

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

    primaryFocusBtn.focus({ preventScroll: true });
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (!isOpen || view === 'hub') return;
      hapticTap();
      renderHub();
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      if (!isOpen || !currentContext) return;
      hapticTap();
      const desc = getHeaderShareDescriptor();
      const url = buildQuizShareUrl(desc.subthemeId);
      if (!url) return;
      await copyText(url);
      shareBtn.classList.add('is-copied');
      shareBtn.title = 'Lien copié';
      showToast(desc.toast);
      window.clearTimeout(shareResetTimer);
      shareResetTimer = window.setTimeout(() => {
        shareBtn.classList.remove('is-copied');
        syncQuizShareButton();
      }, 1800);
    });
  }

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  dialog.addEventListener('keydown', (event) => {
    if (!isOpen || !session || view !== 'question' || calculator.isOpen()) return;
    if (event.key === 'Enter' && session.validated) {
      const nextBtn = bodyEl.querySelector('#quiz-next-btn');
      if (nextBtn && document.activeElement !== closeBtn && document.activeElement !== backBtn) {
        event.preventDefault();
        nextBtn.click();
      }
    }
  });

  return {
    open,
    close,
    prefetchQuiz,
    isOpen: () => isOpen,
  };
}
