/* Rendu DOM modulaire — Architecture Notion × Pitch (2 colonnes égales) */

export const DOC_TYPES = [
  { id: 'tous', label: 'Tous', badge: 'Tous' },
  { id: 'cours', label: 'Cours', badge: 'Cours' },
  { id: 'activite', label: 'Activités', badge: 'Activité' },
  { id: 'exercice', label: 'Exercices', badge: 'Exercices' },
  { id: 'corrige', label: 'Corrigés', badge: 'Corrigé' },
  { id: 'evaluation', label: 'Évaluations', badge: 'Évaluation' },
];

const TYPE_MAP = new Map(DOC_TYPES.map((t) => [t.id, t]));

const ICONS = {
  arrowRight: `
    <svg class="icon-shift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
  download: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
};

export function getTypeBadgeLabel(type) {
  return TYPE_MAP.get(type)?.badge ?? type;
}

export function getTypePluralLabel(type) {
  return TYPE_MAP.get(type)?.label ?? type;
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

    // Masque les catégories à 0 pour garder une barre épurée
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

export function renderChapters(
  container,
  {
    niveau,
    chapitres,
    query,
    activeType,
    otherLevelMatches,
    getQuizMeta,
    onPreview,
    onStartQuiz,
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

  const fragment = document.createDocumentFragment();

  chapitres.forEach((chapitre, index) => {
    const card = document.createElement('article');
    card.className = 'chapter-card';
    card.style.setProperty('--stagger', String(Math.min(index, 8)));

    // En-tête compact à la couleur profonde du niveau
    const header = document.createElement('header');
    header.className = 'chapter-header';

    const metaRow = document.createElement('div');
    metaRow.className = 'chapter-meta-row';

    const num = document.createElement('span');
    num.className = 'chapter-num';
    num.textContent = `CH. ${chapitre.numero}`;

    const meta = document.createElement('span');
    meta.className = 'chapter-meta';
    const n = chapitre.documents.length;
    meta.textContent = `${n} ${n > 1 ? 'fiches' : 'fiche'}`;

    metaRow.append(num, meta);

    const h3 = document.createElement('h3');
    h3.className = 'chapter-title';
    h3.textContent = chapitre.titre;

    header.append(metaRow, h3);

    // Corps de carte (hauteur naturelle, zéro vide blanc)
    const body = document.createElement('div');
    body.className = 'chapter-body';

    const list = document.createElement('ul');
    list.className = 'doc-list';

    chapitre.documents.forEach((doc) => {
      list.appendChild(buildDocumentRow({ niveau, chapitre, doc, onPreview }));
    });

    body.appendChild(list);

    // Encart « Se tester » intégré directement sous la dernière fiche (margin-top fixe)
    if (chapitre.quiz && typeof onStartQuiz === 'function') {
      const quizMeta = typeof getQuizMeta === 'function' ? getQuizMeta(chapitre.quiz) : null;
      const band = document.createElement('div');
      band.className = 'chapter-quiz-band';

      const tested = quizMeta?.tested ?? 0;
      const total = quizMeta?.total ?? 0;
      const hasProgress = tested > 0;
      const badgeText = hasProgress
        ? total > 0
          ? `${tested} / ${total}`
          : `${tested} testées`
        : '10 questions';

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

      band.append(info, quizBtn);
      body.appendChild(band);
    }

    card.append(header, body);
    fragment.appendChild(card);
  });

  container.appendChild(fragment);
}

function buildDocumentRow({ niveau, chapitre, doc, onPreview }) {
  const li = document.createElement('li');
  li.className = 'doc-row';

  const info = document.createElement('div');
  info.className = 'doc-info';

  const topLine = document.createElement('div');
  topLine.className = 'doc-top-line';

  const badge = document.createElement('span');
  badge.className = 'doc-badge';
  badge.dataset.type = doc.type;
  badge.textContent = getTypeBadgeLabel(doc.type);
  topLine.appendChild(badge);

  const title = document.createElement('span');
  title.className = 'doc-title';
  title.textContent = doc.titre;

  info.append(topLine, title);

  const actions = document.createElement('div');
  actions.className = 'doc-actions';

  const openLink = document.createElement('a');
  openLink.className = 'doc-action doc-action--primary';
  openLink.href = doc.fichier;
  openLink.target = '_blank';
  openLink.rel = 'noopener';
  openLink.innerHTML = `
    <span class="label-desktop">Aperçu</span>
    <span class="label-mobile">Ouvrir</span>
    ${ICONS.arrowRight}
  `;
  openLink.addEventListener('click', (event) => {
    onPreview(event, { niveau, chapitre, doc, triggerEl: openLink });
  });

  const downloadLink = document.createElement('a');
  downloadLink.className = 'doc-action doc-action--secondary';
  downloadLink.href = doc.fichier;
  downloadLink.setAttribute('download', '');
  downloadLink.setAttribute('aria-label', `Télécharger ${doc.titre}`);
  downloadLink.innerHTML = `
    ${ICONS.download}
    <span>PDF</span>
  `;

  actions.append(openLink, downloadLink);
  li.append(info, actions);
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
