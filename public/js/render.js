/* Rendu DOM modulaire — Maths Twinger */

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
    <svg class="icon-shift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
  download: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="7 10 12 15 17 10"></polyline>
      <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
  `,
  info: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9"></circle>
      <path d="M12 16v-4"></path>
      <path d="M12 8h.01"></path>
    </svg>
  `,
  quiz: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
    btn.style.setProperty('--tab-accent', `var(--accent-${niveau.id})`);

    const dot = document.createElement('span');
    dot.className = 'level-dot';
    dot.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = niveau.label;

    btn.append(dot, text);
    btn.addEventListener('click', () => onSelect(niveau.id));
    container.appendChild(btn);
  });

  if (!container.contains(pillEl)) {
    container.prepend(pillEl);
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

  if (!activeTab) return;

  if (instant) {
    pillEl.classList.add('no-transition');
  }

  const x = activeTab.offsetLeft;
  const w = activeTab.offsetWidth;
  pillEl.style.width = `${w}px`;
  pillEl.style.transform = `translateX(${x}px)`;
  pillEl.classList.add('is-ready');

  if (instant) {
    // Force reflow avant de réactiver les transitions
    void pillEl.offsetWidth;
    pillEl.classList.remove('no-transition');
  }
}

export function renderTypeFilters(container, counts, activeType, onSelect) {
  container.innerHTML = '';

  DOC_TYPES.forEach((type) => {
    const count = counts[type.id] ?? 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-chip';
    if (count === 0 && type.id !== 'tous') {
      btn.classList.add('is-empty');
    }
    btn.dataset.typeId = type.id;
    btn.setAttribute('aria-pressed', String(type.id === activeType));

    const label = document.createElement('span');
    label.textContent = type.label;

    const countEl = document.createElement('span');
    countEl.className = 'filter-count';
    countEl.textContent = String(count);

    btn.append(label, countEl);
    btn.addEventListener('click', () => onSelect(type.id));
    container.appendChild(btn);
  });
}

export function renderExampleNotice(slotEl, niveau) {
  slotEl.innerHTML = '';
  const allExample =
    niveau.chapitres.length > 0 && niveau.chapitres.every((ch) => Boolean(ch.exemple));

  if (!allExample) return;

  const box = document.createElement('div');
  box.className = 'example-notice';
  box.innerHTML = `
    ${ICONS.info}
    <div>
      <strong>Exemples de présentation</strong> — Aucun PDF n'est encore déposé pour la ${niveau.nomComplet.toLowerCase()}.
      Ajoutez vos fichiers dans <code>public/pdfs/${niveau.id}/</code> puis mettez à jour <code>public/data/ressources.json</code>.
    </div>
  `;
  slotEl.appendChild(box);
}

export function renderChapters(
  container,
  { niveau, chapitres, query, activeType, otherLevelMatches, onPreview, onStartQuiz, onResetFilters, onSwitchLevel }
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
    if (chapitre.exemple) card.classList.add('is-example');
    card.style.setProperty('--stagger', String(Math.min(index, 8)));

    // En-tête de chapitre
    const header = document.createElement('header');
    header.className = 'chapter-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'chapter-title-wrap';

    const num = document.createElement('span');
    num.className = 'chapter-num';
    num.textContent = `CH. ${chapitre.numero}`;

    const h3 = document.createElement('h3');
    h3.className = 'chapter-title';
    h3.textContent = chapitre.titre;

    titleWrap.append(num, h3);

    const meta = document.createElement('div');
    meta.className = 'chapter-meta';

    if (chapitre.exemple) {
      const exTag = document.createElement('span');
      exTag.className = 'example-tag';
      exTag.textContent = 'Exemple';
      meta.appendChild(exTag);
    }

    const docCount = document.createElement('span');
    const n = chapitre.documents.length;
    docCount.textContent = `${n} ${n > 1 ? 'documents' : 'document'}`;
    meta.appendChild(docCount);

    if (chapitre.quiz && typeof onStartQuiz === 'function') {
      const quizBtn = document.createElement('button');
      quizBtn.type = 'button';
      quizBtn.className = 'quiz-launch-btn';
      quizBtn.innerHTML = `${ICONS.quiz}<span>Se tester</span>`;
      quizBtn.addEventListener('click', () => {
        onStartQuiz({ niveau, chapitre, triggerEl: quizBtn });
      });
      meta.appendChild(quizBtn);
    }

    header.append(titleWrap, meta);

    // Liste des documents
    const list = document.createElement('ul');
    list.className = 'doc-list';

    chapitre.documents.forEach((doc) => {
      list.appendChild(buildDocumentRow({ niveau, chapitre, doc, onPreview }));
    });

    card.append(header, list);
    fragment.appendChild(card);
  });

  container.appendChild(fragment);
}

function buildDocumentRow({ niveau, chapitre, doc, onPreview }) {
  const li = document.createElement('li');
  li.className = 'doc-row';

  const info = document.createElement('div');
  info.className = 'doc-info';

  const badge = document.createElement('span');
  badge.className = 'doc-badge';
  badge.dataset.type = doc.type;
  badge.textContent = getTypeBadgeLabel(doc.type);

  const titleGroup = document.createElement('div');
  titleGroup.className = 'doc-title-group';

  const title = document.createElement('span');
  title.className = 'doc-title';
  title.textContent = doc.titre;
  titleGroup.appendChild(title);

  if (doc.taille) {
    const size = document.createElement('span');
    size.className = 'doc-size';
    size.textContent = doc.taille;
    titleGroup.appendChild(size);
  }

  info.append(badge, titleGroup);

  const actions = document.createElement('div');
  actions.className = 'doc-actions';

  if (doc.exemple || !doc.fichier) {
    const status = document.createElement('span');
    status.className = 'doc-placeholder-status';
    status.textContent = 'Exemple — PDF à déposer';
    actions.appendChild(status);
  } else {
    // Action principale : Aperçu tiroir sur desktop, ouverture native sur mobile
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

    // Action secondaire : Téléchargement direct
    const downloadLink = document.createElement('a');
    downloadLink.className = 'doc-action doc-action--secondary';
    downloadLink.href = doc.fichier;
    downloadLink.setAttribute('download', '');
    downloadLink.setAttribute('aria-label', `Télécharger ${doc.titre}`);
    downloadLink.innerHTML = `
      ${ICONS.download}
      <span>Télécharger</span>
    `;

    actions.append(openLink, downloadLink);
  }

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
