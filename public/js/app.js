/* Logique applicative principale — PRISME (Accueil, Classes & Transitions flou fondu) */

import {
  DOC_TYPES,
  initTypeFilters,
  isMobileWalletViewport,
  isWalletAccordionActive,
  renderChapters,
  renderHomeCards,
  renderLevelTabs,
  syncMobileChapterA11y,
  updateLevelTabsState,
  updateSplitDesktopDetail,
  updateTypeFiltersState,
} from './render.js?v=20261205-2';
import { createPdfPreview, isDesktopPreview } from './preview.js?v=20261205-2';
import { createQuizModule, getStoredQuizProgress } from './quiz.js?v=20261205-2';
import { createFlashcardsModule, getStoredFlashcardsProgress } from './flashcards.js?v=20261205-2';
import { createCommandPalette } from './search.js?v=20261205-2';
import { hapticTap } from './haptics.js?v=20261205-2';
import { showToast } from './toast.js?v=20261205-2';

const DATA_URL = './data/ressources.json';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const EXIT_TRANSITION_MS = 120;

/* === PROTOTYPE COMPARATIF DESKTOP (sessionStorage + data-desktop-layout) === */
const DESKTOP_LAYOUT_STORAGE_KEY = 'prisme_desktop_layout_proto';
const VALID_DESKTOP_LAYOUTS = new Set(['split', 'grid', 'wallet']);

function loadSavedDesktopLayout() {
  try {
    const saved = window.sessionStorage.getItem(DESKTOP_LAYOUT_STORAGE_KEY);
    if (saved && VALID_DESKTOP_LAYOUTS.has(saved)) {
      return saved;
    }
  } catch {
    // sessionStorage indisponible
  }
  return 'split';
}

const THEME_COLORS = {
  home: '#F7F8FA',
  '6eme': '#E8F0FA',
  '5eme': '#E7F3EC',
  '4eme': '#F9EBEF',
};

const state = {
  niveaux: [],
  view: 'home', // 'home' | 'level'
  activeLevelId: null,
  activeType: 'tous',
  expandedChapterKey: null,
  /* État prototype comparatif desktop */
  desktopLayout: loadSavedDesktopLayout(), // 'split' | 'grid' | 'wallet'
  activeChapterKey: null, // Mode 1 (split)
  gridDetailChapterKey: null, // Mode 2 (grid) : null = vue grille, string = vue chapitre dédiée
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
  levelView: document.getElementById('level-view'),
  levelHead: document.getElementById('level-head'),
  levelTitle: document.getElementById('level-title'),
  levelToolbar: document.getElementById('level-toolbar'),
  chaptersContainer: document.getElementById('chapters-container'),
  desktopLayoutSwitcher: document.getElementById('desktop-layout-switcher'),
  searchTrigger: document.getElementById('search-trigger'),
  searchKbd: document.getElementById('search-kbd'),
  shareBtn: document.getElementById('share-btn'),
  shareBtnLabel: document.getElementById('share-btn-label'),
  themeColorMeta: document.getElementById('theme-color-meta'),
};

const preview = createPdfPreview();
const quiz = createQuizModule({
  onProgressChange: () => {
    refreshQuizProgressUI();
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

const chapterAnimCleanups = new WeakMap();

function getDefaultExpandedChapterKey(niveau) {
  if (!niveau || !Array.isArray(niveau.chapitres) || niveau.chapitres.length === 0) {
    return null;
  }
  const populated = niveau.chapitres.filter(
    (ch) => (ch.documents && ch.documents.length > 0) || ch.flashcards || ch.quiz
  );
  const targetChapter =
    populated.length > 0
      ? populated[populated.length - 1]
      : niveau.chapitres[niveau.chapitres.length - 1];
  return `${niveau.id}-${targetChapter.numero}`;
}

function scrollExpandedCardIntoComfortZone(cardEl) {
  if (!cardEl || !cardEl.isConnected || !cardEl.classList.contains('is-expanded')) return;
  if (!isWalletAccordionActive()) return;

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
 * l'ouverture et/ou la fermeture d'une ou plusieurs cartes de chapitres (mobile & Mode 3 wallet).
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

  if (prefersReducedMotion() || !isWalletAccordionActive()) {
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

  if (state.activeType === 'tous') {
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
  if (state.activeType === 'tous') {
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

const commandPalette = createCommandPalette({
  getNiveaux: () => state.niveaux,
  getActiveLevelId: () => (state.view === 'level' ? state.activeLevelId : null),
  onSelectChapter: ({ niveau, chapitre }) => {
    const targetKey = `${niveau.id}-${chapitre.numero}`;
    const switching = state.view !== 'level' || state.activeLevelId !== niveau.id;
    const needsResetType =
      state.activeType !== 'tous' &&
      !chapitre.documents.some((doc) => doc.type === state.activeType);

    if (needsResetType) {
      state.activeType = 'tous';
    }

    state.expandedChapterKey = targetKey;
    state.activeChapterKey = targetKey;

    const isDesktop = !isMobileWalletViewport();
    const openGridDetail = isDesktop && state.desktopLayout === 'grid';
    state.gridDetailChapterKey = openGridDetail ? targetKey : null;

    if (switching) {
      navigateToLevel(niveau.id, {
        pushHistory: true,
        animateExit: false,
        expandChapterKey: targetKey,
        openGridDetailKey: openGridDetail ? targetKey : null,
      });
    } else if (needsResetType || openGridDetail) {
      renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
      if (openGridDetail && window.scrollY > 120) {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    } else if (isDesktop && state.desktopLayout === 'split') {
      const filtered = filterChapitres(niveau, state.activeType);
      const matched = filtered.find((ch) => `${niveau.id}-${ch.numero}` === targetKey) || chapitre;
      updateSplitDesktopDetail(dom.chaptersContainer, {
        niveau,
        chapitre: matched,
        getFlashcardsMeta: getStoredFlashcardsProgress,
        getQuizMeta: getStoredQuizProgress,
        onPreview: handleDocumentPreview,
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

    if (!openGridDetail) {
      highlightChapterCard(niveau.id, chapitre.numero);
    }
  },
  onSelectDoc: ({ niveau, chapitre, doc, triggerEl }) => {
    preview.open({ niveau, chapitre, doc, triggerEl });
  },
  onSelectFlashcards: ({ niveau, chapitre, triggerEl }) => {
    if (state.view !== 'level' || state.activeLevelId !== niveau.id) {
      navigateToLevel(niveau.id, { pushHistory: true, animateExit: false });
    }
    flashcards.open({ niveau, chapitre, triggerEl });
  },
  onSelectQuiz: ({ niveau, chapitre, triggerEl }) => {
    if (state.view !== 'level' || state.activeLevelId !== niveau.id) {
      navigateToLevel(niveau.id, { pushHistory: true, animateExit: false });
    }
    quiz.open({ niveau, chapitre, triggerEl });
  },
});

function getLevelFromHash(validIds) {
  const hash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
  if (!hash || hash === 'accueil') return null;
  return validIds.has(hash) ? hash : null;
}

function getActiveNiveau() {
  return state.niveaux.find((n) => n.id === state.activeLevelId) || null;
}

function updateThemeColor(key) {
  const meta = dom.themeColorMeta || document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_COLORS[key] || THEME_COLORS.home);
  }
}

function filterChapitres(niveau, activeType) {
  return niveau.chapitres
    .map((chapitre) => {
      const docs = Array.isArray(chapitre.documents) ? chapitre.documents : [];
      if (activeType === 'tous') {
        return { ...chapitre, documents: docs };
      }
      const filteredDocs = docs.filter((doc) => doc.type === activeType);
      return filteredDocs.length > 0 ? { ...chapitre, documents: filteredDocs } : null;
    })
    .filter(Boolean);
}

function computeTypeCounts(niveau) {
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
  if (state.activeType === 'tous') return [];

  return state.niveaux
    .filter((n) => n.id !== state.activeLevelId)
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

  // Synchronise également les badges compacts des tuiles Mode 2 (grid)
  dom.chaptersContainer.querySelectorAll('[data-tile-fc-url]').forEach((badge) => {
    const url = badge.dataset.tileFcUrl;
    const meta = getStoredFlashcardsProgress(url);
    const span = badge.querySelector('span');
    if (!meta || !span) return;
    span.textContent =
      meta.mastered > 0 && meta.total > 0 ? `Flashcards · ${meta.mastered}/${meta.total}` : 'Flashcards';
  });
}

function refreshQuizProgressUI() {
  if (state.view !== 'level') return;

  const bands = dom.chaptersContainer.querySelectorAll('.chapter-quiz-band');
  bands.forEach((band) => {
    const url = band.dataset.quizUrl;
    if (!url) return;
    const meta = getStoredQuizProgress(url);
    if (!meta || meta.tested <= 0) return;

    const badgeEl = band.querySelector('.chapter-quiz-badge');
    if (badgeEl) {
      badgeEl.textContent = meta.total ? `${meta.tested} / ${meta.total}` : `${meta.tested} testées`;
    }
    if (meta.total > 0) {
      const ratio = Math.min(1, meta.tested / meta.total);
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
      barFill.style.setProperty('--quiz-ratio', String(ratio));
    }
  });

  // Synchronise également les badges compacts des tuiles Mode 2 (grid)
  dom.chaptersContainer.querySelectorAll('[data-tile-quiz-url]').forEach((badge) => {
    const url = badge.dataset.tileQuizUrl;
    const meta = getStoredQuizProgress(url);
    const span = badge.querySelector('span');
    if (!meta || !span) return;
    span.textContent =
      meta.tested > 0 && meta.total > 0 ? `Quiz · ${meta.tested}/${meta.total}` : 'Quiz';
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

  if (animateEnter) {
    replayAnimation(dom.homeHead, 'is-entering');
  }
}

/* === PROTOTYPE COMPARATIF DESKTOP : PILOTE DES 3 MODES === */
function applyDesktopLayout(layout, { rerender = true } = {}) {
  const nextLayout = VALID_DESKTOP_LAYOUTS.has(layout) ? layout : 'split';
  state.desktopLayout = nextLayout;
  document.body.dataset.desktopLayout = nextLayout;

  try {
    window.sessionStorage.setItem(DESKTOP_LAYOUT_STORAGE_KEY, nextLayout);
  } catch {
    // sessionStorage indisponible
  }

  if (dom.desktopLayoutSwitcher) {
    dom.desktopLayoutSwitcher.querySelectorAll('.layout-switcher-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.layout === nextLayout));
    });
  }

  if (rerender && state.view === 'level') {
    const niveau = getActiveNiveau();
    if (nextLayout === 'grid') {
      state.gridDetailChapterKey = null;
    } else if (nextLayout === 'split' && niveau) {
      const filtered = filterChapitres(niveau, state.activeType);
      const valid = filtered.some((ch) => `${niveau.id}-${ch.numero}` === state.activeChapterKey);
      if (!valid) {
        state.activeChapterKey =
          state.activeType === 'tous'
            ? getDefaultExpandedChapterKey(niveau)
            : filtered[0]
              ? `${niveau.id}-${filtered[0].numero}`
              : null;
      }
    } else if (nextLayout === 'wallet' && niveau && !state.expandedChapterKey) {
      state.expandedChapterKey = getDefaultExpandedChapterKey(niveau);
    }

    renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
  }
}

function setupDesktopLayoutSwitcher() {
  applyDesktopLayout(state.desktopLayout, { rerender: false });
  if (!dom.desktopLayoutSwitcher) return;

  dom.desktopLayoutSwitcher.querySelectorAll('.layout-switcher-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLayout = btn.dataset.layout;
      if (!nextLayout || nextLayout === state.desktopLayout) return;
      hapticTap();
      applyDesktopLayout(nextLayout, { rerender: true });
    });
  });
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
}

function handleOpenGridChapter(chapterKey) {
  hapticTap();
  state.gridDetailChapterKey = chapterKey;
  renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
  if (window.scrollY > 120) {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
}

function handleCloseGridChapter() {
  if (!state.gridDetailChapterKey) return;
  hapticTap();
  state.gridDetailChapterKey = null;
  renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: false });
}
/* === /PROTOTYPE COMPARATIF DESKTOP === */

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

  const counts = computeTypeCounts(niveau);
  if (state.activeType !== 'tous' && (counts[state.activeType] ?? 0) === 0) {
    state.activeType = 'tous';
  }

  updateTypeFiltersState(
    dom.typeFilters,
    dom.filterPill,
    counts,
    state.activeType,
    instantFilterPill
  );

  const filteredChapters = filterChapitres(niveau, state.activeType);
  const otherLevelMatches = filteredChapters.length === 0 ? findMatchesInOtherLevels() : [];
  const expandedChapterKeys =
    state.activeType === 'tous'
      ? new Set(state.expandedChapterKey ? [state.expandedChapterKey] : [])
      : 'all';

  // Garde la sélection Mode 1 (split) et Mode 2 (grid) cohérente avec la liste filtrée
  if (filteredChapters.length > 0) {
    const splitValid = filteredChapters.some(
      (ch) => `${niveau.id}-${ch.numero}` === state.activeChapterKey
    );
    if (!splitValid) {
      const fallback =
        state.activeType === 'tous'
          ? filteredChapters[filteredChapters.length - 1]
          : filteredChapters[0];
      state.activeChapterKey = `${niveau.id}-${fallback.numero}`;
    }

    if (
      state.gridDetailChapterKey &&
      !filteredChapters.some((ch) => `${niveau.id}-${ch.numero}` === state.gridDetailChapterKey)
    ) {
      state.gridDetailChapterKey = null;
    }
  } else {
    state.activeChapterKey = null;
    state.gridDetailChapterKey = null;
  }

  renderChapters(dom.chaptersContainer, {
    niveau,
    chapitres: filteredChapters,
    query: '',
    activeType: state.activeType,
    desktopLayout: state.desktopLayout,
    activeChapterKey: state.activeChapterKey,
    gridDetailChapterKey: state.gridDetailChapterKey,
    expandedChapterKeys,
    otherLevelMatches,
    getFlashcardsMeta: getStoredFlashcardsProgress,
    getQuizMeta: getStoredQuizProgress,
    onPreview: handleDocumentPreview,
    onStartFlashcards: (payload) => {
      hapticTap();
      flashcards.open(payload);
    },
    onStartQuiz: (payload) => {
      quiz.open(payload);
    },
    onToggleChapter: handleToggleChapter,
    onSelectSplitChapter: handleSelectSplitChapter,
    onOpenGridChapter: handleOpenGridChapter,
    onCloseGridChapter: handleCloseGridChapter,
    onResetFilters: () => {
      hapticTap();
      state.activeType = 'tous';
      state.expandedChapterKey = getDefaultExpandedChapterKey(niveau);
      state.activeChapterKey = getDefaultExpandedChapterKey(niveau);
      state.gridDetailChapterKey = null;
      renderLevelContent({ instantPill: true, animateEnter: false });
    },
    onSwitchLevel: (levelId) => {
      hapticTap();
      navigateToLevel(levelId, { pushHistory: true, animateExit: true });
    },
  });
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
    history.pushState({ view: 'home' }, '', `${window.location.pathname}${window.location.search}`);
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

function navigateToLevel(
  levelId,
  { pushHistory = true, animateExit = true, expandChapterKey = null, openGridDetailKey = null } = {}
) {
  const targetNiveau = state.niveaux.find((n) => n.id === levelId);
  if (!targetNiveau) return;

  const comingFromHome = state.view !== 'level';
  const sameLevel = state.view === 'level' && state.activeLevelId === levelId && !dom.levelView.hidden;
  if (sameLevel) return;

  state.view = 'level';
  state.activeLevelId = levelId;
  state.activeType = 'tous';
  const defaultKey = getDefaultExpandedChapterKey(targetNiveau);
  state.expandedChapterKey = expandChapterKey || defaultKey;
  state.activeChapterKey = expandChapterKey || defaultKey;
  state.gridDetailChapterKey = openGridDetailKey || null;

  if (pushHistory && window.location.hash !== `#${levelId}`) {
    history.pushState({ view: 'level', levelId }, '', `#${levelId}`);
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

function setupBrandHomeLink() {
  if (!dom.brandHomeLink) return;
  dom.brandHomeLink.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    hapticTap();
    if (commandPalette.isOpen()) commandPalette.close({ restoreFocus: false });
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
    if (event.key === 'Escape') {
      if (commandPalette.isOpen()) {
        event.preventDefault();
        commandPalette.close();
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
        return;
      }

      if (
        !isMobileWalletViewport() &&
        state.view === 'level' &&
        state.desktopLayout === 'grid' &&
        state.gridDetailChapterKey
      ) {
        event.preventDefault();
        handleCloseGridChapter();
      }
      return;
    }

    // Cmd+K ou Ctrl+K pour ouvrir / fermer la fenêtre de recherche globale
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      if (quiz.isOpen() || flashcards.isOpen()) return;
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
      if (preview.isOpen() || quiz.isOpen() || flashcards.isOpen() || commandPalette.isOpen()) return;

      event.preventDefault();
      commandPalette.open({ triggerEl: getActiveSearchTrigger() });
    }
  });
}

function setupShareButton() {
  let resetTimer = null;

  dom.shareBtn.addEventListener('click', async () => {
    if (state.view !== 'level' || !state.activeLevelId) return;
    hapticTap();

    const niveau = getActiveNiveau();
    const shareUrl = `${window.location.href.split('#')[0]}#${state.activeLevelId}`;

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

    showToast(`Lien de la classe de ${niveau?.label || state.activeLevelId} copié`);

    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      dom.shareBtn.classList.remove('is-copied');
      dom.shareBtn.title = 'Copier le lien direct vers ce niveau';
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
  const initialHashLevel = getLevelFromHash(validIds);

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

  initTypeFilters(dom.typeFilters, dom.filterPill, (typeId) => {
    if (typeId !== state.activeType) {
      hapticTap();
    }
    state.activeType = typeId;
    const niveau = getActiveNiveau();
    if (typeId === 'tous') {
      state.expandedChapterKey = getDefaultExpandedChapterKey(niveau);
    } else if (niveau && state.desktopLayout === 'split' && !isMobileWalletViewport()) {
      // Mode 1 (split) : bascule automatiquement sur le premier chapitre correspondant au filtre
      const matching = filterChapitres(niveau, typeId);
      state.activeChapterKey = matching[0] ? `${niveau.id}-${matching[0].numero}` : null;
    }
    renderLevelContent({ instantPill: true, animateEnter: false });
  });

  commandPalette.refreshIndex();
  setupDesktopLayoutSwitcher();
  setupBrandHomeLink();
  setupSearchShortcutLabel();
  setupKeyboardShortcuts();
  setupShareButton();
  setupResizeSync();

  const syncFromLocation = () => {
    const nextLevel = getLevelFromHash(validIds);
    if (nextLevel) {
      if (state.view !== 'level' || state.activeLevelId !== nextLevel) {
        navigateToLevel(nextLevel, { pushHistory: false, animateExit: true });
      }
    } else if (state.view !== 'home') {
      navigateToHome({ pushHistory: false, animateExit: true });
    }
  };

  window.addEventListener('hashchange', syncFromLocation);
  window.addEventListener('popstate', syncFromLocation);

  // Routage initial : racine (sans hash ou #accueil) → toujours Accueil ; hash valide → accès direct classe
  if (initialHashLevel) {
    state.view = 'level';
    state.activeLevelId = initialHashLevel;
    const defaultKey = getDefaultExpandedChapterKey(getActiveNiveau());
    state.expandedChapterKey = defaultKey;
    state.activeChapterKey = defaultKey;
    state.gridDetailChapterKey = null;
    renderLevelContent({ instantPill: true, instantFilterPill: true, animateEnter: true });
  } else {
    state.view = 'home';
    state.activeLevelId = null;
    renderHomeContent({ animateEnter: true });
  }

  // Précharge discrètement les tailles des paquets de flashcards
  state.niveaux.forEach((niveau) => {
    niveau.chapitres.forEach((ch) => {
      if (ch.flashcards) {
        flashcards.prefetchDeck(ch.flashcards);
      }
    });
  });
}

init();
