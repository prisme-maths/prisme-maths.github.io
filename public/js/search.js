/* Fenêtre de recherche globale (Command Palette) — 6e, 5e et 4e en temps réel */

import { getDocTypeIcon, getTypeBadgeLabel, getTypePluralLabel } from './render.js?v=20261213-18';
import { isDesktopPreview } from './preview.js?v=20261213-18';
import { getValidMethods } from './methods.js?v=20261210-2';
import { hapticTap } from './haptics.js?v=20261206-1';

const ICONS = {
  chapter: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"></path>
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
  quiz: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 11l3 3L22 4"></path>
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
    </svg>
  `,
  arrowRight: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
};

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Construit l'index plat de recherche sur les 3 niveaux (chapitres, fiches PDF et quiz).
 */
function buildSearchIndex(niveaux) {
  const entries = [];

  niveaux.forEach((niveau) => {
    const levelTokens = `${niveau.id} ${niveau.label} ${niveau.nomComplet}`;
    const themeMap = new Map((niveau.themes || []).map((t) => [t.id, t.label]));

    niveau.chapitres.forEach((chapitre) => {
      const chapterKeywords = (chapitre.motsCles || []).join(' ');
      const themeLabel = chapitre.theme ? themeMap.get(chapitre.theme) || '' : '';
      const chapterBase = `ch ${chapitre.numero} ch. ${chapitre.numero} chapitre ${chapitre.numero} ${chapitre.numero} ${chapitre.titre} ${themeLabel} ${chapterKeywords} ${levelTokens}`;
      const docCount = chapitre.documents.length;

      // 1. Chapitre
      const validMethods = getValidMethods(chapitre);
      const extras = [
        validMethods.length > 0 ? 'Méthodes' : null,
        chapitre.flashcards ? 'Flashcards' : null,
        chapitre.quiz ? 'Quiz' : null,
      ].filter(Boolean);
      const countLabel = docCount > 0 ? `${docCount} ${docCount > 1 ? 'fiches' : 'fiche'}` : 'À venir';
      entries.push({
        kind: 'chapter',
        niveau,
        chapitre,
        title: `CH. ${chapitre.numero} — ${chapitre.titre}`,
        subtitle: `${countLabel}${extras.length ? ` · ${extras.join(' & ')}` : ''}`,
        tag: 'Chapitre',
        searchText: normalizeText(`chapitre ${chapterBase}`),
      });

      // 2. Méthodes vidéo du chapitre (uniquement si >= 1 URL renseignée)
      if (validMethods.length > 0) {
        const methodTitles = validMethods.map((m) => `${m.group || ''} ${m.title} ${m.source}`).join(' ');
        const mCount = validMethods.length;
        entries.push({
          kind: 'methods',
          niveau,
          chapitre,
          title: `Méthodes — ${chapitre.titre}`,
          subtitle: `CH. ${chapitre.numero} · ${mCount} ${mCount > 1 ? 'vidéos' : 'vidéo'} de méthode`,
          tag: 'Méthodes',
          searchText: normalizeText(
            `methode methodes video videos youtube tuto tutoriel savoir-faire ${methodTitles} ${chapterBase}`
          ),
        });
      }

      // 2. Flashcards du chapitre
      if (chapitre.flashcards) {
        entries.push({
          kind: 'flashcards',
          niveau,
          chapitre,
          title: `Flashcards — ${chapitre.titre}`,
          subtitle: `CH. ${chapitre.numero} · Cartes mémoire · Notions essentielles du cours`,
          tag: 'Flashcards',
          searchText: normalizeText(
            `flashcards flashcard cartes carte memoire reviser revision definitions cours ${chapterBase}`
          ),
        });
      }

      // 3. Quiz « Se tester » du chapitre
      if (chapitre.quiz) {
        entries.push({
          kind: 'quiz',
          niveau,
          chapitre,
          title: `Se tester — ${chapitre.titre}`,
          subtitle: `CH. ${chapitre.numero} · Par savoir-faire ou bilan mélangé`,
          tag: 'Quiz',
          searchText: normalizeText(
            `quiz test se tester entrainement entrainement interactif qcm serie questions ${chapterBase}`
          ),
        });
      }

      // 3. Fiches PDF du chapitre
      chapitre.documents.forEach((doc) => {
        entries.push({
          kind: 'doc',
          niveau,
          chapitre,
          doc,
          title: doc.titre,
          subtitle: `CH. ${chapitre.numero} · ${chapitre.titre}`,
          tag: getTypeBadgeLabel(doc.type),
          searchText: normalizeText(
            `${doc.titre} ${doc.type} ${getTypeBadgeLabel(doc.type)} ${getTypePluralLabel(doc.type)} pdf fiche ${chapterBase}`
          ),
        });
      });
    });
  });

  return entries;
}

export function createCommandPalette({
  getNiveaux,
  getActiveLevelId,
  onSelectChapter,
  onSelectDoc,
  onSelectMethods,
  onSelectFlashcards,
  onSelectQuiz,
}) {
  const triggerBtn = document.getElementById('search-trigger');
  const navTriggerBtn = document.getElementById('nav-search-trigger');
  const overlay = document.getElementById('cmd-overlay');
  const dialog = document.getElementById('cmd-dialog');
  const input = document.getElementById('cmd-input');
  const clearBtn = document.getElementById('cmd-clear');
  const escBtn = document.getElementById('cmd-esc-btn');
  const bodyEl = document.getElementById('cmd-body');
  const countEl = document.getElementById('cmd-count');

  let isOpen = false;
  let lastTriggerEl = null;
  let allEntries = [];
  let flatResults = [];
  let activeIndex = 0;

  function refreshIndex() {
    allEntries = buildSearchIndex(getNiveaux() || []);
  }

  function updateClearButton() {
    const hasValue = input.value.length > 0;
    clearBtn.classList.toggle('is-visible', hasValue);
    clearBtn.tabIndex = hasValue ? 0 : -1;
  }

  function setActiveIndex(nextIndex, { scroll = false } = {}) {
    if (flatResults.length === 0) {
      activeIndex = -1;
      return;
    }

    const total = flatResults.length;
    activeIndex = ((nextIndex % total) + total) % total;

    const itemEls = bodyEl.querySelectorAll('.cmd-item');
    let activeEl = null;

    itemEls.forEach((el, idx) => {
      const isSelected = idx === activeIndex;
      el.classList.toggle('is-active', isSelected);
      el.setAttribute('aria-selected', String(isSelected));
      if (isSelected) activeEl = el;
    });

    if (activeEl) {
      input.setAttribute('aria-activedescendant', activeEl.id);
      if (scroll) {
        activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function activateEntry(entry, event = null) {
    if (!entry) return;
    hapticTap();

    if (entry.kind === 'doc') {
      if (isDesktopPreview()) {
        if (event) event.preventDefault();
        close({ restoreFocus: false });
        onSelectDoc({
          niveau: entry.niveau,
          chapitre: entry.chapitre,
          doc: entry.doc,
          triggerEl: triggerBtn,
        });
      } else {
        // Sur mobile, si l'utilisateur a tapé un <a> natif, on laisse Safari/Chrome ouvrir le PDF directement
        if (!event) {
          window.open(entry.doc.fichier, '_blank', 'noopener');
        }
        close({ restoreFocus: false });
      }
      return;
    }

    if (entry.kind === 'methods') {
      if (event) event.preventDefault();
      close({ restoreFocus: false });
      if (typeof onSelectMethods === 'function') {
        onSelectMethods({
          niveau: entry.niveau,
          chapitre: entry.chapitre,
          triggerEl: triggerBtn,
        });
      }
      return;
    }

    if (entry.kind === 'flashcards') {
      if (event) event.preventDefault();
      close({ restoreFocus: false });
      if (typeof onSelectFlashcards === 'function') {
        onSelectFlashcards({
          niveau: entry.niveau,
          chapitre: entry.chapitre,
          triggerEl: triggerBtn,
        });
      }
      return;
    }

    if (entry.kind === 'quiz') {
      if (event) event.preventDefault();
      close({ restoreFocus: false });
      onSelectQuiz({
        niveau: entry.niveau,
        chapitre: entry.chapitre,
        triggerEl: triggerBtn,
      });
      return;
    }

    if (entry.kind === 'chapter') {
      if (event) event.preventDefault();
      close({ restoreFocus: false });
      onSelectChapter({
        niveau: entry.niveau,
        chapitre: entry.chapitre,
      });
    }
  }

  function renderResults(rawQuery) {
    const tokens = normalizeText(rawQuery).split(/\s+/).filter(Boolean);
    const matching =
      tokens.length === 0
        ? allEntries
        : allEntries.filter((entry) => tokens.every((token) => entry.searchText.includes(token)));

    const niveaux = getNiveaux() || [];
    const activeLevelId = getActiveLevelId ? getActiveLevelId() : null;

    // Groupe par niveau (ordre naturel 6e / 5e / 4e, ou niveau actif mis en avant si aucune saisie)
    const orderedLevels =
      tokens.length === 0 && activeLevelId
        ? [
            ...niveaux.filter((n) => n.id === activeLevelId),
            ...niveaux.filter((n) => n.id !== activeLevelId),
          ]
        : niveaux;

    flatResults = [];
    bodyEl.innerHTML = '';

    if (matching.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cmd-empty';
      empty.innerHTML = `
        <p class="cmd-empty-title">Aucun résultat pour « ${rawQuery.trim().replaceAll('<', '&lt;')} »</p>
        <p class="cmd-empty-desc">Essaie un thème (Pythagore, fractions, décimaux), un numéro de chapitre ou « quiz ».</p>
      `;
      bodyEl.appendChild(empty);
      if (countEl) countEl.textContent = '0 résultat';
      input.removeAttribute('aria-activedescendant');
      activeIndex = -1;
      return;
    }

    const fragment = document.createDocumentFragment();
    let globalIdx = 0;

    orderedLevels.forEach((niveau) => {
      const levelMatches = matching.filter((item) => item.niveau.id === niveau.id);
      if (levelMatches.length === 0) return;

      const group = document.createElement('div');
      group.className = 'cmd-group';
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', niveau.nomComplet);

      const head = document.createElement('div');
      head.className = 'cmd-group-head';
      head.innerHTML = `
        <span class="cmd-group-title">
          <span class="cmd-level-dot" data-level="${niveau.id}" aria-hidden="true"></span>
          <span>${niveau.nomComplet}</span>
        </span>
        <span class="cmd-level-pill" data-level="${niveau.id}">${niveau.label}</span>
      `;

      const list = document.createElement('div');
      list.className = 'cmd-group-list';

      levelMatches.forEach((entry) => {
        const itemIndex = globalIdx;
        globalIdx += 1;
        flatResults.push(entry);

        const isDoc = entry.kind === 'doc';
        const el = document.createElement(isDoc ? 'a' : 'button');
        el.id = `cmd-option-${itemIndex}`;
        el.className = 'cmd-item';
        el.setAttribute('role', 'option');
        el.setAttribute('aria-selected', 'false');

        if (isDoc) {
          el.href = entry.doc.fichier;
          el.target = '_blank';
          el.rel = 'noopener';
        } else {
          el.type = 'button';
        }

        const iconWrap = document.createElement('span');
        iconWrap.className = 'cmd-item-icon';
        iconWrap.dataset.kind = entry.kind;
        iconWrap.dataset.level = entry.niveau.id;
        if (isDoc) {
          iconWrap.dataset.type = entry.doc.type;
          iconWrap.innerHTML = getDocTypeIcon(entry.doc.type);
        } else if (entry.kind === 'methods') {
          iconWrap.innerHTML = ICONS.methods;
        } else if (entry.kind === 'flashcards') {
          iconWrap.innerHTML = ICONS.flashcards;
        } else if (entry.kind === 'quiz') {
          iconWrap.innerHTML = ICONS.quiz;
        } else {
          iconWrap.innerHTML = ICONS.chapter;
        }
        iconWrap.setAttribute('aria-hidden', 'true');

        const copy = document.createElement('span');
        copy.className = 'cmd-item-copy';

        const titleEl = document.createElement('span');
        titleEl.className = 'cmd-item-title';
        titleEl.textContent = entry.title;

        const subEl = document.createElement('span');
        subEl.className = 'cmd-item-sub';
        subEl.textContent = entry.subtitle;

        copy.append(titleEl, subEl);

        const end = document.createElement('span');
        end.className = 'cmd-item-end';

        const tagEl = document.createElement('span');
        tagEl.className = 'cmd-item-tag';
        tagEl.textContent = entry.tag;

        const arrow = document.createElement('span');
        arrow.className = 'cmd-item-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.innerHTML = ICONS.arrowRight;

        end.append(tagEl, arrow);
        el.append(iconWrap, copy, end);

        el.addEventListener('pointerenter', () => {
          if (activeIndex !== itemIndex) {
            setActiveIndex(itemIndex, { scroll: false });
          }
        });

        el.addEventListener('click', (event) => {
          if (
            isDoc &&
            (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
          ) {
            close({ restoreFocus: false });
            return;
          }
          activateEntry(entry, event);
        });

        list.appendChild(el);
      });

      group.append(head, list);
      fragment.appendChild(group);
    });

    bodyEl.appendChild(fragment);
    bodyEl.scrollTop = 0;

    if (countEl) {
      countEl.textContent = `${flatResults.length} ${flatResults.length > 1 ? 'résultats' : 'résultat'}`;
    }

    setActiveIndex(0, { scroll: false });
  }

  function open({ triggerEl = null } = {}) {
    if (isOpen) return;
    refreshIndex();
    lastTriggerEl = triggerEl || document.activeElement || triggerBtn;

    hapticTap();

    isOpen = true;
    input.value = '';
    updateClearButton();
    renderResults('');

    document.body.classList.add('drawer-open');
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'true');
    if (navTriggerBtn) navTriggerBtn.setAttribute('aria-expanded', 'true');

    window.requestAnimationFrame(() => {
      input.focus({ preventScroll: true });
    });
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen) return;
    isOpen = false;

    document.body.classList.remove('drawer-open');
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'false');
    if (navTriggerBtn) navTriggerBtn.setAttribute('aria-expanded', 'false');

    if (restoreFocus && lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  // Événements internes de la palette
  if (triggerBtn) {
    triggerBtn.addEventListener('click', () => {
      open({ triggerEl: triggerBtn });
    });
  }

  if (navTriggerBtn) {
    navTriggerBtn.addEventListener('click', () => {
      open({ triggerEl: navTriggerBtn });
    });
  }

  input.addEventListener('input', () => {
    updateClearButton();
    renderResults(input.value);
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    updateClearButton();
    renderResults('');
    input.focus({ preventScroll: true });
  });

  escBtn.addEventListener('click', () => close());

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  dialog.addEventListener('keydown', (event) => {
    if (!isOpen) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(activeIndex + 1, { scroll: true });
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(activeIndex - 1, { scroll: true });
      return;
    }

    if (event.key === 'Enter') {
      if (flatResults.length > 0 && activeIndex >= 0) {
        event.preventDefault();
        activateEntry(flatResults[activeIndex], null);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  return {
    open,
    close,
    refreshIndex,
    isOpen: () => isOpen,
  };
}
