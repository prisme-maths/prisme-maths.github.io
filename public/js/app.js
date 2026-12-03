/* Logique applicative principale — Prisme */

import {
  DOC_TYPES,
  initTypeFilters,
  renderChapters,
  renderLevelTabs,
  updateLevelTabsState,
  updateTypeFiltersState,
} from './render.js?v=20261203-1';
import { createPdfPreview, isDesktopPreview } from './preview.js?v=20261203-1';
import { createQuizModule, getStoredQuizProgress } from './quiz.js?v=20261203-1';
import { createFlashcardsModule, getStoredFlashcardsProgress } from './flashcards.js?v=20261203-1';
import { createCommandPalette } from './search.js?v=20261203-1';
import { hapticTap } from './haptics.js?v=20261203-1';
import { showToast } from './toast.js?v=20261203-1';

const STORAGE_KEY = 'prisme_level';
const DATA_URL = './data/ressources.json';

const LEVEL_THEME_COLORS = {
  '6eme': '#E8F0FA',
  '5eme': '#E7F3EC',
  '4eme': '#F9EBEF',
};

const state = {
  niveaux: [],
  activeLevelId: '6eme',
  activeType: 'tous',
};

const dom = {
  levelTabs: document.getElementById('level-tabs'),
  levelPill: document.getElementById('level-pill'),
  typeFilters: document.getElementById('type-filters'),
  filterPill: document.getElementById('filter-pill'),
  levelHead: document.getElementById('level-head'),
  levelTitle: document.getElementById('level-title'),
  chaptersContainer: document.getElementById('chapters-container'),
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

function highlightChapterCard(levelId, chapterNum) {
  const key = `${levelId}-${chapterNum}`;
  window.requestAnimationFrame(() => {
    const card = dom.chaptersContainer.querySelector(`.chapter-card[data-chapter-key="${key}"]`);
    if (!card) return;

    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
  getActiveLevelId: () => state.activeLevelId,
  onSelectChapter: ({ niveau, chapitre }) => {
    const switching = state.activeLevelId !== niveau.id;
    const needsResetType =
      state.activeType !== 'tous' &&
      !chapitre.documents.some((doc) => doc.type === state.activeType);

    if (needsResetType) {
      state.activeType = 'tous';
    }

    if (switching) {
      selectLevel(niveau.id, { updateHash: true });
    } else if (needsResetType) {
      renderActiveView({ instantPill: true });
    }

    highlightChapterCard(niveau.id, chapitre.numero);
  },
  onSelectDoc: ({ niveau, chapitre, doc, triggerEl }) => {
    preview.open({ niveau, chapitre, doc, triggerEl });
  },
  onSelectFlashcards: ({ niveau, chapitre, triggerEl }) => {
    if (state.activeLevelId !== niveau.id) {
      selectLevel(niveau.id, { updateHash: true });
    }
    flashcards.open({ niveau, chapitre, triggerEl });
  },
  onSelectQuiz: ({ niveau, chapitre, triggerEl }) => {
    if (state.activeLevelId !== niveau.id) {
      selectLevel(niveau.id, { updateHash: true });
    }
    quiz.open({ niveau, chapitre, triggerEl });
  },
});

function readStoredLevel() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredLevel(levelId) {
  try {
    window.localStorage.setItem(STORAGE_KEY, levelId);
  } catch {
    // Stockage local indisponible
  }
}

function getLevelFromHash(validIds) {
  const hash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
  return validIds.has(hash) ? hash : null;
}

function getActiveNiveau() {
  return state.niveaux.find((n) => n.id === state.activeLevelId) || state.niveaux[0];
}

function updateThemeColor(levelId) {
  const meta = dom.themeColorMeta || document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', LEVEL_THEME_COLORS[levelId] || '#F7F8FA');
  }
}

function filterChapitres(niveau, activeType) {
  return niveau.chapitres
    .map((chapitre) => {
      const filteredDocs =
        activeType === 'tous'
          ? chapitre.documents
          : chapitre.documents.filter((doc) => doc.type === activeType);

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
}

function refreshQuizProgressUI() {
  const niveau = getActiveNiveau();
  if (!niveau) return;

  const bands = dom.chaptersContainer.querySelectorAll('.chapter-quiz-band');
  const quizChapters = filterChapitres(niveau, state.activeType).filter((ch) => ch.quiz);
  bands.forEach((band, i) => {
    const ch = quizChapters[i];
    if (!ch) return;
    const meta = getStoredQuizProgress(ch.quiz);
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
}

function renderActiveView({ instantPill = false, instantFilterPill = false, animateHeading = false } = {}) {
  const niveau = getActiveNiveau();
  if (!niveau) return;

  document.documentElement.dataset.level = niveau.id;
  updateThemeColor(niveau.id);
  updateLevelTabsState(dom.levelTabs, dom.levelPill, niveau.id, instantPill);

  dom.levelTitle.textContent = niveau.nomComplet;

  if (animateHeading && dom.levelHead) {
    dom.levelHead.classList.remove('is-animating');
    void dom.levelHead.offsetWidth;
    dom.levelHead.classList.add('is-animating');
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

  renderChapters(dom.chaptersContainer, {
    niveau,
    chapitres: filteredChapters,
    query: '',
    activeType: state.activeType,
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
    onResetFilters: () => {
      hapticTap();
      state.activeType = 'tous';
      renderActiveView({ instantPill: true });
    },
    onSwitchLevel: (levelId) => {
      hapticTap();
      selectLevel(levelId, { updateHash: true });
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

function selectLevel(levelId, { updateHash = true, instantPill = false } = {}) {
  if (!state.niveaux.some((n) => n.id === levelId)) return;

  state.activeLevelId = levelId;
  writeStoredLevel(levelId);

  if (updateHash && window.location.hash !== `#${levelId}`) {
    history.replaceState(null, '', `#${levelId}`);
  }

  renderActiveView({ instantPill, instantFilterPill: true, animateHeading: !instantPill });
}

function setupSearchShortcutLabel() {
  if (!dom.searchKbd) return;
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  dom.searchKbd.textContent = isMac ? '⌘K' : '/';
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
        commandPalette.open({ triggerEl: dom.searchTrigger });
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
      commandPalette.open({ triggerEl: dom.searchTrigger });
    }
  });
}

function setupShareButton() {
  let resetTimer = null;

  dom.shareBtn.addEventListener('click', async () => {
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
  const reposition = () => {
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
  const fallbackLevel = state.niveaux[0]?.id || '6eme';
  const hashLevel = getLevelFromHash(validIds);
  const storedLevel = readStoredLevel();
  const initialLevel =
    hashLevel || (storedLevel && validIds.has(storedLevel) ? storedLevel : fallbackLevel);

  state.activeLevelId = initialLevel;
  if (storedLevel !== initialLevel) {
    writeStoredLevel(initialLevel);
  }

  renderLevelTabs(dom.levelTabs, dom.levelPill, state.niveaux, state.activeLevelId, (levelId) => {
    if (levelId !== state.activeLevelId) {
      hapticTap();
    }
    selectLevel(levelId, { updateHash: true });
  });

  initTypeFilters(dom.typeFilters, dom.filterPill, (typeId) => {
    if (typeId !== state.activeType) {
      hapticTap();
    }
    state.activeType = typeId;
    renderActiveView({ instantPill: true });
  });

  commandPalette.refreshIndex();
  setupSearchShortcutLabel();
  setupKeyboardShortcuts();
  setupShareButton();
  setupResizeSync();

  window.addEventListener('hashchange', () => {
    const next = getLevelFromHash(validIds);
    if (next && next !== state.activeLevelId) {
      selectLevel(next, { updateHash: false });
    } else if (!next && window.location.hash) {
      selectLevel(fallbackLevel, { updateHash: true });
    }
  });

  if (!hashLevel && initialLevel) {
    history.replaceState(null, '', `#${initialLevel}`);
  }

  renderActiveView({ instantPill: true, instantFilterPill: true });

  // Précharge discrètement les tailles des paquets de flashcards pour afficher « 0 / 16 maîtrisées » d'emblée
  state.niveaux.forEach((niveau) => {
    niveau.chapitres.forEach((ch) => {
      if (ch.flashcards) {
        flashcards.prefetchDeck(ch.flashcards);
      }
    });
  });
}

init();
