/* Logique applicative principale — Maths Twinger */

import {
  DOC_TYPES,
  getTypeBadgeLabel,
  getTypePluralLabel,
  initTypeFilters,
  renderChapters,
  renderExampleNotice,
  renderLevelTabs,
  updateLevelTabsState,
  updateTypeFiltersState,
} from './render.js';
import { createPdfPreview, isDesktopPreview } from './preview.js';
import { createQuizModule, getStoredQuizProgress } from './quiz.js';

const STORAGE_KEY = 'maths-twinger:level';
const DATA_URL = './data/ressources.json';

const state = {
  niveaux: [],
  activeLevelId: '6eme',
  activeType: 'tous',
  query: '',
};

const dom = {
  controlsBand: document.getElementById('controls-band'),
  levelTabs: document.getElementById('level-tabs'),
  levelPill: document.getElementById('level-pill'),
  typeFilters: document.getElementById('type-filters'),
  filterPill: document.getElementById('filter-pill'),
  levelIdentity: document.getElementById('level-identity'),
  levelEmblem: document.getElementById('level-emblem'),
  levelKicker: document.getElementById('level-kicker'),
  levelTitle: document.getElementById('level-title'),
  levelStats: document.getElementById('level-stats'),
  exampleNoticeSlot: document.getElementById('example-notice-slot'),
  chaptersContainer: document.getElementById('chapters-container'),
  searchBox: document.getElementById('search-box'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  shareBtn: document.getElementById('share-btn'),
  shareBtnLabel: document.getElementById('share-btn-label'),
};

const preview = createPdfPreview();
const quiz = createQuizModule({
  onProgressChange: () => {
    refreshQuizBadges();
  },
});

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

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
    // Stockage local indisponible (navigation privée stricte)
  }
}

function getLevelFromHash(validIds) {
  const hash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
  return validIds.has(hash) ? hash : null;
}

function getActiveNiveau() {
  return state.niveaux.find((n) => n.id === state.activeLevelId) || state.niveaux[0];
}

function filterChapitres(niveau, activeType, rawQuery) {
  const tokens = normalizeText(rawQuery).split(/\s+/).filter(Boolean);

  return niveau.chapitres
    .map((chapitre) => {
      const chapterHaystack = normalizeText(
        [
          `ch ${chapitre.numero}`,
          `ch. ${chapitre.numero}`,
          `chapitre ${chapitre.numero}`,
          chapitre.numero,
          chapitre.titre,
          ...(chapitre.motsCles || []),
        ].join(' ')
      );

      const filteredDocs = chapitre.documents.filter((doc) => {
        if (activeType !== 'tous' && doc.type !== activeType) {
          return false;
        }
        if (tokens.length === 0) {
          return true;
        }

        const docHaystack = normalizeText(
          [
            chapterHaystack,
            doc.titre,
            doc.type,
            getTypeBadgeLabel(doc.type),
            getTypePluralLabel(doc.type),
          ].join(' ')
        );

        return tokens.every((token) => docHaystack.includes(token));
      });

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
  if (!state.query.trim() && state.activeType === 'tous') return [];

  return state.niveaux
    .filter((n) => n.id !== state.activeLevelId)
    .map((niveau) => {
      const matchingChapters = filterChapitres(niveau, state.activeType, state.query);
      const count = matchingChapters.reduce((sum, ch) => sum + ch.documents.length, 0);
      return count > 0 ? { niveau, count } : null;
    })
    .filter(Boolean);
}

function updateStats(chapitres) {
  const chapterCount = chapitres.length;
  const docCount = chapitres.reduce((sum, ch) => sum + ch.documents.length, 0);
  const chLabel = chapterCount > 1 ? 'chapitres' : 'chapitre';
  const docLabel = docCount > 1 ? 'documents' : 'document';
  dom.levelStats.textContent = `${chapterCount} ${chLabel} · ${docCount} ${docLabel}`;
}

function refreshQuizBadges() {
  const niveau = getActiveNiveau();
  if (!niveau) return;
  const bands = dom.chaptersContainer.querySelectorAll('.chapter-quiz-band');
  const quizChapters = filterChapitres(niveau, state.activeType, state.query).filter((ch) => ch.quiz);
  bands.forEach((band, i) => {
    const ch = quizChapters[i];
    if (!ch) return;
    const meta = getStoredQuizProgress(ch.quiz);
    if (!meta || meta.tested <= 0) return;

    const badgeEl = band.querySelector('.chapter-quiz-badge');
    if (badgeEl) {
      badgeEl.textContent = meta.total ? `${meta.tested} / ${meta.total} testées` : `${meta.tested} testées`;
    }
    if (meta.total > 0) {
      const ratio = Math.min(1, meta.tested / meta.total);
      let barFill = band.querySelector('.chapter-quiz-progress-fill');
      if (!barFill) {
        const copy = band.querySelector('.chapter-quiz-copy');
        if (copy) {
          const track = document.createElement('div');
          track.className = 'chapter-quiz-progress';
          track.setAttribute('aria-hidden', 'true');
          barFill = document.createElement('div');
          barFill.className = 'chapter-quiz-progress-fill';
          track.appendChild(barFill);
          copy.appendChild(track);
        }
      }
      if (barFill) {
        barFill.style.setProperty('--quiz-ratio', String(ratio));
      }
    }
  });
}

function renderActiveView({ instantPill = false, instantFilterPill = false, animateHeading = false } = {}) {
  const niveau = getActiveNiveau();
  if (!niveau) return;

  document.documentElement.dataset.level = niveau.id;
  updateLevelTabsState(dom.levelTabs, dom.levelPill, niveau.id, instantPill);

  if (dom.levelEmblem) dom.levelEmblem.textContent = niveau.label;
  dom.levelKicker.textContent = `Classe de ${niveau.label}`;
  dom.levelTitle.textContent = niveau.nomComplet;

  if (animateHeading && dom.levelIdentity) {
    dom.levelIdentity.classList.remove('is-animating');
    void dom.levelIdentity.offsetWidth;
    dom.levelIdentity.classList.add('is-animating');
  }

  const counts = computeTypeCounts(niveau);
  updateTypeFiltersState(
    dom.typeFilters,
    dom.filterPill,
    counts,
    state.activeType,
    instantFilterPill
  );

  renderExampleNotice(dom.exampleNoticeSlot, niveau);

  const filteredChapters = filterChapitres(niveau, state.activeType, state.query);
  updateStats(filteredChapters);

  const otherLevelMatches = filteredChapters.length === 0 ? findMatchesInOtherLevels() : [];

  renderChapters(dom.chaptersContainer, {
    niveau,
    chapitres: filteredChapters,
    query: state.query.trim(),
    activeType: state.activeType,
    otherLevelMatches,
    getQuizMeta: getStoredQuizProgress,
    onPreview: handleDocumentPreview,
    onStartQuiz: (payload) => {
      quiz.open(payload);
    },
    onResetFilters: () => {
      state.activeType = 'tous';
      state.query = '';
      dom.searchInput.value = '';
      dom.searchBox.classList.remove('has-value');
      renderActiveView();
    },
    onSwitchLevel: (levelId) => {
      selectLevel(levelId, { updateHash: true });
    },
  });
}

function handleDocumentPreview(event, payload) {
  // Laisser les clics modifiés (Cmd/Ctrl/Shift/bouton du milieu) ouvrir un nouvel onglet
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return;
  }

  // Sur mobile ou écran tactile, ouvrir directement dans le lecteur natif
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

function setupSearch() {
  const syncSearch = () => {
    state.query = dom.searchInput.value;
    dom.searchBox.classList.toggle('has-value', state.query.length > 0);
    renderActiveView({ instantPill: true, instantFilterPill: true });
  };

  dom.searchInput.addEventListener('input', syncSearch);

  dom.searchClear.addEventListener('click', () => {
    dom.searchInput.value = '';
    syncSearch();
    dom.searchInput.focus();
  });
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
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

      if (document.activeElement === dom.searchInput && dom.searchInput.value) {
        event.preventDefault();
        dom.searchInput.value = '';
        state.query = '';
        dom.searchBox.classList.remove('has-value');
        renderActiveView({ instantPill: true, instantFilterPill: true });
      }
      return;
    }

    // Raccourci "/" pour activer la recherche instantanée
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) {
        return;
      }
      if (preview.isOpen() || quiz.isOpen()) return;

      event.preventDefault();
      dom.searchInput.focus();
      dom.searchInput.select();
    }
  });
}

function setupShareButton() {
  let resetTimer = null;

  dom.shareBtn.addEventListener('click', async () => {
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
    dom.shareBtnLabel.textContent = 'Lien copié';

    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      dom.shareBtn.classList.remove('is-copied');
      dom.shareBtnLabel.textContent = 'Copier le lien';
    }, 1800);
  });
}

function setupStickyGlass() {
  if (!dom.controlsBand) return;
  let ticking = false;

  const update = () => {
    ticking = false;
    dom.controlsBand.classList.toggle('is-scrolled', window.scrollY > 12);
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    },
    { passive: true }
  );

  update();
}

function setupCardHoverHalo() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  dom.chaptersContainer.addEventListener(
    'pointermove',
    (event) => {
      const card = event.target.closest('.chapter-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    },
    { passive: true }
  );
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
    selectLevel(levelId, { updateHash: true });
  });

  initTypeFilters(dom.typeFilters, dom.filterPill, (typeId) => {
    state.activeType = typeId;
    renderActiveView({ instantPill: true });
  });

  setupSearch();
  setupKeyboardShortcuts();
  setupShareButton();
  setupStickyGlass();
  setupCardHoverHalo();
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
}

init();
