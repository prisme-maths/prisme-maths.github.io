/* Logique applicative principale — PRISME (Accueil, Classes & Transitions flou fondu) */

import {
  DOC_TYPES,
  initTypeFilters,
  isMobileWalletViewport,
  refreshChapterListProgress,
  renderChapters,
  renderHomeCards,
  renderLevelTabs,
  syncMobileChapterA11y,
  syncTypeFiltersFade,
  updateLevelTabsState,
  updateSplitDesktopDetail,
  updateTypeFiltersState,
} from './render.js?v=20261213-10';
import { createPdfPreview, isDesktopPreview } from './preview.js?v=20261213-10';
import { createMethodsModule, getValidMethods } from './methods.js?v=20261210-2';
import { createQuizModule, getStoredQuizProgress } from './quiz.js?v=20261213-12';
import { createFlashcardsModule, getStoredFlashcardsProgress } from './flashcards.js?v=20261213-11';
import { createCommandPalette } from './search.js?v=20261213-10';
import { hapticTap } from './haptics.js?v=20261206-1';
import { showToast } from './toast.js?v=20261206-1';

const DATA_URL = './data/ressources.json';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const EXIT_TRANSITION_MS = 120;

const THEME_COLORS = {
  light: {
    home: '#F7F8FA',
    '6eme': '#E8F0FA',
    '5eme': '#E7F3EC',
    '4eme': '#F9EBEF',
  },
  dark: {
    home: '#0B0C0F',
    '6eme': '#0B0C0F',
    '5eme': '#0B0C0F',
    '4eme': '#0B0C0F',
  },
};

const state = {
  niveaux: [],
  view: 'home', // 'home' | 'level'
  activeLevelId: null,
  activeType: 'tous',
  expandedChapterKey: null, // Mobile (< 768px)
  activeChapterKey: null, // Vue scindée ordinateur (>= 768px)
};

const dom = {
  brandHomeLink: document.getElementById('brand-home-link'),
  navSearchTrigger: document.getElementById('nav-search-trigger'),
  navSearchKbd: document.getElementById('nav-search-kbd'),
  levelTabs: document.getElementById('level-tabs'),
  levelPill: document.getElementById('level-pill'),
  typeFilters: document.getElementById('type-filters'),
  filterPill: document.getElementById('filter-pill'),
  homeView: document.getElementById('home-view'),
  homeHead: document.getElementById('home-head'),
  homeLevelsGrid: document.getElementById('home-levels-grid'),
  homeResumeWrap: document.getElementById('home-resume-wrap'),
  levelView: document.getElementById('level-view'),
  levelHead: document.getElementById('level-head'),
  levelTitle: document.getElementById('level-title'),
  levelToolbar: document.getElementById('level-toolbar'),
  chaptersContainer: document.getElementById('chapters-container'),
  searchTrigger: document.getElementById('search-trigger'),
  searchKbd: document.getElementById('search-kbd'),
  shareBtn: document.getElementById('share-btn'),
  shareBtnLabel: document.getElementById('share-btn-label'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  themeColorMeta: document.getElementById('theme-color-meta'),
  legalTrigger: document.getElementById('legal-trigger'),
  comfortTrigger: document.getElementById('comfort-trigger'),
  legalOverlay: document.getElementById('legal-overlay'),
  legalClose: document.getElementById('legal-close'),
  legalHostingText: document.getElementById('legal-hosting-text'),
  figureZoomOverlay: document.getElementById('figure-zoom-overlay'),
  figureZoomDialog: document.getElementById('figure-zoom-dialog'),
  figureZoomClose: document.getElementById('figure-zoom-close'),
  figureZoomCanvas: document.getElementById('figure-zoom-canvas'),
  figureZoomCaption: document.getElementById('figure-zoom-caption'),
};

const preview = createPdfPreview();
const methodsModal = createMethodsModule();
const quiz = createQuizModule({
  onProgressChange: () => {
    refreshQuizProgressUI();
  },
  onOpenMethods: (payload) => {
    methodsModal.open(payload);
  },
  onOpenFlashcards: (payload) => {
    flashcards.open(payload);
  },
});
const flashcards = createFlashcardsModule({
  onProgressChange: () => {
    refreshFlashcardsProgressUI();
  },
  onOpenQuiz: (payload) => {
    quiz.open(payload);
  },
});

let highlightTimer = null;
let transitionTimer = null;
let transitionToken = 0;
let modalHistoryDepth = 0;
let ignoringModalPopCount = 0;
let modalHistoryCleanupTimer = null;

const chapterAnimCleanups = new WeakMap();

function getDefaultExpandedChapterKey(niveau) {
  if (!niveau || !Array.isArray(niveau.chapitres) || niveau.chapitres.length === 0) {
    return null;
  }

  // Reprend automatiquement le dernier chapitre consulté dans cette classe (si mémorisé localement)
  const savedKey = getSavedChapterKeyForLevel(niveau);
  if (savedKey) {
    return savedKey;
  }

  const populated = niveau.chapitres.filter(
    (ch) =>
      (ch.documents && ch.documents.length > 0) ||
      getValidMethods(ch).length > 0 ||
      ch.flashcards ||
      ch.quiz
  );
  const targetChapter =
    populated.length > 0
      ? populated[populated.length - 1]
      : niveau.chapitres[niveau.chapitres.length - 1];
  return `${niveau.id}-${targetChapter.numero}`;
}

function scrollExpandedCardIntoComfortZone(cardEl) {
  if (!cardEl || !cardEl.isConnected || !cardEl.classList.contains('is-expanded')) return;
  if (!isMobileWalletViewport()) return;

  const rect = cardEl.getBoundingClientRect();
  const stickyOffset = 74;
  const lowerHeaderLimit = window.innerHeight - 260;
  const behavior = prefersReducedMotion() ? 'auto' : 'smooth';

  // Ne recadre que si l'en-tête du chapitre passe sous la barre collante ou trop bas sur l'écran
  if (rect.top < stickyOffset) {
    window.scrollTo({
      top: Math.max(0, window.scrollY + rect.top - stickyOffset),
      behavior,
    });
  } else if (rect.top > lowerHeaderLimit) {
    window.scrollTo({
      top: Math.max(0, window.scrollY + rect.top - stickyOffset - 24),
      behavior,
    });
  }
}

function clearChapterAnimation(collapse) {
  const prevCleanup = chapterAnimCleanups.get(collapse);
  if (typeof prevCleanup === 'function') {
    prevCleanup();
    chapterAnimCleanups.delete(collapse);
  }
}

/**
 * Anime de façon synchronisée et sans saccade (lecture groupée puis écriture groupée)
 * l'ouverture et/ou la fermeture d'une ou plusieurs cartes de chapitres sur mobile.
 */
function animateChapterTransitions(changes, onSettled) {
  const valid = changes
    .map(({ card, expand }) => {
      if (!card) return null;
      const collapse = card.querySelector('.chapter-body-collapse');
      const inner = card.querySelector('.chapter-body-inner');
      if (!collapse || !inner) return null;
      return { card, collapse, inner, expand };
    })
    .filter(Boolean);

  if (valid.length === 0) return;

  if (prefersReducedMotion() || !isMobileWalletViewport()) {
    valid.forEach(({ card, collapse, expand }) => {
      clearChapterAnimation(collapse);
      collapse.style.transition = '';
      collapse.style.height = '';
      collapse.style.willChange = '';
      card.classList.toggle('is-expanded', expand);
    });
    syncMobileChapterA11y(dom.chaptersContainer);
    if (typeof onSettled === 'function') onSettled();
    return;
  }

  // 1. Annule toute animation en cours et lit les hauteurs réelles en une seule passe (zéro thrashing)
  const measured = valid.map((item) => {
    clearChapterAnimation(item.collapse);
    const startHeight = item.collapse.getBoundingClientRect().height;
    const targetHeight = item.expand ? item.inner.scrollHeight : 0;
    return { ...item, startHeight, targetHeight };
  });

  // 2. Verrouille les hauteurs de départ sans transition
  measured.forEach(({ collapse, startHeight }) => {
    collapse.style.transition = 'none';
    collapse.style.height = `${startHeight}px`;
    collapse.style.willChange = 'height';
  });

  // Un unique reflow synchronisé pour toutes les cartes concernées
  void dom.chaptersContainer.offsetHeight;

  // 3. Déclenche la transition synchronisée vers les hauteurs cibles
  let pendingCount = measured.length;
  const markDone = () => {
    pendingCount -= 1;
    if (pendingCount === 0 && typeof onSettled === 'function') {
      onSettled();
    }
  };

  measured.forEach(({ card, collapse, expand, startHeight, targetHeight }) => {
    collapse.style.transition = '';
    card.classList.toggle('is-expanded', expand);

    if (Math.abs(targetHeight - startHeight) < 1) {
      collapse.style.height = '';
      collapse.style.willChange = '';
      markDone();
      return;
    }

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      collapse.removeEventListener('transitionend', onEnd);
      window.clearTimeout(fallbackTimer);
      chapterAnimCleanups.delete(collapse);
      collapse.style.willChange = '';
      collapse.style.height = '';
      markDone();
    };

    const onEnd = (event) => {
      if (event.target === collapse && event.propertyName === 'height') {
        finish();
      }
    };

    const fallbackTimer = window.setTimeout(finish, 380);
    collapse.addEventListener('transitionend', onEnd);
    chapterAnimCleanups.set(collapse, () => {
      if (finished) return;
      finished = true;
      collapse.removeEventListener('transitionend', onEnd);
      window.clearTimeout(fallbackTimer);
    });

    collapse.style.height = `${targetHeight}px`;
  });

  syncMobileChapterA11y(dom.chaptersContainer);
}

function handleToggleChapter(chapterKey, cardEl) {
  if (!cardEl) return;
  hapticTap();

  const wasExpanded = cardEl.classList.contains('is-expanded');
  const changes = [];
  const singleAccordion = state.activeType === 'tous' || hasThemeFilters(getActiveNiveau());

  if (singleAccordion) {
    dom.chaptersContainer.querySelectorAll('.chapter-card.is-expanded').forEach((openCard) => {
      if (openCard !== cardEl) {
        changes.push({ card: openCard, expand: false });
      }
    });

    changes.push({ card: cardEl, expand: !wasExpanded });
    state.expandedChapterKey = wasExpanded ? null : chapterKey;
  } else {
    changes.push({ card: cardEl, expand: !wasExpanded });
  }

  if (!wasExpanded) {
    state.activeChapterKey = chapterKey;
    saveLastVisitedChapter(state.activeLevelId, chapterKey);
    syncChapterUrl(state.activeLevelId, chapterKey);
  } else if (state.expandedChapterKey === null) {
    syncChapterUrl(state.activeLevelId, null);
  }
  updateShareButtonTooltip();

  animateChapterTransitions(changes, () => {
    if (!wasExpanded) {
      scrollExpandedCardIntoComfortZone(cardEl);
    }
  });
}

function expandChapterCardInPlace(chapterKey) {
  const card = dom.chaptersContainer.querySelector(`.chapter-card[data-chapter-key="${chapterKey}"]`);
  if (!card) return;

  const changes = [];
  if (state.activeType === 'tous' || hasThemeFilters(getActiveNiveau())) {
    dom.chaptersContainer.querySelectorAll('.chapter-card.is-expanded').forEach((openCard) => {
      if (openCard !== card) {
        changes.push({ card: openCard, expand: false });
      }
    });
  }
  if (!card.classList.contains('is-expanded')) {
    changes.push({ card, expand: true });
  }

  if (changes.length > 0) {
    animateChapterTransitions(changes);
  } else {
    syncMobileChapterA11y(dom.chaptersContainer);
  }
}

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getActiveSearchTrigger() {
  return state.view === 'home' ? dom.navSearchTrigger : dom.searchTrigger;
}

function replayAnimation(el, className) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function highlightChapterCard(levelId, chapterNum) {
  const key = `${levelId}-${chapterNum}`;
  window.requestAnimationFrame(() => {
    const card = dom.chaptersContainer.querySelector(`.chapter-card[data-chapter-key="${key}"]`);
    if (!card) return;

    card.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    card.classList.remove('is-highlighted');
    void card.offsetWidth;
    card.classList.add('is-highlighted');

    window.clearTimeout(highlightTimer);
    highlightTimer = window.setTimeout(() => {
      card.classList.remove('is-highlighted');
    }, 1500);
  });
}

function syncBackgroundChapterForSelection(niveau, chapitre, { highlight = false } = {}) {
  if (!niveau || !chapitre) return;
  const targetKey = `${niveau.id}-${chapitre.numero}`;
  const switching = state.view !== 'level' || state.activeLevelId !== niveau.id;
  const needsResetType =
    state.activeType !== 'tous' &&
    (hasThemeFilters(niveau)
      ? chapitre.theme !== state.activeType
      : !chapitre.documents.some((doc) => doc.type === state.activeType));

  if (needsResetType) {
    state.activeType = 'tous';
  }

  state.expandedChapterKey = targetKey;
  state.activeChapterKey = targetKey;

  if (switching) {
    navigateToLevel(niveau.id, {
      pushHistory: true,
      animateExit: false,
      expandChapterKey: targetKey,
    });
  } else if (needsResetType) {
    renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
  } else if (!isMobileWalletViewport()) {
    const filtered = filterChapitres(niveau, state.activeType);
    const matched = filtered.find((ch) => `${niveau.id}-${ch.numero}` === targetKey) || chapitre;
    updateSplitDesktopDetail(dom.chaptersContainer, {
      niveau,
      chapitre: matched,
      getFlashcardsMeta: getStoredFlashcardsProgress,
      getQuizMeta: getStoredQuizProgress,
      onPreview: handleDocumentPreview,
      onStartMethods: (payload) => {
        hapticTap();
        methodsModal.open(payload);
      },
      onStartFlashcards: (payload) => {
        hapticTap();
        flashcards.open(payload);
      },
      onStartQuiz: (payload) => {
        quiz.open(payload);
      },
      scrollMasterItem: true,
    });
  } else {
    expandChapterCardInPlace(targetKey);
  }

  if (!switching) {
    saveLastVisitedChapter(niveau.id, targetKey);
    syncChapterUrl(niveau.id, targetKey);
    updateShareButtonTooltip();
  }

  if (highlight) {
    highlightChapterCard(niveau.id, chapitre.numero);
  }
}

const commandPalette = createCommandPalette({
  getNiveaux: () => state.niveaux,
  getActiveLevelId: () => (state.view === 'level' ? state.activeLevelId : null),
  onSelectChapter: ({ niveau, chapitre }) => {
    syncBackgroundChapterForSelection(niveau, chapitre, { highlight: true });
  },
  onSelectDoc: ({ niveau, chapitre, doc, triggerEl }) => {
    preview.open({ niveau, chapitre, doc, triggerEl });
  },
  onSelectMethods: ({ niveau, chapitre, triggerEl }) => {
    syncBackgroundChapterForSelection(niveau, chapitre);
    methodsModal.open({ niveau, chapitre, triggerEl });
  },
  onSelectFlashcards: ({ niveau, chapitre, triggerEl }) => {
    syncBackgroundChapterForSelection(niveau, chapitre);
    flashcards.open({ niveau, chapitre, triggerEl });
  },
  onSelectQuiz: ({ niveau, chapitre, triggerEl }) => {
    syncBackgroundChapterForSelection(niveau, chapitre);
    quiz.open({ niveau, chapitre, triggerEl });
  },
});

function parseLocationHash(validIds) {
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw || raw.toLowerCase() === 'accueil') return null;

  const parts = raw.split('/').filter(Boolean);
  const levelPart = (parts[0] || '').toLowerCase();
  if (!validIds.has(levelPart)) return null;

  let chapterNum = null;
  if (parts[1]) {
    const match = parts[1].match(/^(?:ch)?(\d{1,2})$/i);
    if (match) {
      chapterNum = match[1].padStart(2, '0');
    }
  }

  let quizAction = null;
  if (chapterNum && parts[2] && parts[2].toLowerCase() === 'quiz') {
    let subthemeId = null;
    if (parts[3]) {
      try {
        subthemeId = decodeURIComponent(parts[3]).trim() || null;
      } catch {
        subthemeId = parts[3].trim() || null;
      }
    }
    quizAction = { subthemeId };
  }

  return { levelId: levelPart, chapterNum, quizAction };
}

function resolveChapterKeyForNum(niveau, chapterNum) {
  if (!niveau || !chapterNum || !Array.isArray(niveau.chapitres)) return null;
  const found = niveau.chapitres.find((ch) => String(ch.numero).padStart(2, '0') === chapterNum);
  return found ? `${niveau.id}-${found.numero}` : null;
}

function extractChapterNumFromKey(chapterKey) {
  if (!chapterKey || typeof chapterKey !== 'string') return null;
  const idx = chapterKey.lastIndexOf('-');
  if (idx === -1) return null;
  const raw = chapterKey.slice(idx + 1).trim();
  return raw ? raw.padStart(2, '0') : null;
}

function buildRouteHash(levelId, chapterKey = null) {
  if (!levelId) return '';
  const num = extractChapterNumFromKey(chapterKey);
  return num ? `#${levelId}/ch${num}` : `#${levelId}`;
}

function commitRouteHistory(stateObj, url, { pushHistory = false } = {}) {
  window.clearTimeout(modalHistoryCleanupTimer);
  if (modalHistoryDepth > 0) {
    modalHistoryDepth = 0;
    history.replaceState(stateObj, '', url);
    return;
  }
  if (pushHistory) {
    history.pushState(stateObj, '', url);
  } else {
    history.replaceState(stateObj, '', url);
  }
}

function syncChapterUrl(levelId, chapterKey) {
  if (!levelId || anyModalOpen()) return;
  const nextHash = buildRouteHash(levelId, chapterKey);
  if (window.location.hash === nextHash) return;
  const chapterNum = extractChapterNumFromKey(chapterKey);
  if (modalHistoryDepth > 0) {
    commitRouteHistory({ view: 'level', levelId, chapterNum }, nextHash, { pushHistory: false });
    return;
  }
  history.replaceState({ view: 'level', levelId, chapterNum }, '', nextHash);
}

function getActiveNiveau() {
  return state.niveaux.find((n) => n.id === state.activeLevelId) || null;
}

function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}

function updateThemeColor(key) {
  const meta = dom.themeColorMeta || document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const palette = isDarkTheme() ? THEME_COLORS.dark : THEME_COLORS.light;
    meta.setAttribute('content', palette[key] || palette.home);
  }
}

function hasThemeFilters(niveau) {
  return Boolean(niveau && Array.isArray(niveau.themes) && niveau.themes.length > 0);
}

function getFilterItems(niveau) {
  if (hasThemeFilters(niveau)) {
    return [{ id: 'tous', label: 'Tous' }, ...niveau.themes];
  }
  return DOC_TYPES;
}

function filterChapitres(niveau, activeFilter) {
  if (hasThemeFilters(niveau)) {
    return niveau.chapitres
      .filter((chapitre) => activeFilter === 'tous' || chapitre.theme === activeFilter)
      .map((chapitre) => ({
        ...chapitre,
        documents: Array.isArray(chapitre.documents) ? chapitre.documents : [],
      }));
  }

  return niveau.chapitres
    .map((chapitre) => {
      const docs = Array.isArray(chapitre.documents) ? chapitre.documents : [];
      if (activeFilter === 'tous') {
        return { ...chapitre, documents: docs };
      }
      const filteredDocs = docs.filter((doc) => doc.type === activeFilter);
      return filteredDocs.length > 0 ? { ...chapitre, documents: filteredDocs } : null;
    })
    .filter(Boolean);
}

function computeTypeCounts(niveau) {
  if (hasThemeFilters(niveau)) {
    const counts = { tous: niveau.chapitres.length };
    niveau.themes.forEach((t) => {
      counts[t.id] = 0;
    });
    niveau.chapitres.forEach((ch) => {
      if (ch.theme && Object.prototype.hasOwnProperty.call(counts, ch.theme)) {
        counts[ch.theme] += 1;
      }
    });
    return counts;
  }

  const counts = { tous: 0 };
  DOC_TYPES.forEach((t) => {
    counts[t.id] = 0;
  });

  niveau.chapitres.forEach((ch) => {
    ch.documents.forEach((doc) => {
      counts.tous += 1;
      if (Object.prototype.hasOwnProperty.call(counts, doc.type)) {
        counts[doc.type] += 1;
      }
    });
  });

  return counts;
}

function findMatchesInOtherLevels() {
  const activeNiveau = getActiveNiveau();
  if (state.activeType === 'tous' || hasThemeFilters(activeNiveau)) return [];

  return state.niveaux
    .filter((n) => n.id !== state.activeLevelId && !hasThemeFilters(n))
    .map((niveau) => {
      const matchingChapters = filterChapitres(niveau, state.activeType);
      const count = matchingChapters.reduce((sum, ch) => sum + ch.documents.length, 0);
      return count > 0 ? { niveau, count } : null;
    })
    .filter(Boolean);
}

function refreshFlashcardsProgressUI() {
  if (state.view !== 'level') return;
  const bands = dom.chaptersContainer.querySelectorAll('.chapter-fc-band');
  bands.forEach((band) => {
    const url = band.dataset.flashcardsUrl;
    if (!url) return;
    const meta = getStoredFlashcardsProgress(url);
    if (!meta) return;

    const mastered = meta.mastered ?? 0;
    const total = meta.total ?? 0;
    const isDone = total > 0 && mastered >= total;

    const badgeEl = band.querySelector('.chapter-fc-badge');
    if (badgeEl) {
      badgeEl.textContent =
        total > 0
          ? `${mastered} / ${total} maîtrisées`
          : mastered > 0
            ? `${mastered} maîtrisées`
            : 'Cartes mémoire';
      badgeEl.classList.toggle('is-done', isDone);
    }

    const existingTrack = band.querySelector('.chapter-fc-progress');
    if (mastered > 0 && total > 0) {
      const ratio = Math.min(1, mastered / total);
      let barFill = band.querySelector('.chapter-fc-progress-fill');
      if (!barFill) {
        const track = document.createElement('div');
        track.className = 'chapter-fc-progress';
        track.setAttribute('aria-hidden', 'true');
        barFill = document.createElement('div');
        barFill.className = 'chapter-fc-progress-fill';
        track.appendChild(barFill);
        band.appendChild(track);
      }
      barFill.classList.toggle('is-done', isDone);
      barFill.style.setProperty('--fc-ratio', String(ratio));
    } else if (existingTrack) {
      existingTrack.remove();
    }
  });

  refreshChapterListProgress(dom.chaptersContainer, getActiveNiveau(), {
    getFlashcardsMeta: getStoredFlashcardsProgress,
    getQuizMeta: getStoredQuizProgress,
  });
}

function refreshQuizProgressUI() {
  if (state.view !== 'level') return;

  const bands = dom.chaptersContainer.querySelectorAll('.chapter-quiz-band');
  bands.forEach((band) => {
    const url = band.dataset.quizUrl;
    if (!url) return;
    const meta = getStoredQuizProgress(url);
    if (!meta) return;

    const mastered = meta.mastered ?? 0;
    const tested = meta.tested ?? 0;
    const total = meta.total ?? 0;
    const isDone = total > 0 && mastered >= total;

    const badgeEl = band.querySelector('.chapter-quiz-badge');
    if (badgeEl) {
      if (mastered > 0) {
        badgeEl.textContent = total > 0 ? `${mastered} / ${total} maîtrisées` : `${mastered} maîtrisées`;
      } else if (tested > 0 && total > 0) {
        badgeEl.textContent = `0 / ${total} maîtrisées`;
      } else if (total > 0) {
        badgeEl.textContent = `${total} questions`;
      } else {
        badgeEl.textContent = 'Quiz';
      }
      badgeEl.classList.toggle('is-done', isDone);
    }

    const existingTrack = band.querySelector('.chapter-quiz-progress');
    if (mastered > 0 && total > 0) {
      const ratio = Math.min(1, mastered / total);
      let barFill = band.querySelector('.chapter-quiz-progress-fill');
      if (!barFill) {
        const track = document.createElement('div');
        track.className = 'chapter-quiz-progress';
        track.setAttribute('aria-hidden', 'true');
        barFill = document.createElement('div');
        barFill.className = 'chapter-quiz-progress-fill';
        track.appendChild(barFill);
        band.appendChild(track);
      }
      barFill.classList.toggle('is-done', isDone);
      barFill.style.setProperty('--quiz-ratio', String(ratio));
    } else if (existingTrack) {
      existingTrack.remove();
    }
  });

  refreshChapterListProgress(dom.chaptersContainer, getActiveNiveau(), {
    getFlashcardsMeta: getStoredFlashcardsProgress,
    getQuizMeta: getStoredQuizProgress,
  });
}

/**
 * Exécute un très bref flou fondu de sortie (~120ms) sur la vue courante avant d'afficher la suivante.
 * Annule proprement toute transition en cours si l'utilisateur clique rapidement.
 */
function runViewTransition(applyNextView, { animateExit = true } = {}) {
  transitionToken += 1;
  const currentToken = transitionToken;
  window.clearTimeout(transitionTimer);

  dom.homeView.classList.remove('is-exiting');
  dom.levelView.classList.remove('is-exiting');

  const activeStage = !dom.homeView.hidden ? dom.homeView : !dom.levelView.hidden ? dom.levelView : null;

  if (!animateExit || !activeStage || prefersReducedMotion()) {
    applyNextView();
    return;
  }

  activeStage.classList.add('is-exiting');
  transitionTimer = window.setTimeout(() => {
    if (currentToken !== transitionToken) return;
    dom.homeView.classList.remove('is-exiting');
    dom.levelView.classList.remove('is-exiting');
    applyNextView();
  }, EXIT_TRANSITION_MS);
}

const LAST_CHAPTER_STORAGE_KEY = 'prisme_last_chapter';
const LAST_CHAPTER_BY_LEVEL_KEY = 'prisme_last_chapter_by_level';

function getSavedChapterKeyForLevel(niveau) {
  if (!niveau || !Array.isArray(niveau.chapitres)) return null;
  try {
    const raw = localStorage.getItem(LAST_CHAPTER_BY_LEVEL_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    if (!map || typeof map !== 'object') return null;
    const savedNum = map[niveau.id];
    if (typeof savedNum !== 'string' || !savedNum) return null;
    const found = niveau.chapitres.find(
      (ch) => String(ch.numero).padStart(2, '0') === String(savedNum).padStart(2, '0')
    );
    return found ? `${niveau.id}-${found.numero}` : null;
  } catch {
    return null;
  }
}

function saveLastVisitedChapter(levelId, chapterKey) {
  const chapterNum = extractChapterNumFromKey(chapterKey);
  if (!levelId || !chapterNum) return;
  try {
    localStorage.setItem(LAST_CHAPTER_STORAGE_KEY, JSON.stringify({ levelId, chapterNum }));
    const rawMap = localStorage.getItem(LAST_CHAPTER_BY_LEVEL_KEY);
    const map = rawMap ? JSON.parse(rawMap) : {};
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      map[levelId] = chapterNum;
      localStorage.setItem(LAST_CHAPTER_BY_LEVEL_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore en navigation privée stricte
  }
}

function readLastVisitedChapter() {
  try {
    const raw = localStorage.getItem(LAST_CHAPTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.levelId !== 'string' || typeof parsed.chapterNum !== 'string') {
      return null;
    }
    const niveau = state.niveaux.find((n) => n.id === parsed.levelId);
    if (!niveau) return null;
    const chapitre = niveau.chapitres.find(
      (ch) => String(ch.numero).padStart(2, '0') === String(parsed.chapterNum).padStart(2, '0')
    );
    if (!chapitre) return null;
    return { niveau, chapitre };
  } catch {
    return null;
  }
}

function clearLastVisitedChapter() {
  try {
    localStorage.removeItem(LAST_CHAPTER_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function renderHomeResumeBanner() {
  const wrap = dom.homeResumeWrap;
  if (!wrap) return;

  const last = readLastVisitedChapter();
  if (!last) {
    wrap.hidden = true;
    wrap.replaceChildren();
    return;
  }

  const { niveau, chapitre } = last;
  const pill = document.createElement('div');
  pill.className = 'home-resume-pill';
  pill.dataset.resumeLevel = niveau.id;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'home-resume-btn';
  btn.className = 'home-resume-btn';
  btn.setAttribute(
    'aria-label',
    `Reprendre ${niveau.nomComplet}, chapitre ${chapitre.numero} : ${chapitre.titre}`
  );
  btn.innerHTML = `
    <span class="home-resume-kicker">Reprendre</span>
    <span class="home-resume-badge">${niveau.label} · CH. ${chapitre.numero}</span>
    <span class="home-resume-title"></span>
    <span class="home-resume-arrow" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 12h14"></path>
        <path d="m13 6 6 6-6 6"></path>
      </svg>
    </span>
  `;
  btn.querySelector('.home-resume-title').textContent = chapitre.titre;
  btn.addEventListener('click', () => {
    hapticTap();
    navigateToLevel(niveau.id, {
      pushHistory: true,
      animateExit: true,
      expandChapterKey: `${niveau.id}-${chapitre.numero}`,
    });
  });

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'home-resume-dismiss';
  dismissBtn.setAttribute('aria-label', 'Masquer le raccourci Reprendre');
  dismissBtn.title = 'Masquer';
  dismissBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 6 6 18"></path>
      <path d="m6 6 12 12"></path>
    </svg>
  `;
  dismissBtn.addEventListener('click', () => {
    hapticTap();
    clearLastVisitedChapter();
    wrap.hidden = true;
    wrap.replaceChildren();
  });

  pill.append(btn, dismissBtn);
  wrap.replaceChildren(pill);
  wrap.hidden = false;
}

function renderHomeContent({ animateEnter = true } = {}) {
  document.documentElement.dataset.level = 'home';
  document.title = 'PRISME — Mathématiques au collège';
  updateThemeColor('home');

  dom.levelView.hidden = true;
  dom.homeView.hidden = false;

  renderHomeCards(dom.homeLevelsGrid, state.niveaux, (levelId) => {
    hapticTap();
    navigateToLevel(levelId, { pushHistory: true, animateExit: true });
  });
  renderHomeResumeBanner();

  if (animateEnter) {
    replayAnimation(dom.homeHead, 'is-entering');
  }
}

function handleSelectSplitChapter(chapterKey, chapitre) {
  if (state.activeChapterKey === chapterKey) return;
  hapticTap();
  state.activeChapterKey = chapterKey;
  const niveau = getActiveNiveau();
  if (!niveau) return;

  const updated = updateSplitDesktopDetail(dom.chaptersContainer, {
    niveau,
    chapitre,
    getFlashcardsMeta: getStoredFlashcardsProgress,
    getQuizMeta: getStoredQuizProgress,
    onPreview: handleDocumentPreview,
    onStartMethods: (payload) => {
      hapticTap();
      methodsModal.open(payload);
    },
    onStartFlashcards: (payload) => {
      hapticTap();
      flashcards.open(payload);
    },
    onStartQuiz: (payload) => {
      quiz.open(payload);
    },
  });

  if (!updated) {
    renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
  }

  saveLastVisitedChapter(niveau.id, chapterKey);
  syncChapterUrl(niveau.id, chapterKey);
  updateShareButtonTooltip();
}

let renderedFilterModeKey = null;

function handleSelectFilter(filterId) {
  if (filterId !== state.activeType) {
    hapticTap();
  }
  state.activeType = filterId;
  const niveau = getActiveNiveau();
  if (filterId === 'tous') {
    state.expandedChapterKey = getDefaultExpandedChapterKey(niveau);
  } else if (niveau) {
    const matching = filterChapitres(niveau, filterId);
    const firstKey = matching[0] ? `${niveau.id}-${matching[0].numero}` : null;
    if (!isMobileWalletViewport()) {
      // Vue scindée desktop : bascule automatiquement sur le premier chapitre correspondant au filtre
      state.activeChapterKey = firstKey;
    }
    if (hasThemeFilters(niveau)) {
      state.expandedChapterKey = firstKey;
    }
  }
  renderLevelContent({ instantPill: true, animateEnter: false });
}

function syncLevelFilterChips(niveau) {
  const isThemeMode = hasThemeFilters(niveau);
  const modeKey = isThemeMode ? `themes:${niveau.id}` : 'types';
  if (dom.levelToolbar) {
    dom.levelToolbar.classList.toggle('has-theme-filters', isThemeMode);
  }
  if (modeKey === renderedFilterModeKey) {
    return false;
  }

  renderedFilterModeKey = modeKey;
  initTypeFilters(dom.typeFilters, dom.filterPill, handleSelectFilter, getFilterItems(niveau), {
    ariaLabel: isThemeMode ? 'Filtrer par thème' : 'Filtrer par type de document',
    isThemeMode,
  });
  dom.typeFilters.scrollLeft = 0;
  return true;
}

function renderLevelContent({ instantPill = false, instantFilterPill = false, animateEnter = false } = {}) {
  const niveau = getActiveNiveau();
  if (!niveau) return;

  document.documentElement.dataset.level = niveau.id;
  document.title = `${niveau.nomComplet} — PRISME`;
  updateThemeColor(niveau.id);

  dom.homeView.hidden = true;
  dom.levelView.hidden = false;

  updateLevelTabsState(dom.levelTabs, dom.levelPill, niveau.id, instantPill);

  dom.levelTitle.textContent = niveau.nomComplet;

  if (animateEnter) {
    replayAnimation(dom.levelHead, 'is-animating');
    replayAnimation(dom.levelToolbar, 'is-animating');
  }

  const rebuiltFilters = syncLevelFilterChips(niveau);

  const counts = computeTypeCounts(niveau);
  if (state.activeType !== 'tous' && (counts[state.activeType] ?? 0) === 0) {
    state.activeType = 'tous';
  }

  updateTypeFiltersState(
    dom.typeFilters,
    dom.filterPill,
    counts,
    state.activeType,
    instantFilterPill || rebuiltFilters
  );

  const filteredChapters = filterChapitres(niveau, state.activeType);
  const otherLevelMatches = filteredChapters.length === 0 ? findMatchesInOtherLevels() : [];
  const expandedChapterKeys =
    state.activeType === 'tous' || hasThemeFilters(niveau)
      ? new Set(state.expandedChapterKey ? [state.expandedChapterKey] : [])
      : 'all';

  if (filteredChapters.length > 0) {
    const splitValid = filteredChapters.some(
      (ch) => `${niveau.id}-${ch.numero}` === state.activeChapterKey
    );
    if (!splitValid) {
      state.activeChapterKey =
        state.activeType === 'tous'
          ? getDefaultExpandedChapterKey(niveau)
          : `${niveau.id}-${filteredChapters[0].numero}`;
    }
  } else {
    state.activeChapterKey = null;
  }

  renderChapters(dom.chaptersContainer, {
    niveau,
    chapitres: filteredChapters,
    query: '',
    activeType: state.activeType,
    activeChapterKey: state.activeChapterKey,
    expandedChapterKeys,
    otherLevelMatches,
    getFlashcardsMeta: getStoredFlashcardsProgress,
    getQuizMeta: getStoredQuizProgress,
    onPreview: handleDocumentPreview,
    onStartMethods: (payload) => {
      hapticTap();
      methodsModal.open(payload);
    },
    onStartFlashcards: (payload) => {
      hapticTap();
      flashcards.open(payload);
    },
    onStartQuiz: (payload) => {
      quiz.open(payload);
    },
    onToggleChapter: handleToggleChapter,
    onSelectSplitChapter: handleSelectSplitChapter,
    onResetFilters: () => {
      hapticTap();
      state.activeType = 'tous';
      state.expandedChapterKey = getDefaultExpandedChapterKey(niveau);
      state.activeChapterKey = getDefaultExpandedChapterKey(niveau);
      renderLevelContent({ instantPill: true, animateEnter: false });
    },
    onSwitchLevel: (levelId) => {
      hapticTap();
      navigateToLevel(levelId, { pushHistory: true, animateExit: true });
    },
  });

  updateShareButtonTooltip();
}

function handleDocumentPreview(event, payload) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return;
  }

  if (!isDesktopPreview()) {
    return;
  }

  event.preventDefault();
  preview.open(payload);
}

function navigateToHome({ pushHistory = true, animateExit = true } = {}) {
  const alreadyHome = state.view === 'home' && !dom.homeView.hidden;

  state.view = 'home';
  state.activeLevelId = null;

  if (pushHistory && window.location.hash) {
    commitRouteHistory({ view: 'home' }, `${window.location.pathname}${window.location.search}`, {
      pushHistory: true,
    });
  }

  if (alreadyHome) {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    return;
  }

  runViewTransition(
    () => {
      window.scrollTo(0, 0);
      renderHomeContent({ animateEnter: true });
    },
    { animateExit }
  );
}

function navigateToLevel(levelId, { pushHistory = true, animateExit = true, expandChapterKey = null } = {}) {
  const targetNiveau = state.niveaux.find((n) => n.id === levelId);
  if (!targetNiveau) return;

  const comingFromHome = state.view !== 'level';
  const sameLevel = state.view === 'level' && state.activeLevelId === levelId && !dom.levelView.hidden;
  if (sameLevel) return;

  state.view = 'level';
  state.activeLevelId = levelId;
  state.activeType = 'tous';
  const defaultKey = getDefaultExpandedChapterKey(targetNiveau);
  const targetChapterKey = expandChapterKey || defaultKey;
  state.expandedChapterKey = targetChapterKey;
  state.activeChapterKey = targetChapterKey;
  saveLastVisitedChapter(levelId, targetChapterKey);

  const targetHash = buildRouteHash(levelId, targetChapterKey);
  if (pushHistory && window.location.hash !== targetHash) {
    commitRouteHistory(
      { view: 'level', levelId, chapterNum: extractChapterNumFromKey(targetChapterKey) },
      targetHash,
      { pushHistory: true }
    );
  } else if (!pushHistory && window.location.hash !== targetHash && modalHistoryDepth === 0) {
    history.replaceState(
      { view: 'level', levelId, chapterNum: extractChapterNumFromKey(targetChapterKey) },
      '',
      targetHash
    );
  }

  // Fait glisser immédiatement la pilule d'onglet lors d'un changement entre classes
  if (!comingFromHome) {
    document.documentElement.dataset.level = levelId;
    updateThemeColor(levelId);
    updateLevelTabsState(dom.levelTabs, dom.levelPill, levelId, false);
  }

  runViewTransition(
    () => {
      window.scrollTo(0, 0);
      renderLevelContent({
        instantPill: comingFromHome,
        instantFilterPill: true,
        animateEnter: true,
      });
    },
    { animateExit }
  );
}

const HOSTING_HTML_FORGE =
  "<strong>La Forge des communs numériques éducatifs</strong> — Ministère de l'Éducation nationale (Direction du numérique pour l'éducation), 110 rue de Grenelle, 75357 Paris SP 07, France. Comme pour tout site web, l'hébergeur traite techniquement les journaux de connexion (dont l'adresse IP) afin d'assurer la diffusion et la sécurité du service.";
const HOSTING_HTML_GITHUB =
  "<strong>GitHub Pages</strong> — GitHub, Inc., 88 Colin P Kelly Jr St, San Francisco, CA 94107, États-Unis (représentant dans l'UE : GitHub B.V., Prins Bernhardplein 200, 1097 JB Amsterdam, Pays-Bas ; entité certifiée au titre du <em>EU-U.S. Data Privacy Framework</em>). Comme pour tout site web, l'hébergeur traite techniquement les journaux de connexion (dont l'adresse IP) afin d'assurer la diffusion et la sécurité du service.";

function createLegalModal() {
  const trigger = dom.legalTrigger;
  const overlay = dom.legalOverlay;
  const closeBtn = dom.legalClose;
  const hostingEl = dom.legalHostingText;

  let isOpen = false;
  let lastTriggerEl = null;

  if (hostingEl) {
    const host = (window.location.hostname || '').toLowerCase();
    const isForge = host.includes('forge.apps.education.fr');
    hostingEl.innerHTML = isForge ? HOSTING_HTML_FORGE : HOSTING_HTML_GITHUB;
  }

  function open({ triggerEl = null } = {}) {
    if (!overlay || isOpen) return;
    isOpen = true;
    lastTriggerEl = triggerEl || document.activeElement || trigger;

    hapticTap();
    const legalBody = overlay.querySelector('.legal-body');
    if (legalBody) legalBody.scrollTop = 0;
    document.body.classList.add('drawer-open');
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');

    if (closeBtn) {
      window.requestAnimationFrame(() => {
        closeBtn.focus({ preventScroll: true });
      });
    }
  }

  function close({ restoreFocus = true } = {}) {
    if (!overlay || !isOpen) return;
    isOpen = false;

    document.body.classList.remove('drawer-open');
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');

    if (restoreFocus && lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  if (trigger) {
    trigger.addEventListener('click', () => open({ triggerEl: trigger }));
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      hapticTap();
      close();
    });
  }

  if (overlay) {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close();
      }
    });
  }

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}

const legalModal = createLegalModal();

function createFigureZoomModal() {
  const overlay = dom.figureZoomOverlay;
  const closeBtn = dom.figureZoomClose;
  const canvas = dom.figureZoomCanvas;
  const captionEl = dom.figureZoomCaption;

  let isOpen = false;
  let lastTriggerEl = null;

  function open({ svgEl, captionText = '', triggerEl = null }) {
    if (!overlay || !canvas || !svgEl || isOpen) return;
    isOpen = true;
    lastTriggerEl = triggerEl || document.activeElement;

    hapticTap();
    const cloned = svgEl.cloneNode(true);
    cloned.removeAttribute('width');
    cloned.removeAttribute('height');
    canvas.replaceChildren(cloned);

    if (captionEl) {
      const cleanCaption = String(captionText || '').trim();
      captionEl.textContent = cleanCaption;
      captionEl.hidden = !cleanCaption;
    }

    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');

    if (closeBtn) {
      window.requestAnimationFrame(() => {
        closeBtn.focus({ preventScroll: true });
      });
    }
  }

  function close({ restoreFocus = true } = {}) {
    if (!overlay || !isOpen) return;
    isOpen = false;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    if (canvas) canvas.replaceChildren();

    if (restoreFocus && lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      hapticTap();
      close();
    });
  }

  if (overlay) {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay || event.target === canvas || event.target.closest('.figure-zoom-canvas')) {
        hapticTap();
        close();
      }
    });
  }

  const handleFigureActivation = (event) => {
    if (event.defaultPrevented) return;
    const fig = event.target.closest('.geo-figure');
    if (!fig) return;
    const svgEl = fig.querySelector('.geo-figure-canvas svg');
    if (!svgEl) return;
    const captionText = fig.querySelector('.geo-figure-caption')?.textContent || '';
    event.preventDefault();
    event.stopPropagation();
    open({ svgEl, captionText, triggerEl: fig });
  };

  const quizBody = document.getElementById('quiz-body');
  const fcBody = document.getElementById('fc-body');
  [quizBody, fcBody].forEach((container) => {
    if (!container) return;
    container.addEventListener('click', handleFigureActivation);
    container.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const fig = event.target.closest('.geo-figure[tabindex="0"]');
      if (!fig) return;
      handleFigureActivation(event);
    });
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}

const figureZoom = createFigureZoomModal();

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getTopOpenModalContainer() {
  if (figureZoom.isOpen()) return dom.figureZoomDialog || dom.figureZoomOverlay;
  if (legalModal.isOpen()) return document.getElementById('legal-dialog');
  if (commandPalette.isOpen()) return document.getElementById('cmd-dialog');
  if (methodsModal.isOpen()) return document.getElementById('methods-dialog');
  if (flashcards.isOpen()) return document.getElementById('fc-dialog');
  if (quiz.isOpen()) return document.getElementById('quiz-overlay');
  if (preview.isOpen()) return document.getElementById('pdf-drawer');
  return null;
}

function getVisibleFocusables(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return el.offsetParent !== null || el.getClientRects().length > 0;
  });
}

function trapFocusInTopModal(event) {
  const container = getTopOpenModalContainer();
  if (!container) return;
  const focusables = getVisibleFocusables(container);
  if (focusables.length === 0) {
    event.preventDefault();
    return;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;

  if (!container.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
    return;
  }

  if (event.shiftKey) {
    if (active === first) {
      event.preventDefault();
      last.focus({ preventScroll: true });
    }
  } else if (active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
}

function getOpenModalCount() {
  let count = 0;
  if (figureZoom.isOpen()) count += 1;
  if (legalModal.isOpen()) count += 1;
  if (commandPalette.isOpen()) count += 1;
  if (methodsModal.isOpen()) count += 1;
  if (flashcards.isOpen()) count += 1;
  if (quiz.isOpen()) count += 1;
  if (preview.isOpen()) count += 1;
  return count;
}

function anyModalOpen() {
  return getOpenModalCount() > 0;
}

function closeTopOpenModal() {
  if (figureZoom.isOpen()) {
    figureZoom.close();
    return true;
  }
  if (legalModal.isOpen()) {
    legalModal.close();
    return true;
  }
  if (commandPalette.isOpen()) {
    commandPalette.close();
    return true;
  }
  if (methodsModal.isOpen()) {
    methodsModal.close();
    return true;
  }
  if (flashcards.isOpen()) {
    flashcards.close();
    return true;
  }
  if (quiz.isOpen()) {
    quiz.close();
    return true;
  }
  if (preview.isOpen()) {
    preview.close();
    return true;
  }
  return false;
}

function closeAllOpenModals() {
  if (figureZoom.isOpen()) figureZoom.close({ restoreFocus: false });
  if (legalModal.isOpen()) legalModal.close({ restoreFocus: false });
  if (commandPalette.isOpen()) commandPalette.close({ restoreFocus: false });
  if (methodsModal.isOpen()) methodsModal.close({ restoreFocus: false });
  if (flashcards.isOpen()) flashcards.close({ restoreFocus: false });
  if (quiz.isOpen()) quiz.close();
  if (preview.isOpen()) preview.close();
}

/**
 * Permet au bouton Précédent (notamment sur Safari iOS) de fermer la modale active
 * au lieu de quitter la classe ou de revenir à la page d'accueil.
 */
function setupModalHistoryGuard() {
  const modalIds = [
    'figure-zoom-overlay',
    'cmd-overlay',
    'quiz-overlay',
    'fc-overlay',
    'methods-overlay',
    'legal-overlay',
    'pdf-drawer',
  ];
  const targets = modalIds.map((id) => document.getElementById(id)).filter(Boolean);
  if (targets.length === 0 || typeof MutationObserver !== 'function') return;

  const syncModalHistory = () => {
    const openCount = getOpenModalCount();
    if (openCount > modalHistoryDepth) {
      window.clearTimeout(modalHistoryCleanupTimer);
      while (modalHistoryDepth < openCount) {
        modalHistoryDepth += 1;
        history.pushState(
          { ...(history.state || {}), prismeModal: true, modalDepth: modalHistoryDepth },
          '',
          window.location.href
        );
      }
      return;
    }

    if (openCount < modalHistoryDepth) {
      window.clearTimeout(modalHistoryCleanupTimer);
      modalHistoryCleanupTimer = window.setTimeout(() => {
        const currentOpen = getOpenModalCount();
        const excess = modalHistoryDepth - currentOpen;
        if (excess <= 0) return;
        modalHistoryDepth = currentOpen;
        if (history.state && history.state.prismeModal) {
          ignoringModalPopCount += 1;
          history.go(-excess);
        }
      }, 0);
    }
  };

  const observer = new MutationObserver(syncModalHistory);
  targets.forEach((el) => {
    observer.observe(el, { attributes: true, attributeFilter: ['class'] });
  });
}

function setupBrandHomeLink() {
  if (!dom.brandHomeLink) return;
  dom.brandHomeLink.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    hapticTap();
    if (figureZoom.isOpen()) figureZoom.close({ restoreFocus: false });
    if (legalModal.isOpen()) legalModal.close({ restoreFocus: false });
    if (commandPalette.isOpen()) commandPalette.close({ restoreFocus: false });
    if (methodsModal.isOpen()) methodsModal.close({ restoreFocus: false });
    if (flashcards.isOpen()) flashcards.close({ restoreFocus: false });
    if (quiz.isOpen()) quiz.close();
    if (preview.isOpen()) preview.close();
    navigateToHome({ pushHistory: true, animateExit: true });
  });
}

function setupSearchShortcutLabel() {
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  const label = isMac ? '⌘K' : '/';
  if (dom.searchKbd) dom.searchKbd.textContent = label;
  if (dom.navSearchKbd) dom.navSearchKbd.textContent = label;
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && anyModalOpen()) {
      trapFocusInTopModal(event);
      return;
    }

    if (event.key === 'Escape') {
      if (figureZoom.isOpen()) {
        event.preventDefault();
        figureZoom.close();
        return;
      }

      if (legalModal.isOpen()) {
        event.preventDefault();
        legalModal.close();
        return;
      }

      if (commandPalette.isOpen()) {
        event.preventDefault();
        commandPalette.close();
        return;
      }

      if (methodsModal.isOpen()) {
        event.preventDefault();
        methodsModal.close();
        return;
      }

      if (flashcards.isOpen()) {
        event.preventDefault();
        flashcards.close();
        return;
      }

      if (quiz.isOpen()) {
        event.preventDefault();
        quiz.close();
        return;
      }

      if (preview.isOpen()) {
        event.preventDefault();
        preview.close();
      }
      return;
    }

    // Cmd+K ou Ctrl+K pour ouvrir / fermer la fenêtre de recherche globale
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      if (legalModal.isOpen() || methodsModal.isOpen() || quiz.isOpen() || flashcards.isOpen()) return;
      event.preventDefault();
      if (commandPalette.isOpen()) {
        commandPalette.close();
      } else {
        if (preview.isOpen()) preview.close();
        commandPalette.open({ triggerEl: getActiveSearchTrigger() });
      }
      return;
    }

    // Touche « / » pour ouvrir la fenêtre de recherche globale
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) {
        return;
      }
      if (
        legalModal.isOpen() ||
        preview.isOpen() ||
        methodsModal.isOpen() ||
        quiz.isOpen() ||
        flashcards.isOpen() ||
        commandPalette.isOpen()
      )
        return;

      event.preventDefault();
      commandPalette.open({ triggerEl: getActiveSearchTrigger() });
    }
  });
}

function setupThemeToggle() {
  const btn = dom.themeToggleBtn;
  if (!btn) return;
  const STORAGE_KEY = 'prisme_theme';

  const getSavedTheme = () => {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === 'dark' || value === 'light' ? value : null;
    } catch {
      return null;
    }
  };

  const applyTheme = (theme, { persist = false, notify = false } = {}) => {
    const dark = theme === 'dark';

    if (notify) {
      document.documentElement.classList.add('is-theme-switching');
    }

    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    btn.setAttribute('aria-pressed', String(dark));
    const label = dark ? 'Activer le mode clair' : 'Activer le mode sombre';
    btn.setAttribute('aria-label', label);
    btn.title = label;

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
      } catch {
        // Ignore en navigation privée stricte
      }
    }

    const activeKey = state.view === 'level' && state.activeLevelId ? state.activeLevelId : 'home';
    updateThemeColor(activeKey);

    if (notify) {
      // Force le rendu atomique de tous les éléments avant de réactiver les transitions
      void document.documentElement.offsetHeight;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          document.documentElement.classList.remove('is-theme-switching');
          showToast(dark ? 'Mode sombre activé' : 'Mode clair activé');
        });
      });
    }
  };

  // Mode clair par défaut pour tous les visiteurs (le mode sombre reste activable via la bascule)
  const initialTheme = getSavedTheme() === 'dark' ? 'dark' : 'light';
  applyTheme(initialTheme, { persist: false, notify: false });

  btn.addEventListener('click', () => {
    hapticTap();
    const next = isDarkTheme() ? 'light' : 'dark';
    applyTheme(next, { persist: true, notify: true });
  });
}

function setupReadingComfort() {
  const btn = dom.comfortTrigger;
  if (!btn) return;
  const STORAGE_KEY = 'prisme_reading_comfort';

  const apply = (enabled, { notify = false } = {}) => {
    document.documentElement.classList.toggle('reading-comfort', enabled);
    btn.setAttribute('aria-pressed', String(enabled));
    try {
      if (enabled) {
        localStorage.setItem(STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore en navigation privée stricte
    }

    if (state.view === 'level' && state.activeLevelId) {
      window.requestAnimationFrame(() => {
        updateLevelTabsState(dom.levelTabs, dom.levelPill, state.activeLevelId, true);
        const niveau = getActiveNiveau();
        if (niveau) {
          updateTypeFiltersState(
            dom.typeFilters,
            dom.filterPill,
            computeTypeCounts(niveau),
            state.activeType,
            true
          );
          syncTypeFiltersFade(dom.typeFilters);
        }
      });
    }

    if (notify) {
      showToast(enabled ? 'Confort de lecture activé' : 'Confort de lecture désactivé');
    }
  };

  let initial = document.documentElement.classList.contains('reading-comfort');
  try {
    initial = initial || localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    // Ignore
  }
  apply(initial, { notify: false });

  btn.addEventListener('click', () => {
    hapticTap();
    const next = !document.documentElement.classList.contains('reading-comfort');
    apply(next, { notify: true });
  });
}

function getShareButtonLabel() {
  if (state.view !== 'level' || !state.activeLevelId) {
    return 'Copier le lien direct vers ce chapitre';
  }
  const niveau = getActiveNiveau();
  const activeKey = isMobileWalletViewport() ? state.expandedChapterKey : state.activeChapterKey;
  const chapterNum = extractChapterNumFromKey(activeKey);
  const chapter = chapterNum
    ? niveau?.chapitres?.find((ch) => String(ch.numero).padStart(2, '0') === chapterNum)
    : null;
  if (chapter) {
    return `Copier le lien direct vers le CH. ${chapter.numero} — ${chapter.titre}`;
  }
  return `Copier le lien direct vers la classe de ${niveau?.nomComplet || niveau?.label || state.activeLevelId}`;
}

function updateShareButtonTooltip() {
  if (!dom.shareBtn || dom.shareBtn.classList.contains('is-copied')) return;
  const label = getShareButtonLabel();
  dom.shareBtn.title = label;
  dom.shareBtn.setAttribute('aria-label', label);
}

function setupShareButton() {
  let resetTimer = null;

  dom.shareBtn.addEventListener('click', async () => {
    if (state.view !== 'level' || !state.activeLevelId) return;
    hapticTap();

    const niveau = getActiveNiveau();
    const activeKey = isMobileWalletViewport() ? state.expandedChapterKey : state.activeChapterKey;
    const chapterNum = extractChapterNumFromKey(activeKey);
    const routeHash = buildRouteHash(state.activeLevelId, activeKey);
    const shareUrl = `${window.location.href.split('#')[0]}${routeHash}`;

    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const helper = document.createElement('textarea');
      helper.value = shareUrl;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
    }

    dom.shareBtn.classList.add('is-copied');
    dom.shareBtn.title = 'Lien copié';
    dom.shareBtnLabel.textContent = 'Lien copié';

    const levelLabel = niveau?.label || state.activeLevelId;
    showToast(
      chapterNum
        ? `Lien du CH. ${chapterNum} (${levelLabel}) copié`
        : `Lien de la classe de ${levelLabel} copié`
    );

    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      dom.shareBtn.classList.remove('is-copied');
      updateShareButtonTooltip();
      dom.shareBtnLabel.textContent = 'Copier le lien';
    }, 1800);
  });
}

function setupResizeSync() {
  let lastIsMobile = isMobileWalletViewport();

  const reposition = () => {
    if (state.view !== 'level' || !state.activeLevelId) return;
    const nowIsMobile = isMobileWalletViewport();
    if (nowIsMobile !== lastIsMobile) {
      lastIsMobile = nowIsMobile;
      renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
      return;
    }

    updateLevelTabsState(dom.levelTabs, dom.levelPill, state.activeLevelId, true);
    const niveau = getActiveNiveau();
    if (niveau) {
      updateTypeFiltersState(
        dom.typeFilters,
        dom.filterPill,
        computeTypeCounts(niveau),
        state.activeType,
        true
      );
    }
    syncMobileChapterA11y(dom.chaptersContainer);
    syncTypeFiltersFade(dom.typeFilters);
  };

  window.addEventListener('resize', reposition);

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(reposition);
    ro.observe(dom.levelTabs);
    ro.observe(dom.typeFilters);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(reposition);
  }
}

async function init() {
  try {
    const response = await fetch(DATA_URL, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    state.niveaux = Array.isArray(data.niveaux) ? data.niveaux : [];
  } catch (error) {
    dom.homeView.hidden = true;
    dom.levelView.hidden = false;
    dom.chaptersContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-title">Impossible de charger les ressources</p>
        <p class="empty-desc">Vérifiez que le site est servi via un serveur HTTP local ou GitLab Pages et que <code>./data/ressources.json</code> est valide.</p>
      </div>
    `;
    console.error('Erreur lors du chargement de ressources.json :', error);
    return;
  }

  const validIds = new Set(state.niveaux.map((n) => n.id));
  const initialRoute = parseLocationHash(validIds);
  const initialHashLevel = initialRoute?.levelId || null;

  renderLevelTabs(
    dom.levelTabs,
    dom.levelPill,
    state.niveaux,
    initialHashLevel || state.niveaux[0]?.id || '6eme',
    (levelId) => {
      if (state.view !== 'level' || levelId !== state.activeLevelId) {
        hapticTap();
      }
      navigateToLevel(levelId, { pushHistory: true, animateExit: true });
    }
  );

  commandPalette.refreshIndex();
  setupBrandHomeLink();
  setupSearchShortcutLabel();
  setupKeyboardShortcuts();
  setupThemeToggle();
  setupReadingComfort();
  setupShareButton();
  setupResizeSync();
  setupModalHistoryGuard();

  const applyChapterInCurrentLevel = (niveau, targetKey) => {
    if (!niveau || !targetKey) return;
    const chapter = niveau.chapitres.find((ch) => `${niveau.id}-${ch.numero}` === targetKey);
    if (!chapter) return;

    const needsResetType =
      state.activeType !== 'tous' &&
      (hasThemeFilters(niveau)
        ? chapter.theme !== state.activeType
        : !chapter.documents.some((doc) => doc.type === state.activeType));

    if (needsResetType) {
      state.activeType = 'tous';
    }

    state.expandedChapterKey = targetKey;
    state.activeChapterKey = targetKey;

    if (needsResetType) {
      renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
    } else if (!isMobileWalletViewport()) {
      updateSplitDesktopDetail(dom.chaptersContainer, {
        niveau,
        chapitre: chapter,
        getFlashcardsMeta: getStoredFlashcardsProgress,
        getQuizMeta: getStoredQuizProgress,
        onPreview: handleDocumentPreview,
        onStartMethods: (payload) => {
          hapticTap();
          methodsModal.open(payload);
        },
        onStartFlashcards: (payload) => {
          hapticTap();
          flashcards.open(payload);
        },
        onStartQuiz: (payload) => {
          quiz.open(payload);
        },
        scrollMasterItem: true,
      });
    } else {
      expandChapterCardInPlace(targetKey);
      highlightChapterCard(niveau.id, chapter.numero);
    }
    updateShareButtonTooltip();
  };

  const openQuizFromDeepLink = (niveau, chapterKey, quizAction) => {
    if (!niveau || !chapterKey || !quizAction) return;
    const chapter = niveau.chapitres.find((ch) => `${niveau.id}-${ch.numero}` === chapterKey);
    if (!chapter?.quiz) return;
    // Normalise l'ancre sur le chapitre avant d'ouvrir le quiz afin que la fermeture/Précédent retombe proprement sur le chapitre
    const baseHash = buildRouteHash(niveau.id, chapterKey);
    if (window.location.hash !== baseHash) {
      history.replaceState(
        { view: 'level', levelId: niveau.id, chapterNum: extractChapterNumFromKey(chapterKey) },
        '',
        baseHash
      );
    }
    quiz.open({
      niveau,
      chapitre: chapter,
      initialSubthemeId: quizAction.subthemeId || null,
    });
  };

  const syncFromLocation = () => {
    const route = parseLocationHash(validIds);
    if (route) {
      const targetNiveau = state.niveaux.find((n) => n.id === route.levelId);
      const requestedKey = resolveChapterKeyForNum(targetNiveau, route.chapterNum);
      if (state.view !== 'level' || state.activeLevelId !== route.levelId) {
        navigateToLevel(route.levelId, {
          pushHistory: false,
          animateExit: !route.quizAction,
          expandChapterKey: requestedKey,
        });
      } else if (requestedKey && state.activeChapterKey !== requestedKey) {
        applyChapterInCurrentLevel(targetNiveau, requestedKey);
      }
      if (route.quizAction && requestedKey) {
        openQuizFromDeepLink(targetNiveau, requestedKey, route.quizAction);
      }
    } else if (state.view !== 'home') {
      navigateToHome({ pushHistory: false, animateExit: true });
    }
  };

  window.addEventListener('hashchange', () => {
    if (anyModalOpen()) {
      modalHistoryDepth = 0;
      closeAllOpenModals();
    }
    syncFromLocation();
  });

  window.addEventListener('popstate', () => {
    if (ignoringModalPopCount > 0) {
      ignoringModalPopCount -= 1;
      return;
    }

    if (anyModalOpen()) {
      modalHistoryDepth = Math.max(0, modalHistoryDepth - 1);
      closeTopOpenModal();
      return;
    }

    syncFromLocation();
  });

  // Routage initial : racine (sans hash ou #accueil) → toujours Accueil ; hash valide → accès direct classe ou chapitre
  if (initialHashLevel) {
    state.view = 'level';
    state.activeLevelId = initialHashLevel;
    const activeNiveau = getActiveNiveau();
    const requestedKey = resolveChapterKeyForNum(activeNiveau, initialRoute?.chapterNum);
    const initialKey = requestedKey || getDefaultExpandedChapterKey(activeNiveau);
    state.expandedChapterKey = initialKey;
    state.activeChapterKey = initialKey;
    saveLastVisitedChapter(initialHashLevel, initialKey);
    const normalizedHash = buildRouteHash(initialHashLevel, initialKey);
    if (window.location.hash !== normalizedHash) {
      history.replaceState(
        { view: 'level', levelId: initialHashLevel, chapterNum: extractChapterNumFromKey(initialKey) },
        '',
        normalizedHash
      );
    }
    renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: true });
    if (initialKey) {
      const targetChapter = activeNiveau?.chapitres.find(
        (ch) => `${activeNiveau.id}-${ch.numero}` === initialKey
      );
      if (targetChapter) {
        window.requestAnimationFrame(() => {
          if (isMobileWalletViewport()) {
            if (requestedKey) {
              highlightChapterCard(activeNiveau.id, targetChapter.numero);
            } else {
              const card = dom.chaptersContainer.querySelector(
                `.chapter-card[data-chapter-key="${initialKey}"]`
              );
              if (card) scrollExpandedCardIntoComfortZone(card);
            }
          } else {
            const item = dom.chaptersContainer.querySelector(
              `.split-item[data-chapter-key="${initialKey}"]`
            );
            item?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
          }
        });
      }
    }
    if (initialRoute?.quizAction && initialKey) {
      openQuizFromDeepLink(activeNiveau, initialKey, initialRoute.quizAction);
    }
  } else {
    state.view = 'home';
    state.activeLevelId = null;
    renderHomeContent({ animateEnter: true });
  }

  // Précharge discrètement les tailles des paquets de flashcards et des banques de quiz
  state.niveaux.forEach((niveau) => {
    niveau.chapitres.forEach((ch) => {
      if (ch.flashcards) {
        flashcards.prefetchDeck(ch.flashcards);
      }
      if (ch.quiz) {
        quiz.prefetchQuiz(ch.quiz);
      }
    });
  });
}

init();

// Enregistrement discret du Service Worker pour permettre l'accès hors-ligne aux flashcards et quiz
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Silencieux si non supporté ou contexte restreint
    });
  });
}
