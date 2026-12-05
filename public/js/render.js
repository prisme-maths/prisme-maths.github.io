/* Rendu DOM modulaire — Lignes PDF cliquables + bandeaux filigrane */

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

export function isWalletAccordionActive() {
  return isMobileWalletViewport() || document.body.dataset.desktopLayout === 'wallet';
}

const ICONS = {
  chevronDown: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  `,
  arrowLeft: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M19 12H5"></path>
      <path d="m11 18-6-6 6-6"></path>
    </svg>
  `,
  arrowRight: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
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
    if (hasFlashcards) {
      tags.push('<span class="level-card-tag">Flashcards</span>');
      headTags.push('<span class="level-card-head-tag">Flashcards</span>');
    }
    if (hasQuiz) {
      tags.push('<span class="level-card-tag">Quiz</span>');
      headTags.push('<span class="level-card-head-tag">Quiz</span>');
    }
    if (!hasFlashcards && !hasQuiz) {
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

export function initTypeFilters(container, pillEl, onSelect) {
  container.querySelectorAll('.filter-chip').forEach((el) => el.remove());

  DOC_TYPES.forEach((type) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-chip';
    btn.dataset.typeId = type.id;
    btn.setAttribute('aria-pressed', 'false');

    const label = document.createElement('span');
    label.textContent = type.label;

    const countEl = document.createElement('span');
    countEl.className = 'filter-count';
    countEl.textContent = '0';

    btn.append(label, countEl);
    btn.addEventListener('click', () => onSelect(type.id));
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
}

export function syncMobileChapterA11y(container) {
  if (!container) return;
  const isAccordion = isWalletAccordionActive();
  const cards = container.querySelectorAll('.chapter-card');

  cards.forEach((card) => {
    const header = card.querySelector('.chapter-header');
    if (!header) return;

    if (isAccordion) {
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

function buildChapterHeader({ chapitre, bodyId = null, interactiveAccordion = false, onToggle = null }) {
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

  if (chapitre.flashcards || chapitre.quiz) {
    const miniBadges = document.createElement('span');
    miniBadges.className = 'chapter-mini-badges';
    miniBadges.setAttribute('aria-hidden', 'true');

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

  if (interactiveAccordion && typeof onToggle === 'function') {
    const triggerToggle = () => {
      if (!isWalletAccordionActive()) return;
      onToggle();
    };

    header.addEventListener('click', triggerToggle);
    header.addEventListener('keydown', (event) => {
      if (!isWalletAccordionActive()) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        triggerToggle();
      }
    });
  }

  return header;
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

  const tested = quizMeta?.tested ?? 0;
  const total = quizMeta?.total ?? 0;
  const hasProgress = tested > 0;
  const badgeText = hasProgress
    ? total > 0
      ? `${tested} / ${total}`
      : `${tested} testées`
    : '10 questions';
  const ratio = hasProgress && total > 0 ? Math.min(1, tested / total) : 0;

  const row = document.createElement('div');
  row.className = 'chapter-quiz-row';

  const info = document.createElement('div');
  info.className = 'chapter-quiz-info';
  info.innerHTML = `
    <span class="chapter-quiz-icon" aria-hidden="true">${ICONS.quiz}</span>
    <div class="chapter-quiz-copy">
      <div class="chapter-quiz-heading">
        <span class="chapter-quiz-title">Entraînement interactif</span>
        <span class="chapter-quiz-badge">${badgeText}</span>
      </div>
      <span class="chapter-quiz-sub">Série de 10 questions · Corrigé immédiat</span>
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
    progressTrack.innerHTML = `<div class="chapter-quiz-progress-fill" style="--quiz-ratio: ${ratio}"></div>`;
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

  const header = buildChapterHeader({
    chapitre,
    bodyId,
    interactiveAccordion,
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

  if (chapitre.documents.length > 0) {
    const list = document.createElement('ul');
    list.className = 'doc-list';
    chapitre.documents.forEach((doc) => {
      list.appendChild(buildDocumentRow({ niveau, chapitre, doc, onPreview }));
    });
    body.appendChild(list);
  } else {
    const emptyNote = document.createElement('p');
    emptyNote.className = 'chapter-empty-note';
    emptyNote.textContent = 'Les fiches de ce chapitre seront bientôt disponibles.';
    body.appendChild(emptyNote);
  }

  const fcBand = buildFlashcardsBand({ niveau, chapitre, getFlashcardsMeta, onStartFlashcards });
  if (fcBand) body.appendChild(fcBand);

  const quizBand = buildQuizBand({ niveau, chapitre, getQuizMeta, onStartQuiz });
  if (quizBand) body.appendChild(quizBand);

  bodyInner.appendChild(body);
  bodyCollapse.appendChild(bodyInner);
  card.append(header, bodyCollapse);
  return card;
}

/* ==========================================================================
   PROTOTYPE DESKTOP — MODE 1 (split) : VUE SCINDÉE MAÎTRE / DÉTAIL
   ========================================================================== */
function renderSplitDesktopChapters(
  container,
  {
    niveau,
    chapitres,
    activeChapterKey,
    getFlashcardsMeta,
    getQuizMeta,
    onPreview,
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

  chapitres.forEach((chapitre, index) => {
    const key = `${niveau.id}-${chapitre.numero}`;
    const isActive = key === resolvedKey;
    const n = chapitre.documents.length;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'split-item';
    if (isActive) btn.classList.add('is-active');
    btn.dataset.chapterKey = key;
    btn.style.setProperty('--stagger', String(Math.min(index, 10)));
    btn.setAttribute('aria-current', isActive ? 'true' : 'false');

    const badges = [];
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

    btn.addEventListener('click', () => {
      if (typeof onSelectSplitChapter === 'function') {
        onSelectSplitChapter(key, chapitre);
      }
    });

    master.appendChild(btn);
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
      onStartFlashcards,
      onStartQuiz,
    })
  );
  void detail.offsetWidth;
  detail.classList.add('is-switching');
  return true;
}

/* ==========================================================================
   PROTOTYPE DESKTOP — MODE 2 (grid) : GRILLE UNIFORME + VUE CHAPITRE DÉDIÉE
   ========================================================================== */
function renderGridDesktopChapters(
  container,
  {
    niveau,
    chapitres,
    gridDetailChapterKey,
    getFlashcardsMeta,
    getQuizMeta,
    onPreview,
    onStartFlashcards,
    onStartQuiz,
    onOpenGridChapter,
    onCloseGridChapter,
  }
) {
  const detailChapter = gridDetailChapterKey
    ? chapitres.find((ch) => `${niveau.id}-${ch.numero}` === gridDetailChapterKey)
    : null;

  // Vue chapitre dédiée
  if (detailChapter) {
    const hasInteractive = Boolean(detailChapter.flashcards || detailChapter.quiz);
    const stage = document.createElement('div');
    stage.className = hasInteractive ? 'grid-detail-stage' : 'grid-detail-stage is-centered';

    const topbar = document.createElement('div');
    topbar.className = 'grid-detail-topbar';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'grid-back-btn';
    backBtn.innerHTML = `${ICONS.arrowLeft}<span>Tous les chapitres de ${niveau.label}</span><kbd class="grid-back-kbd" aria-hidden="true">Échap</kbd>`;
    backBtn.addEventListener('click', () => {
      if (typeof onCloseGridChapter === 'function') {
        onCloseGridChapter();
      }
    });

    topbar.appendChild(backBtn);
    stage.appendChild(topbar);

    if (hasInteractive) {
      const hero = document.createElement('div');
      hero.className = 'grid-detail-hero';
      hero.dataset.chapterKey = `${niveau.id}-${detailChapter.numero}`;
      hero.appendChild(buildChapterHeader({ chapitre: detailChapter, interactiveAccordion: false }));

      const cols = document.createElement('div');
      cols.className = 'grid-detail-columns';

      const docsPanel = document.createElement('div');
      docsPanel.className = 'grid-detail-docs-panel';
      const docsLabel = document.createElement('span');
      docsLabel.className = 'grid-detail-panel-label';
      docsLabel.textContent = 'Fiches & documents';
      const list = document.createElement('ul');
      list.className = 'doc-list';
      detailChapter.documents.forEach((doc) => {
        list.appendChild(buildDocumentRow({ niveau, chapitre: detailChapter, doc, onPreview }));
      });
      docsPanel.append(docsLabel, list);

      const sidePanel = document.createElement('aside');
      sidePanel.className = 'grid-detail-side-panel';
      sidePanel.setAttribute('aria-label', 'Révision et entraînement interactif');
      const sideLabel = document.createElement('span');
      sideLabel.className = 'grid-detail-panel-label';
      sideLabel.textContent = 'Révision & entraînement';
      sidePanel.appendChild(sideLabel);

      const fcBand = buildFlashcardsBand({
        niveau,
        chapitre: detailChapter,
        getFlashcardsMeta,
        onStartFlashcards,
      });
      if (fcBand) sidePanel.appendChild(fcBand);

      const quizBand = buildQuizBand({
        niveau,
        chapitre: detailChapter,
        getQuizMeta,
        onStartQuiz,
      });
      if (quizBand) sidePanel.appendChild(quizBand);

      cols.append(docsPanel, sidePanel);
      stage.append(hero, cols);
    } else {
      const single = document.createElement('div');
      single.className = 'grid-detail-single';
      single.appendChild(
        buildChapterCard({
          niveau,
          chapitre: detailChapter,
          index: 0,
          isExpanded: true,
          interactiveAccordion: false,
          getFlashcardsMeta,
          getQuizMeta,
          onPreview,
          onStartFlashcards,
          onStartQuiz,
        })
      );
      stage.appendChild(single);
    }

    container.appendChild(stage);
    return;
  }

  // Vue grille de tuiles uniformes
  const tilesGrid = document.createElement('div');
  tilesGrid.className = 'grid-tiles';

  chapitres.forEach((chapitre, index) => {
    const key = `${niveau.id}-${chapitre.numero}`;
    const n = chapitre.documents.length;

    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'grid-tile';
    tile.dataset.chapterKey = key;
    tile.style.setProperty('--stagger', String(Math.min(index, 10)));
    tile.setAttribute('aria-label', `Ouvrir le chapitre ${chapitre.numero} : ${chapitre.titre}`);

    const badgesHtml = [];
    if (chapitre.flashcards) {
      const fcMeta = typeof getFlashcardsMeta === 'function' ? getFlashcardsMeta(chapitre.flashcards) : null;
      const mastered = fcMeta?.mastered ?? 0;
      const total = fcMeta?.total ?? 0;
      const label = mastered > 0 && total > 0 ? `Flashcards · ${mastered}/${total}` : 'Flashcards';
      badgesHtml.push(
        `<span class="grid-tile-badge" data-tile-fc-url="${chapitre.flashcards}">${ICONS.flashcards}<span>${label}</span></span>`
      );
    }
    if (chapitre.quiz) {
      const quizMeta = typeof getQuizMeta === 'function' ? getQuizMeta(chapitre.quiz) : null;
      const tested = quizMeta?.tested ?? 0;
      const total = quizMeta?.total ?? 0;
      const label = tested > 0 && total > 0 ? `Quiz · ${tested}/${total}` : 'Quiz';
      badgesHtml.push(
        `<span class="grid-tile-badge" data-tile-quiz-url="${chapitre.quiz}">${ICONS.quiz}<span>${label}</span></span>`
      );
    }
    if (badgesHtml.length === 0) {
      badgesHtml.push(
        n > 0
          ? '<span class="grid-tile-badge grid-tile-badge--muted">Cours &amp; fiches PDF</span>'
          : '<span class="grid-tile-badge grid-tile-badge--muted">Bientôt disponible</span>'
      );
    }

    tile.innerHTML = `
      <div class="grid-tile-header">
        <span class="grid-tile-watermark" aria-hidden="true">${chapitre.numero}</span>
        <div class="chapter-meta-row">
          <span class="chapter-num">CH. ${chapitre.numero}</span>
        </div>
        <h3 class="grid-tile-title"></h3>
      </div>
      <div class="grid-tile-footer">
        <div class="grid-tile-meta">
          <span class="grid-tile-count">${formatDocCount(n)}</span>
          <div class="grid-tile-badges">${badgesHtml.join('')}</div>
        </div>
        <div class="grid-tile-cta">
          <span>Ouvrir</span>
          ${ICONS.arrowRight}
        </div>
      </div>
    `;
    tile.querySelector('.grid-tile-title').textContent = chapitre.titre;

    tile.addEventListener('click', () => {
      if (typeof onOpenGridChapter === 'function') {
        onOpenGridChapter(key, chapitre);
      }
    });

    tilesGrid.appendChild(tile);
  });

  container.appendChild(tilesGrid);
}

export function renderChapters(
  container,
  {
    niveau,
    chapitres,
    query,
    activeType,
    desktopLayout = 'split',
    activeChapterKey = null,
    gridDetailChapterKey = null,
    expandedChapterKeys = null,
    otherLevelMatches,
    getFlashcardsMeta,
    getQuizMeta,
    onPreview,
    onStartFlashcards,
    onStartQuiz,
    onToggleChapter,
    onSelectSplitChapter,
    onOpenGridChapter,
    onCloseGridChapter,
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

  // Sur ordinateur (>= 768px), aiguille vers le mode comparatif actif (mobile strictement intact)
  if (!isMobileWalletViewport()) {
    if (desktopLayout === 'split') {
      renderSplitDesktopChapters(container, {
        niveau,
        chapitres,
        activeChapterKey,
        getFlashcardsMeta,
        getQuizMeta,
        onPreview,
        onStartFlashcards,
        onStartQuiz,
        onSelectSplitChapter,
      });
      return;
    }

    if (desktopLayout === 'grid') {
      renderGridDesktopChapters(container, {
        niveau,
        chapitres,
        gridDetailChapterKey,
        getFlashcardsMeta,
        getQuizMeta,
        onPreview,
        onStartFlashcards,
        onStartQuiz,
        onOpenGridChapter,
        onCloseGridChapter,
      });
      return;
    }
  }

  // Mobile (< 768px) & Mode 3 desktop (« wallet ») : cartes chapitres en pile Apple Wallet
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
  typeLabel.innerHTML = `<span class="doc-type-dot" aria-hidden="true"></span><span>${getTypeBadgeLabel(doc.type)}</span>`;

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
