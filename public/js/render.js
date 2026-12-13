/* Rendu DOM modulaire — Lignes PDF cliquables + bandeaux filigrane */

import { getValidMethods } from './methods.js?v=20261210-2';

export const DOC_TYPES = [
  { id: 'tous', label: 'Tous', badge: 'Tous' },
  { id: 'cours', label: 'Cours', badge: 'Cours' },
  { id: 'activite', label: 'Activités', badge: 'Activité' },
  { id: 'exercice', label: 'Exercices', badge: 'Exercices' },
  { id: 'corrige', label: 'Corrigés', badge: 'Corrigé' },
  { id: 'evaluation', label: 'Évaluations', badge: 'Évaluation' },
];

const TYPE_MAP = new Map(DOC_TYPES.map((t) => [t.id, t]));

const MOBILE_WALLET_MQ = '(max-width: 767px)';

export function isMobileWalletViewport() {
  return window.matchMedia(MOBILE_WALLET_MQ).matches;
}

const ICONS = {
  chevronDown: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  `,
  arrowRight: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
  check: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `,
  download: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="7 10 12 15 17 10"></polyline>
      <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
  `,
  quiz: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 11l3 3L22 4"></path>
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
    </svg>
  `,
  flashcards: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="14" height="13" rx="2.5"></rect>
      <path d="M7 7V5.5A2.5 2.5 0 0 1 9.5 3H19a2.5 2.5 0 0 1 2.5 2.5V15a2.5 2.5 0 0 1-2.5 2.5H17"></path>
    </svg>
  `,
  methods: `
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="7.5 5 19.5 12 7.5 19"></polygon>
    </svg>
  `,
  docCours: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
    </svg>
  `,
  docActivite: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9"></circle>
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>
    </svg>
  `,
  docExercice: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 20h9"></path>
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
    </svg>
  `,
  docCorrige: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
      <polyline points="22 4 12 14.01 9 11.01"></polyline>
    </svg>
  `,
  docEvaluation: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path>
      <path d="M9 14l2 2 4-4"></path>
    </svg>
  `,
};

export function getDocTypeIcon(type) {
  switch (type) {
    case 'cours':
      return ICONS.docCours;
    case 'activite':
      return ICONS.docActivite;
    case 'exercice':
      return ICONS.docExercice;
    case 'corrige':
      return ICONS.docCorrige;
    case 'evaluation':
      return ICONS.docEvaluation;
    default:
      return ICONS.docCours;
  }
}

export function getTypeBadgeLabel(type) {
  return TYPE_MAP.get(type)?.badge ?? type;
}

export function getTypePluralLabel(type) {
  return TYPE_MAP.get(type)?.label ?? type;
}

function formatDocCount(count) {
  if (count <= 0) return 'À venir';
  return `${count} ${count > 1 ? 'fiches' : 'fiche'}`;
}

/**
 * Rendu dynamique des 3 cartes de niveaux sur la page d'accueil depuis ressources.json.
 */
export function renderHomeCards(container, niveaux, onSelectLevel) {
  container.innerHTML = '';
  const fragment = document.createDocumentFragment();

  niveaux.forEach((niveau, index) => {
    const chapCount = niveau.chapitres.length;
    const docCount = niveau.chapitres.reduce((sum, ch) => sum + ch.documents.length, 0);
    const hasQuiz = niveau.chapitres.some((ch) => Boolean(ch.quiz));
    const hasFlashcards = niveau.chapitres.some((ch) => Boolean(ch.flashcards));
    const hasMethods = niveau.chapitres.some((ch) => getValidMethods(ch).length > 0);

    const chLabel = chapCount > 1 ? 'chapitres' : 'chapitre';
    const docLabel = docCount > 1 ? 'fiches' : 'fiche';

    const link = document.createElement('a');
    link.href = `#${niveau.id}`;
    link.className = 'level-card';
    link.dataset.cardLevel = niveau.id;
    link.style.setProperty('--stagger', String(index));
    link.style.setProperty('--wallet-z', String(index + 1));
    link.setAttribute('aria-label', `Accéder à la classe de ${niveau.nomComplet}`);

    const tags = [];
    const headTags = [];
    if (hasMethods) {
      tags.push('<span class="level-card-tag">Méthodes</span>');
      headTags.push('<span class="level-card-head-tag">Méthodes</span>');
    }
    if (hasFlashcards) {
      tags.push('<span class="level-card-tag">Flashcards</span>');
      headTags.push('<span class="level-card-head-tag">Flashcards</span>');
    }
    if (hasQuiz) {
      tags.push('<span class="level-card-tag">Quiz</span>');
      headTags.push('<span class="level-card-head-tag">Quiz</span>');
    }
    if (!hasMethods && !hasFlashcards && !hasQuiz) {
      tags.push('<span class="level-card-tag level-card-tag--muted">Cours &amp; fiches PDF</span>');
      headTags.push('<span class="level-card-head-tag level-card-head-tag--muted">Cours &amp; fiches PDF</span>');
    }

    link.innerHTML = `
      <div class="level-card-header">
        <span class="level-card-watermark" aria-hidden="true">${niveau.label}</span>
        <div class="level-card-head-row">
          <span class="level-card-kicker">Classe de ${niveau.label}</span>
          <span class="level-card-head-count">${chapCount} ${chLabel} · ${docCount} ${docLabel}</span>
        </div>
        <div class="level-card-title-row">
          <h3 class="level-card-name">${niveau.nomComplet}</h3>
          <span class="level-card-head-arrow" aria-hidden="true">${ICONS.arrowRight}</span>
        </div>
        <div class="level-card-head-tags" aria-hidden="true">${headTags.join('')}</div>
      </div>
      <div class="level-card-body">
        <div class="level-card-meta-wrap">
          <p class="level-card-counts">${chapCount} ${chLabel} · ${docCount} ${docLabel}</p>
          <div class="level-card-tags">${tags.join('')}</div>
        </div>
        <div class="level-card-cta">
          <span>Accéder</span>
          ${ICONS.arrowRight}
        </div>
      </div>
    `;

    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      if (typeof onSelectLevel === 'function') {
        onSelectLevel(niveau.id);
      }
    });

    fragment.appendChild(link);
  });

  container.appendChild(fragment);
}

export function renderLevelTabs(container, pillEl, niveaux, activeLevelId, onSelect) {
  container.querySelectorAll('.level-tab').forEach((el) => el.remove());

  niveaux.forEach((niveau) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-tab';
    btn.role = 'tab';
    btn.dataset.levelId = niveau.id;
    btn.setAttribute('aria-selected', String(niveau.id === activeLevelId));
    btn.setAttribute('aria-label', `${niveau.nomComplet} (${niveau.label})`);
    btn.textContent = niveau.label;

    btn.addEventListener('click', () => onSelect(niveau.id));
    container.appendChild(btn);
  });

  if (!container.contains(pillEl)) {
    container.prepend(pillEl);
  }
}

function positionSlidingPill(pillEl, targetEl, instant = false, twoD = false) {
  if (!pillEl || !targetEl) return;

  if (instant) {
    pillEl.classList.add('no-transition');
  }

  const x = targetEl.offsetLeft;
  const w = targetEl.offsetWidth;
  pillEl.style.width = `${w}px`;

  if (twoD) {
    const y = targetEl.offsetTop;
    const h = targetEl.offsetHeight;
    pillEl.style.height = `${h}px`;
    pillEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  } else {
    pillEl.style.transform = `translateX(${x}px)`;
  }

  pillEl.classList.add('is-ready');

  if (instant) {
    void pillEl.offsetWidth;
    pillEl.classList.remove('no-transition');
  }
}

export function updateLevelTabsState(container, pillEl, activeLevelId, instant = false) {
  const tabs = container.querySelectorAll('.level-tab');
  let activeTab = null;

  tabs.forEach((tab) => {
    const isActive = tab.dataset.levelId === activeLevelId;
    tab.setAttribute('aria-selected', String(isActive));
    if (isActive) activeTab = tab;
  });

  positionSlidingPill(pillEl, activeTab, instant, false);
}

export function syncTypeFiltersFade(container) {
  if (!container) return;
  const maxScroll = container.scrollWidth - container.clientWidth;
  if (maxScroll <= 3) {
    container.classList.remove('has-fade-left', 'has-fade-right');
    return;
  }
  const sl = container.scrollLeft;
  container.classList.toggle('has-fade-left', sl > 4);
  container.classList.toggle('has-fade-right', sl < maxScroll - 4);
}

export function initTypeFilters(
  container,
  pillEl,
  onSelect,
  items = DOC_TYPES,
  { ariaLabel = 'Filtrer par type de document', isThemeMode = false } = {}
) {
  container.querySelectorAll('.filter-chip').forEach((el) => el.remove());
  container.setAttribute('aria-label', ariaLabel);
  container.classList.toggle('is-theme-filters', Boolean(isThemeMode));

  if (!container.dataset.fadeBound) {
    container.dataset.fadeBound = '1';
    container.addEventListener('scroll', () => syncTypeFiltersFade(container), { passive: true });
  }

  items.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-chip';
    btn.dataset.typeId = item.id;
    btn.setAttribute('aria-pressed', 'false');

    const label = document.createElement('span');
    label.textContent = item.label;

    const countEl = document.createElement('span');
    countEl.className = 'filter-count';
    countEl.textContent = '0';

    btn.append(label, countEl);
    btn.addEventListener('click', () => onSelect(item.id));
    container.appendChild(btn);
  });

  if (pillEl && !container.contains(pillEl)) {
    container.prepend(pillEl);
  }
}

export function updateTypeFiltersState(container, pillEl, counts, activeType, instant = false) {
  const chips = container.querySelectorAll('.filter-chip');
  let activeChip = null;

  chips.forEach((chip) => {
    const typeId = chip.dataset.typeId;
    const count = counts[typeId] ?? 0;
    const isActive = typeId === activeType;

    chip.hidden = count === 0 && typeId !== 'tous' && !isActive;
    chip.setAttribute('aria-pressed', String(isActive));

    const countEl = chip.querySelector('.filter-count');
    if (countEl) countEl.textContent = String(count);

    if (isActive) activeChip = chip;
  });

  positionSlidingPill(pillEl, activeChip, instant, true);

  if (activeChip && !instant) {
    activeChip.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }

  window.requestAnimationFrame(() => syncTypeFiltersFade(container));
}

export function syncMobileChapterA11y(container) {
  if (!container) return;
  const isMobile = isMobileWalletViewport();
  const cards = container.querySelectorAll('.chapter-card');

  cards.forEach((card) => {
    const header = card.querySelector('.chapter-header');
    if (!header) return;

    if (isMobile) {
      header.setAttribute('role', 'button');
      header.setAttribute('tabindex', '0');
      header.setAttribute('aria-expanded', String(card.classList.contains('is-expanded')));
      if (header.dataset.controlsId) {
        header.setAttribute('aria-controls', header.dataset.controlsId);
      }
    } else {
      header.removeAttribute('role');
      header.removeAttribute('tabindex');
      header.removeAttribute('aria-expanded');
      header.removeAttribute('aria-controls');
      const collapse = card.querySelector('.chapter-body-collapse');
      if (collapse) {
        collapse.style.height = '';
        collapse.style.transition = '';
        collapse.style.willChange = '';
      }
    }
  });
}

function isChapterEmpty(chapitre) {
  return (
    (!chapitre.documents || chapitre.documents.length === 0) &&
    getValidMethods(chapitre).length === 0 &&
    !chapitre.flashcards &&
    !chapitre.quiz
  );
}

function computeChapterProgress(chapitre, getFlashcardsMeta, getQuizMeta) {
  const parts = [];

  if (chapitre.flashcards && typeof getFlashcardsMeta === 'function') {
    const fc = getFlashcardsMeta(chapitre.flashcards);
    const mastered = fc?.mastered ?? 0;
    const total = fc?.total ?? 0;
    const ratio = total > 0 ? Math.min(1, mastered / total) : mastered > 0 ? 0.35 : 0;
    parts.push({ ratio, done: total > 0 && mastered >= total });
  }

  if (chapitre.quiz && typeof getQuizMeta === 'function') {
    const q = getQuizMeta(chapitre.quiz);
    const mastered = q?.mastered ?? 0;
    const total = q?.total ?? 0;
    const ratio = total > 0 ? Math.min(1, mastered / total) : mastered > 0 ? 0.35 : 0;
    parts.push({ ratio, done: total > 0 && mastered >= total });
  }

  if (parts.length === 0) return null;

  const avgRatio = parts.reduce((sum, p) => sum + p.ratio, 0) / parts.length;
  if (avgRatio <= 0) return null;

  const isDone = parts.every((p) => p.done);
  return { ratio: Math.min(1, avgRatio), isDone };
}

function applyChapterItemProgress(itemEl, metaContainerEl, progress) {
  if (!itemEl) return;

  const existingBar = itemEl.querySelector(':scope > .chapter-progress-hairline');
  const existingDot = metaContainerEl?.querySelector('.chapter-done-dot') || null;

  if (!progress || progress.ratio <= 0) {
    existingBar?.remove();
    existingDot?.remove();
    itemEl.classList.remove('has-progress', 'is-mastered');
    return;
  }

  itemEl.classList.add('has-progress');
  itemEl.classList.toggle('is-mastered', progress.isDone);

  let fill = existingBar?.querySelector('.chapter-progress-hairline-fill');
  if (!fill) {
    const track = document.createElement('span');
    track.className = 'chapter-progress-hairline';
    track.setAttribute('aria-hidden', 'true');
    fill = document.createElement('span');
    fill.className = 'chapter-progress-hairline-fill';
    track.appendChild(fill);
    itemEl.appendChild(track);
  }
  fill.style.setProperty('--chapter-ratio', String(progress.ratio));
  fill.classList.toggle('is-done', progress.isDone);

  if (metaContainerEl) {
    if (progress.isDone) {
      if (!existingDot) {
        const dot = document.createElement('span');
        dot.className = 'chapter-done-dot';
        dot.title = 'Chapitre révisé';
        dot.setAttribute('aria-label', 'Chapitre révisé');
        dot.innerHTML = ICONS.check;
        metaContainerEl.prepend(dot);
      }
    } else if (existingDot) {
      existingDot.remove();
    }
  }
}

export function refreshChapterListProgress(
  container,
  niveau,
  { getFlashcardsMeta, getQuizMeta } = {}
) {
  if (!container || !niveau || !Array.isArray(niveau.chapitres)) return;
  const chapterMap = new Map(niveau.chapitres.map((ch) => [`${niveau.id}-${ch.numero}`, ch]));

  container.querySelectorAll('.split-item[data-chapter-key]').forEach((item) => {
    const chapitre = chapterMap.get(item.dataset.chapterKey);
    if (!chapitre) return;
    const progress = computeChapterProgress(chapitre, getFlashcardsMeta, getQuizMeta);
    applyChapterItemProgress(item, item.querySelector('.split-item-meta'), progress);
  });

  container.querySelectorAll('.chapter-card[data-chapter-key]').forEach((card) => {
    if (card.closest('.split-detail')) return;
    const chapitre = chapterMap.get(card.dataset.chapterKey);
    if (!chapitre) return;
    const header = card.querySelector('.chapter-header');
    const progress = computeChapterProgress(chapitre, getFlashcardsMeta, getQuizMeta);
    applyChapterItemProgress(header, header?.querySelector('.chapter-meta-right'), progress);
  });
}

function buildChapterHeader({
  chapitre,
  bodyId = null,
  interactiveAccordion = false,
  onToggle = null,
  progress = null,
}) {
  const header = document.createElement('header');
  header.className = 'chapter-header';
  if (bodyId) {
    header.dataset.controlsId = bodyId;
  }

  const watermark = document.createElement('span');
  watermark.className = 'chapter-watermark';
  watermark.setAttribute('aria-hidden', 'true');
  watermark.textContent = chapitre.numero;

  const metaRow = document.createElement('div');
  metaRow.className = 'chapter-meta-row';

  const num = document.createElement('span');
  num.className = 'chapter-num';
  num.textContent = `CH. ${chapitre.numero}`;

  const metaRight = document.createElement('div');
  metaRight.className = 'chapter-meta-right';

  const hasMethods = getValidMethods(chapitre).length > 0;

  if (hasMethods || chapitre.flashcards || chapitre.quiz) {
    const miniBadges = document.createElement('span');
    miniBadges.className = 'chapter-mini-badges';
    miniBadges.setAttribute('aria-hidden', 'true');

    if (hasMethods) {
      const mBadge = document.createElement('span');
      mBadge.className = 'chapter-mini-badge';
      mBadge.title = 'Vidéos de méthode disponibles';
      mBadge.innerHTML = ICONS.methods;
      miniBadges.appendChild(mBadge);
    }

    if (chapitre.flashcards) {
      const fcBadge = document.createElement('span');
      fcBadge.className = 'chapter-mini-badge';
      fcBadge.title = 'Flashcards disponibles';
      fcBadge.innerHTML = ICONS.flashcards;
      miniBadges.appendChild(fcBadge);
    }

    if (chapitre.quiz) {
      const qBadge = document.createElement('span');
      qBadge.className = 'chapter-mini-badge';
      qBadge.title = 'Quiz disponible';
      qBadge.innerHTML = ICONS.quiz;
      miniBadges.appendChild(qBadge);
    }

    metaRight.appendChild(miniBadges);
  }

  const meta = document.createElement('span');
  meta.className = 'chapter-meta';
  meta.textContent = formatDocCount(chapitre.documents.length);

  const chevron = document.createElement('span');
  chevron.className = 'chapter-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  chevron.innerHTML = ICONS.chevronDown;

  metaRight.append(meta, chevron);
  metaRow.append(num, metaRight);

  const h3 = document.createElement('h3');
  h3.className = 'chapter-title';
  h3.textContent = chapitre.titre;

  header.append(watermark, metaRow, h3);

  if (interactiveAccordion) {
    applyChapterItemProgress(header, metaRight, progress);
  }

  if (interactiveAccordion && typeof onToggle === 'function') {
    const triggerToggle = () => {
      if (!isMobileWalletViewport()) return;
      onToggle();
    };

    header.addEventListener('click', triggerToggle);
    header.addEventListener('keydown', (event) => {
      if (!isMobileWalletViewport()) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        triggerToggle();
      }
    });
  }

  return header;
}

function buildMethodsBand({ niveau, chapitre, onStartMethods }) {
  const validMethods = getValidMethods(chapitre);
  if (validMethods.length === 0 || typeof onStartMethods !== 'function') return null;

  const count = validMethods.length;
  const badgeText = `${count} ${count > 1 ? 'vidéos' : 'vidéo'}`;

  const band = document.createElement('div');
  band.className = 'chapter-methods-band';

  const row = document.createElement('div');
  row.className = 'chapter-methods-row';

  const info = document.createElement('div');
  info.className = 'chapter-methods-info';
  info.innerHTML = `
    <span class="chapter-methods-icon" aria-hidden="true">${ICONS.methods}</span>
    <div class="chapter-methods-copy">
      <div class="chapter-methods-heading">
        <span class="chapter-methods-title">Méthodes</span>
        <span class="chapter-methods-badge">${badgeText}</span>
      </div>
      <span class="chapter-methods-sub">Vidéos de méthode pas à pas</span>
    </div>
  `;

  const methodsBtn = document.createElement('button');
  methodsBtn.type = 'button';
  methodsBtn.className = 'methods-launch-btn';
  methodsBtn.innerHTML = `<span>Voir</span>${ICONS.arrowRight}`;
  methodsBtn.addEventListener('click', () => {
    onStartMethods({ niveau, chapitre, triggerEl: methodsBtn });
  });

  row.append(info, methodsBtn);
  band.appendChild(row);
  return band;
}

function buildFlashcardsBand({ niveau, chapitre, getFlashcardsMeta, onStartFlashcards }) {
  if (!chapitre.flashcards || typeof onStartFlashcards !== 'function') return null;

  const fcMeta = typeof getFlashcardsMeta === 'function' ? getFlashcardsMeta(chapitre.flashcards) : null;
  const band = document.createElement('div');
  band.className = 'chapter-fc-band';
  band.dataset.flashcardsUrl = chapitre.flashcards;

  const mastered = fcMeta?.mastered ?? 0;
  const total = fcMeta?.total ?? 0;
  const isDone = total > 0 && mastered >= total;
  const badgeText =
    total > 0
      ? `${mastered} / ${total} maîtrisées`
      : mastered > 0
        ? `${mastered} maîtrisées`
        : 'Cartes mémoire';
  const ratio = total > 0 ? Math.min(1, mastered / total) : 0;

  const row = document.createElement('div');
  row.className = 'chapter-fc-row';

  const info = document.createElement('div');
  info.className = 'chapter-fc-info';
  info.innerHTML = `
    <span class="chapter-fc-icon" aria-hidden="true">${ICONS.flashcards}</span>
    <div class="chapter-fc-copy">
      <div class="chapter-fc-heading">
        <span class="chapter-fc-title">Flashcards</span>
        <span class="chapter-fc-badge ${isDone ? 'is-done' : ''}">${badgeText}</span>
      </div>
      <span class="chapter-fc-sub">Notions essentielles du cours</span>
    </div>
  `;

  const fcBtn = document.createElement('button');
  fcBtn.type = 'button';
  fcBtn.className = 'fc-launch-btn';
  fcBtn.innerHTML = `<span>Réviser</span>${ICONS.arrowRight}`;
  fcBtn.addEventListener('click', () => {
    onStartFlashcards({ niveau, chapitre, triggerEl: fcBtn });
  });

  row.append(info, fcBtn);
  band.appendChild(row);

  if (mastered > 0 && total > 0) {
    const progressTrack = document.createElement('div');
    progressTrack.className = 'chapter-fc-progress';
    progressTrack.setAttribute('aria-hidden', 'true');
    progressTrack.innerHTML = `<div class="chapter-fc-progress-fill ${isDone ? 'is-done' : ''}" style="--fc-ratio: ${ratio}"></div>`;
    band.appendChild(progressTrack);
  }

  return band;
}

function buildQuizBand({ niveau, chapitre, getQuizMeta, onStartQuiz }) {
  if (!chapitre.quiz || typeof onStartQuiz !== 'function') return null;

  const quizMeta = typeof getQuizMeta === 'function' ? getQuizMeta(chapitre.quiz) : null;
  const band = document.createElement('div');
  band.className = 'chapter-quiz-band';
  band.dataset.quizUrl = chapitre.quiz;

  const mastered = quizMeta?.mastered ?? 0;
  const tested = quizMeta?.tested ?? 0;
  const total = quizMeta?.total ?? 0;
  const isDone = total > 0 && mastered >= total;
  const hasProgress = mastered > 0;
  let badgeText = 'Quiz';
  if (mastered > 0) {
    badgeText = total > 0 ? `${mastered} / ${total} maîtrisées` : `${mastered} maîtrisées`;
  } else if (tested > 0 && total > 0) {
    badgeText = `0 / ${total} maîtrisées`;
  } else if (total > 0) {
    badgeText = `${total} questions`;
  }
  const ratio = hasProgress && total > 0 ? Math.min(1, mastered / total) : 0;

  const row = document.createElement('div');
  row.className = 'chapter-quiz-row';

  const info = document.createElement('div');
  info.className = 'chapter-quiz-info';
  info.innerHTML = `
    <span class="chapter-quiz-icon" aria-hidden="true">${ICONS.quiz}</span>
    <div class="chapter-quiz-copy">
      <div class="chapter-quiz-heading">
        <span class="chapter-quiz-title">Entraînement interactif</span>
        <span class="chapter-quiz-badge${isDone ? ' is-done' : ''}">${badgeText}</span>
      </div>
      <span class="chapter-quiz-sub">Par savoir-faire ou bilan mélangé · Corrigé immédiat</span>
    </div>
  `;

  const quizBtn = document.createElement('button');
  quizBtn.type = 'button';
  quizBtn.className = 'quiz-launch-btn';
  quizBtn.innerHTML = `<span>Se tester</span>${ICONS.arrowRight}`;
  quizBtn.addEventListener('click', () => {
    onStartQuiz({ niveau, chapitre, triggerEl: quizBtn });
  });

  row.append(info, quizBtn);
  band.appendChild(row);

  if (hasProgress && total > 0) {
    const progressTrack = document.createElement('div');
    progressTrack.className = 'chapter-quiz-progress';
    progressTrack.setAttribute('aria-hidden', 'true');
    progressTrack.innerHTML = `<div class="chapter-quiz-progress-fill${isDone ? ' is-done' : ''}" style="--quiz-ratio: ${ratio}"></div>`;
    band.appendChild(progressTrack);
  }

  return band;
}

function buildChapterCard({
  niveau,
  chapitre,
  index = 0,
  isExpanded = true,
  interactiveAccordion = true,
  getFlashcardsMeta,
  getQuizMeta,
  onPreview,
  onStartMethods,
  onStartFlashcards,
  onStartQuiz,
  onToggleChapter,
}) {
  const chapterKey = `${niveau.id}-${chapitre.numero}`;
  const bodyId = `chapter-body-${chapterKey}`;

  const card = document.createElement('article');
  card.className = 'chapter-card';
  if (isExpanded) {
    card.classList.add('is-expanded');
  }
  card.dataset.chapterKey = chapterKey;
  card.style.setProperty('--stagger', String(Math.min(index, 8)));
  card.style.setProperty('--card-z', String(index + 1));

  const emptyChapter = isChapterEmpty(chapitre);
  if (emptyChapter) {
    card.classList.add('is-empty');
  }

  const headerProgress = interactiveAccordion
    ? computeChapterProgress(chapitre, getFlashcardsMeta, getQuizMeta)
    : null;

  const header = buildChapterHeader({
    chapitre,
    bodyId,
    interactiveAccordion,
    progress: headerProgress,
    onToggle: () => {
      if (typeof onToggleChapter === 'function') {
        onToggleChapter(chapterKey, card);
      }
    },
  });

  const bodyCollapse = document.createElement('div');
  bodyCollapse.className = 'chapter-body-collapse';
  bodyCollapse.id = bodyId;

  const bodyInner = document.createElement('div');
  bodyInner.className = 'chapter-body-inner';

  const body = document.createElement('div');
  body.className = 'chapter-body';

  const hasDocs = chapitre.documents.length > 0;
  const methodsBand = buildMethodsBand({ niveau, chapitre, onStartMethods });
  const fcBand = buildFlashcardsBand({ niveau, chapitre, getFlashcardsMeta, onStartFlashcards });
  const quizBand = buildQuizBand({ niveau, chapitre, getQuizMeta, onStartQuiz });
  const hasTools = Boolean(methodsBand || fcBand || quizBand);
  const detachDocsSurface = !interactiveAccordion && hasDocs && hasTools;

  let docsZone = null;
  let toolsZone = null;

  if (!hasDocs && !hasTools) {
    const emptyNote = document.createElement('p');
    emptyNote.className = 'chapter-empty-note';
    emptyNote.textContent = 'Les fiches de ce chapitre seront bientôt disponibles.';
    body.appendChild(emptyNote);
  } else {
    // Zone 1 : S'entraîner & réviser (mise en avant en premier)
    if (hasTools) {
      toolsZone = document.createElement('section');
      toolsZone.className = 'chapter-zone chapter-zone--tools';
      toolsZone.setAttribute('aria-label', "S'entraîner et réviser");

      const toolsTitle = document.createElement('h4');
      toolsTitle.className = 'chapter-zone-title';
      toolsTitle.textContent = "S'entraîner & réviser";

      const grid = document.createElement('div');
      grid.className = 'chapter-tools-grid';

      const hasPair = Boolean(methodsBand && fcBand);

      if (methodsBand) {
        methodsBand.classList.add(hasPair ? 'tool-card--half' : 'tool-card--full');
        grid.appendChild(methodsBand);
      }

      if (fcBand) {
        fcBand.classList.add(hasPair ? 'tool-card--half' : 'tool-card--full');
        grid.appendChild(fcBand);
      }

      if (quizBand) {
        quizBand.classList.add('tool-card--full');
        grid.appendChild(quizBand);
      }

      toolsZone.append(toolsTitle, grid);
      body.appendChild(toolsZone);
    }

    // Zone 2 : Cours & exercices (liste compacte PDF en second bloc)
    if (hasDocs) {
      docsZone = document.createElement('section');
      docsZone.className = 'chapter-zone chapter-zone--docs';
      docsZone.setAttribute('aria-label', 'Cours et exercices');

      const docsTitle = document.createElement('h4');
      docsTitle.className = 'chapter-zone-title';
      docsTitle.textContent = 'Cours & exercices';

      const list = document.createElement('ul');
      list.className = 'doc-list';
      chapitre.documents.forEach((doc) => {
        list.appendChild(buildDocumentRow({ niveau, chapitre, doc, onPreview }));
      });

      docsZone.append(docsTitle, list);
      if (!detachDocsSurface) {
        body.appendChild(docsZone);
      }
    }
  }

  bodyInner.appendChild(body);
  bodyCollapse.appendChild(bodyInner);

  if (detachDocsSurface && docsZone) {
    card.classList.add('is-split-detached');

    const mainSurface = document.createElement('div');
    mainSurface.className = 'chapter-surface chapter-surface--main';
    mainSurface.append(header, bodyCollapse);

    const docsSurface = document.createElement('div');
    docsSurface.className = 'chapter-surface chapter-surface--docs';
    docsSurface.appendChild(docsZone);

    card.append(mainSurface, docsSurface);
  } else {
    card.append(header, bodyCollapse);
  }
  return card;
}

/* Vue scindée ordinateur (>= 768px) : Maître / Détail */
function renderSplitDesktopChapters(
  container,
  {
    niveau,
    chapitres,
    activeChapterKey,
    getFlashcardsMeta,
    getQuizMeta,
    onPreview,
    onStartMethods,
    onStartFlashcards,
    onStartQuiz,
    onSelectSplitChapter,
  }
) {
  const activeChapter =
    chapitres.find((ch) => `${niveau.id}-${ch.numero}` === activeChapterKey) ||
    chapitres[chapitres.length - 1];
  const resolvedKey = `${niveau.id}-${activeChapter.numero}`;

  const layout = document.createElement('div');
  layout.className = 'split-layout';

  const master = document.createElement('nav');
  master.className = 'split-master';
  master.setAttribute('aria-label', `Chapitres de ${niveau.nomComplet}`);

  const itemButtons = [];

  chapitres.forEach((chapitre, index) => {
    const key = `${niveau.id}-${chapitre.numero}`;
    const isActive = key === resolvedKey;
    const n = chapitre.documents.length;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'split-item';
    if (isActive) btn.classList.add('is-active');
    if (isChapterEmpty(chapitre)) btn.classList.add('is-empty');
    btn.dataset.chapterKey = key;
    btn.style.setProperty('--stagger', String(Math.min(index, 10)));
    btn.setAttribute('aria-current', isActive ? 'true' : 'false');

    const badges = [];
    if (getValidMethods(chapitre).length > 0) {
      badges.push(`<span class="split-item-badge" title="Vidéos de méthode disponibles">${ICONS.methods}</span>`);
    }
    if (chapitre.flashcards) {
      badges.push(`<span class="split-item-badge" title="Flashcards disponibles">${ICONS.flashcards}</span>`);
    }
    if (chapitre.quiz) {
      badges.push(`<span class="split-item-badge" title="Quiz disponible">${ICONS.quiz}</span>`);
    }

    btn.innerHTML = `
      <span class="split-item-top">
        <span class="split-item-num">CH. ${chapitre.numero}</span>
        <span class="split-item-meta">
          ${badges.length ? `<span class="split-item-badges" aria-hidden="true">${badges.join('')}</span>` : ''}
          <span class="split-item-count">${formatDocCount(n)}</span>
        </span>
      </span>
      <span class="split-item-title-row">
        <span class="split-item-title"></span>
        <span class="split-item-arrow" aria-hidden="true">${ICONS.arrowRight}</span>
      </span>
    `;
    btn.querySelector('.split-item-title').textContent = chapitre.titre;

    const itemProgress = computeChapterProgress(chapitre, getFlashcardsMeta, getQuizMeta);
    applyChapterItemProgress(btn, btn.querySelector('.split-item-meta'), itemProgress);

    btn.addEventListener('click', () => {
      btn.focus({ preventScroll: true });
      if (typeof onSelectSplitChapter === 'function') {
        onSelectSplitChapter(key, chapitre);
      }
    });

    itemButtons.push({ btn, key, chapitre });
    master.appendChild(btn);
  });

  master.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || itemButtons.length === 0) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;

    let currentIdx = itemButtons.findIndex((entry) => entry.btn === document.activeElement);
    if (currentIdx === -1) {
      currentIdx = itemButtons.findIndex((entry) => entry.btn.classList.contains('is-active'));
    }
    if (currentIdx === -1) currentIdx = 0;

    let nextIdx = currentIdx;
    if (event.key === 'ArrowDown') {
      nextIdx = Math.min(itemButtons.length - 1, currentIdx + 1);
    } else if (event.key === 'ArrowUp') {
      nextIdx = Math.max(0, currentIdx - 1);
    } else if (event.key === 'Home') {
      nextIdx = 0;
    } else if (event.key === 'End') {
      nextIdx = itemButtons.length - 1;
    }

    event.preventDefault();
    const target = itemButtons[nextIdx];
    if (!target) return;
    target.btn.focus({ preventScroll: true });
    target.btn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (nextIdx !== currentIdx && typeof onSelectSplitChapter === 'function') {
      onSelectSplitChapter(target.key, target.chapitre);
    }
  });

  const detail = document.createElement('div');
  detail.className = 'split-detail';
  detail.appendChild(
    buildChapterCard({
      niveau,
      chapitre: activeChapter,
      index: 0,
      isExpanded: true,
      interactiveAccordion: false,
      getFlashcardsMeta,
      getQuizMeta,
      onPreview,
      onStartMethods,
      onStartFlashcards,
      onStartQuiz,
    })
  );

  layout.append(master, detail);
  container.appendChild(layout);
}

export function updateSplitDesktopDetail(
  container,
  {
    niveau,
    chapitre,
    getFlashcardsMeta,
    getQuizMeta,
    onPreview,
    onStartMethods,
    onStartFlashcards,
    onStartQuiz,
    scrollMasterItem = false,
  }
) {
  if (!container || !niveau || !chapitre) return false;
  const detail = container.querySelector('.split-detail');
  if (!detail) return false;

  const targetKey = `${niveau.id}-${chapitre.numero}`;

  container.querySelectorAll('.split-item').forEach((item) => {
    const isActive = item.dataset.chapterKey === targetKey;
    item.classList.toggle('is-active', isActive);
    item.setAttribute('aria-current', isActive ? 'true' : 'false');
    if (isActive && scrollMasterItem) {
      item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });

  detail.classList.remove('is-switching');
  detail.replaceChildren(
    buildChapterCard({
      niveau,
      chapitre,
      index: 0,
      isExpanded: true,
      interactiveAccordion: false,
      getFlashcardsMeta,
      getQuizMeta,
      onPreview,
      onStartMethods,
      onStartFlashcards,
      onStartQuiz,
    })
  );
  void detail.offsetWidth;
  detail.classList.add('is-switching');
  return true;
}

export function renderChapters(
  container,
  {
    niveau,
    chapitres,
    query,
    activeType,
    activeChapterKey = null,
    expandedChapterKeys = null,
    otherLevelMatches,
    getFlashcardsMeta,
    getQuizMeta,
    onPreview,
    onStartMethods,
    onStartFlashcards,
    onStartQuiz,
    onToggleChapter,
    onSelectSplitChapter,
    onResetFilters,
    onSwitchLevel,
  }
) {
  container.innerHTML = '';

  if (chapitres.length === 0) {
    container.appendChild(
      buildEmptyState({ niveau, query, activeType, otherLevelMatches, onResetFilters, onSwitchLevel })
    );
    return;
  }

  // Ordinateur (>= 768px) : vue scindée Maître / Détail
  if (!isMobileWalletViewport()) {
    renderSplitDesktopChapters(container, {
      niveau,
      chapitres,
      activeChapterKey,
      getFlashcardsMeta,
      getQuizMeta,
      onPreview,
      onStartMethods,
      onStartFlashcards,
      onStartQuiz,
      onSelectSplitChapter,
    });
    return;
  }

  // Mobile (< 768px) : pile de chapitres dépliables façon Apple Wallet
  const fragment = document.createDocumentFragment();

  chapitres.forEach((chapitre, index) => {
    const chapterKey = `${niveau.id}-${chapitre.numero}`;
    const isExpanded =
      expandedChapterKeys === 'all' ||
      (expandedChapterKeys instanceof Set && expandedChapterKeys.has(chapterKey));

    fragment.appendChild(
      buildChapterCard({
        niveau,
        chapitre,
        index,
        isExpanded,
        interactiveAccordion: true,
        getFlashcardsMeta,
        getQuizMeta,
        onPreview,
        onStartMethods,
        onStartFlashcards,
        onStartQuiz,
        onToggleChapter,
      })
    );
  });

  container.appendChild(fragment);
  syncMobileChapterA11y(container);
}

function buildDocumentRow({ niveau, chapitre, doc, onPreview }) {
  const li = document.createElement('li');
  li.className = 'doc-row';

  // Icône carrée arrondie à gauche, teintée selon le type
  const iconWrap = document.createElement('span');
  iconWrap.className = 'doc-icon';
  iconWrap.dataset.type = doc.type;
  iconWrap.setAttribute('aria-hidden', 'true');
  iconWrap.innerHTML = getDocTypeIcon(doc.type);

  // Lien principal étendu sur toute la ligne
  const mainLink = document.createElement('a');
  mainLink.className = 'doc-row-link';
  mainLink.href = doc.fichier;
  mainLink.target = '_blank';
  mainLink.rel = 'noopener';

  const title = document.createElement('span');
  title.className = 'doc-title';
  title.textContent = doc.titre;

  const typeLabel = document.createElement('span');
  typeLabel.className = 'doc-type-label';
  typeLabel.dataset.type = doc.type;
  typeLabel.textContent = getTypeBadgeLabel(doc.type);

  mainLink.append(title, typeLabel);
  mainLink.addEventListener('click', (event) => {
    onPreview(event, { niveau, chapitre, doc, triggerEl: mainLink });
  });

  // Micro-actions alignées à droite sur la même ligne
  const endActions = document.createElement('div');
  endActions.className = 'doc-row-end';

  const downloadBtn = document.createElement('a');
  downloadBtn.className = 'doc-download-btn';
  downloadBtn.href = doc.fichier;
  downloadBtn.setAttribute('download', '');
  downloadBtn.title = 'Télécharger le PDF';
  downloadBtn.setAttribute('aria-label', `Télécharger ${doc.titre}`);
  downloadBtn.innerHTML = ICONS.download;

  const arrow = document.createElement('span');
  arrow.className = 'doc-row-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = ICONS.arrowRight;

  endActions.append(downloadBtn, arrow);
  li.append(iconWrap, mainLink, endActions);
  return li;
}

function buildEmptyState({ niveau, query, activeType, otherLevelMatches, onResetFilters, onSwitchLevel }) {
  const box = document.createElement('div');
  box.className = 'empty-state';

  const title = document.createElement('p');
  title.className = 'empty-title';

  const desc = document.createElement('p');
  desc.className = 'empty-desc';

  if (query && activeType !== 'tous') {
    title.textContent = `Aucun document en ${niveau.label}`;
    desc.textContent = `Aucun résultat pour « ${query} » dans la catégorie ${getTypePluralLabel(activeType).toLowerCase()}.`;
  } else if (query) {
    title.textContent = `Aucun résultat en ${niveau.label}`;
    desc.textContent = `Aucun chapitre ou document ne correspond à « ${query} » dans ce niveau.`;
  } else {
    title.textContent = `Aucune fiche « ${getTypePluralLabel(activeType)} » en ${niveau.label}`;
    desc.textContent = `Ce type de ressource n'est pas encore renseigné pour la ${niveau.nomComplet.toLowerCase()}.`;
  }

  const actions = document.createElement('div');
  actions.className = 'empty-actions';

  if (otherLevelMatches && otherLevelMatches.length > 0) {
    otherLevelMatches.forEach((match) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'empty-btn';
      btn.textContent = `Voir en ${match.niveau.label} (${match.count})`;
      btn.addEventListener('click', () => onSwitchLevel(match.niveau.id));
      actions.appendChild(btn);
    });
  }

  if (query || activeType !== 'tous') {
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'empty-btn';
    resetBtn.textContent = 'Réinitialiser les filtres';
    resetBtn.addEventListener('click', onResetFilters);
    actions.appendChild(resetBtn);
  }

  box.append(title, desc, actions);
  return box;
}
