/* Module générique « Flashcards » — Retournement 3D, répétition active & KaTeX local */

import { renderMathText } from './math.js?v=20261206-1';
import { hapticError, hapticSuccess, hapticTap } from './haptics.js?v=20261206-1';
import { showToast } from './toast.js?v=20261206-1';

const MASTERED_PREFIX = 'prisme_flashcards_mastered_';
const TOTAL_PREFIX = 'prisme_flashcards_total_';

const ICONS = {
  flip: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
      <path d="M3 3v5h5"></path>
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
      <path d="M16 16h5v5"></path>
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
  reset: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path>
      <path d="M3 3v5h5"></path>
    </svg>
  `,
  again: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path>
      <path d="M3 3v5h5"></path>
    </svg>
  `,
  check: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `,
  arrowRight: `
    <svg class="icon-shift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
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

function normalizeCatKey(cat) {
  return String(cat || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function deriveDeckIdFromUrl(url) {
  const file = String(url || '').split('/').pop() || '';
  return file.replace(/\.json$/i, '');
}

function readIdSet(key, validIds = null) {
  try {
    const raw = window.localStorage.getItem(key);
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

function writeIdSet(key, set) {
  try {
    window.localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // Stockage local indisponible
  }
}

function storeDeckTotal(deckId, total) {
  try {
    window.localStorage.setItem(`${TOTAL_PREFIX}${deckId}`, String(total));
  } catch {
    // Ignore
  }
}

/**
 * Lit de façon synchrone la progression d'un paquet de flashcards pour l'affichage sur la carte chapitre.
 */
export function getStoredFlashcardsProgress(deckUrl) {
  const deckId = deriveDeckIdFromUrl(deckUrl);
  if (!deckId) return null;
  try {
    const rawMastered = readIdSet(`${MASTERED_PREFIX}${deckId}`).size;
    const rawTotal = window.localStorage.getItem(`${TOTAL_PREFIX}${deckId}`);
    const parsedTotal = rawTotal ? Number.parseInt(rawTotal, 10) : 0;
    const total = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;
    const mastered = total > 0 ? Math.min(rawMastered, total) : rawMastered;
    return { mastered, total };
  } catch {
    return null;
  }
}

export function createFlashcardsModule({ onProgressChange, onOpenQuiz } = {}) {
  const overlay = document.getElementById('fc-overlay');
  const dialog = document.getElementById('fc-dialog');
  const kickerEl = document.getElementById('fc-kicker');
  const titleEl = document.getElementById('fc-title');
  const counterEl = document.getElementById('fc-counter');
  const progressFillEl = document.getElementById('fc-progress-fill');
  const backBtn = document.getElementById('fc-back');
  const closeBtn = document.getElementById('fc-close');
  const bodyEl = document.getElementById('fc-body');

  const cache = new Map();

  let isOpen = false;
  let lastTriggerEl = null;
  let activeContext = null; // { niveau, chapitre }
  let currentDeck = null;
  let session = null;
  let openedFromQuizBilan = false;

  function setProgressRatio(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    progressFillEl.style.transform = `scaleX(${clamped})`;
  }

  async function loadDeckData(url) {
    if (cache.has(url)) {
      return cache.get(url);
    }
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const raw = await response.json();
    const deckId = raw.id || deriveDeckIdFromUrl(url);
    const cartes = Array.isArray(raw.cartes) ? raw.cartes : [];
    const normalized = { ...raw, id: deckId, cartes };
    storeDeckTotal(deckId, cartes.length);
    // Nettoie d'éventuels anciens identifiants si le paquet a été mis à jour
    const validIds = new Set(cartes.map((c) => c.id));
    const pruned = readIdSet(`${MASTERED_PREFIX}${deckId}`, validIds);
    writeIdSet(`${MASTERED_PREFIX}${deckId}`, pruned);
    cache.set(url, normalized);
    return normalized;
  }

  /**
   * Précharge discrètement la taille d'un paquet pour afficher « 0 / 16 maîtrisées » dès le 1er chargement.
   */
  async function prefetchDeck(url) {
    try {
      await loadDeckData(url);
      if (typeof onProgressChange === 'function') {
        onProgressChange();
      }
    } catch {
      // Silencieux au préchargement
    }
  }

  function getValidIds(deck) {
    return new Set(deck.cartes.map((c) => c.id));
  }

  function getMasteredSet(deck) {
    return readIdSet(`${MASTERED_PREFIX}${deck.id}`, getValidIds(deck));
  }

  function saveMasteredId(deck, cardId) {
    const mastered = getMasteredSet(deck);
    mastered.add(cardId);
    writeIdSet(`${MASTERED_PREFIX}${deck.id}`, mastered);
    return mastered.size;
  }

  function clearDeckProgress(deck) {
    writeIdSet(`${MASTERED_PREFIX}${deck.id}`, new Set());
    if (typeof onProgressChange === 'function') {
      onProgressChange();
    }
  }

  function startSession({ forceFullDeck = false, shuffled = false } = {}) {
    if (!currentDeck) return;
    const masteredSet = getMasteredSet(currentDeck);
    const unmastered = currentDeck.cartes.filter((c) => !masteredSet.has(c.id));

    const baseCards =
      forceFullDeck || unmastered.length === 0 ? [...currentDeck.cartes] : [...unmastered];
    const queue = shuffled ? shuffle(baseCards) : baseCards;

    session = {
      queue,
      initialTotal: queue.length,
      completedCount: 0,
      firstTryCount: 0,
      requeuedIds: new Set(),
      isFlipped: false,
    };

    renderCurrentCard({ slide: false });
  }

  let openRequestId = 0;

  async function open({ niveau, chapitre, triggerEl, fromQuizBilan = false }) {
    const reqId = ++openRequestId;
    lastTriggerEl = triggerEl || null;
    activeContext = { niveau, chapitre };
    openedFromQuizBilan = Boolean(fromQuizBilan);
    if (backBtn) {
      backBtn.hidden = !openedFromQuizBilan;
    }

    kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Flashcards`;
    titleEl.textContent = chapitre.titre;
    counterEl.textContent = '';
    setProgressRatio(0);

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
        dialog.focus({ preventScroll: true });
      });
    };

    let slowTimer = null;
    if (!cache.has(chapitre.flashcards)) {
      slowTimer = window.setTimeout(() => {
        if (!isOpen || reqId !== openRequestId || overlay.classList.contains('is-open')) return;
        bodyEl.innerHTML = `<div class="quiz-card"><p class="empty-desc" style="margin:0">Chargement des cartes…</p></div>`;
        revealOverlay();
      }, 140);
    }

    try {
      currentDeck = await loadDeckData(chapitre.flashcards);
      if (slowTimer) window.clearTimeout(slowTimer);
      if (!isOpen || reqId !== openRequestId) return;
      if (typeof onProgressChange === 'function') {
        onProgressChange();
      }
      startSession({ forceFullDeck: false, shuffled: false });
      revealOverlay();
    } catch (error) {
      if (slowTimer) window.clearTimeout(slowTimer);
      console.error('Erreur lors du chargement des flashcards :', error);
      if (!isOpen || reqId !== openRequestId) return;
      bodyEl.innerHTML = `
        <div class="quiz-card">
          <p class="empty-title">Impossible de charger les flashcards</p>
          <p class="empty-desc">Vérifiez le fichier <code>${escapeHtml(chapitre.flashcards)}</code>.</p>
          <button type="button" class="quiz-btn quiz-btn--secondary" id="fc-error-close">Fermer</button>
        </div>
      `;
      bodyEl.querySelector('#fc-error-close')?.addEventListener('click', close);
      revealOverlay();
    }
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen) return;
    isOpen = false;
    openRequestId += 1;
    openedFromQuizBilan = false;
    if (backBtn) {
      backBtn.hidden = true;
    }
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    if (
      !document.querySelector(
        '.quiz-overlay.is-open, .methods-overlay.is-open, .cmd-overlay.is-open, .legal-overlay.is-open, #pdf-drawer.is-open'
      )
    ) {
      document.body.classList.remove('drawer-open');
    }

    if (typeof onProgressChange === 'function') {
      onProgressChange();
    }

    if (restoreFocus && lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  function renderCurrentCard({ slide = true } = {}) {
    if (!session || !currentDeck) return;

    if (session.queue.length === 0) {
      renderSummary();
      return;
    }

    const card = session.queue[0];
    const deckTotal = currentDeck.cartes.length;
    const masteredCount = getMasteredSet(currentDeck).size;
    const doneInSession = session.completedCount;
    const totalInSession = session.initialTotal;
    const isRequeued = session.requeuedIds.has(card.id);

    counterEl.textContent = `${Math.min(doneInSession + 1, totalInSession)} / ${totalInSession}`;
    setProgressRatio(totalInSession > 0 ? doneInSession / totalInSession : 0);

    // 1. Barre d'outils discrète
    const toolbar = document.createElement('div');
    toolbar.className = 'fc-toolbar';

    const statusGroup = document.createElement('div');
    statusGroup.className = 'fc-status-group';
    statusGroup.innerHTML = `
      <span class="fc-mastered-pill">${masteredCount} / ${deckTotal} maîtrisées</span>
      ${isRequeued ? '<span class="fc-requeue-tag">À revoir</span>' : ''}
    `;

    const tools = document.createElement('div');
    tools.className = 'fc-tools';

    const shuffleBtn = document.createElement('button');
    shuffleBtn.type = 'button';
    shuffleBtn.className = 'fc-tool-btn';
    shuffleBtn.innerHTML = `${ICONS.shuffle}<span>Mélanger</span>`;
    shuffleBtn.addEventListener('click', () => {
      hapticTap();
      session.queue = shuffle(session.queue);
      session.isFlipped = false;
      renderCurrentCard({ slide: true });
      showToast('Ordre des cartes mélangé');
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'fc-tool-btn';
    resetBtn.innerHTML = `${ICONS.reset}<span>Réinitialiser</span>`;
    resetBtn.addEventListener('click', () => {
      hapticTap();
      clearDeckProgress(currentDeck);
      startSession({ forceFullDeck: true, shuffled: false });
      showToast('Progression des flashcards réinitialisée');
    });

    tools.append(shuffleBtn, resetBtn);
    toolbar.append(statusGroup, tools);

    // 2. Scène 3D + carte interactive
    const stage = document.createElement('div');
    stage.className = slide ? 'fc-stage is-sliding' : 'fc-stage';

    const scene = document.createElement('div');
    scene.className = 'fc-scene';

    const cardBtn = document.createElement('button');
    cardBtn.type = 'button';
    cardBtn.id = 'fc-card-btn';
    cardBtn.className = 'fc-card';
    cardBtn.dataset.cardId = card.id;
    cardBtn.setAttribute('aria-pressed', 'false');
    cardBtn.setAttribute('aria-label', 'Retourner la carte mémoire');

    const catKey = normalizeCatKey(card.categorie);
    const hasCallout = Boolean(card.exemple || card.astuce);
    const calloutLabel = card.astuce ? 'Astuce' : 'Exemple';
    const calloutContent = card.astuce || card.exemple || '';

    const buildSvgBlock = (svgMarkup, customCaption) => {
      if (!svgMarkup) return '';
      const caption =
        customCaption === '' || customCaption === false
          ? ''
          : `<figcaption class="geo-figure-caption">${escapeHtml(customCaption || "Figure non à l'échelle")}</figcaption>`;
      return `<figure class="geo-figure geo-figure--fc" title="Toucher ou cliquer pour agrandir"><div class="geo-figure-canvas">${svgMarkup}</div>${caption}</figure>`;
    };

    const frontSvgHtml = buildSvgBlock(card.svgRecto || card.svg, card.svgRectoLegende ?? card.svgLegende);
    const backSvgHtml = buildSvgBlock(card.svgVerso, card.svgVersoLegende ?? card.svgLegende);

    cardBtn.innerHTML = `
      <div class="fc-face fc-face--front">
        <div class="fc-face-head">
          <span class="fc-cat-pill" data-cat="${escapeHtml(catKey)}">${escapeHtml(card.categorie)}</span>
          <span class="fc-side-tag">Question</span>
        </div>
        <div class="fc-face-content">
          <div class="fc-question">${renderMathText(card.recto)}</div>
          ${frontSvgHtml}
        </div>
        <div class="fc-face-foot">
          ${ICONS.flip}
          <span class="fc-hint-touch">Toucher pour retourner</span>
          <span class="fc-hint-desktop">Cliquer ou appuyer sur Espace pour retourner</span>
        </div>
      </div>

      <div class="fc-face fc-face--back">
        <div class="fc-face-head">
          <span class="fc-cat-pill" data-cat="${escapeHtml(catKey)}">${escapeHtml(card.categorie)}</span>
          <span class="fc-side-tag">Réponse</span>
        </div>
        <div class="fc-face-content">
          <div class="fc-answer">${renderMathText(card.verso)}</div>
          ${backSvgHtml}
          ${
            hasCallout
              ? `
            <div class="fc-callout">
              <span class="fc-callout-label">${calloutLabel}</span>
              <div class="fc-callout-text">${renderMathText(calloutContent)}</div>
            </div>
          `
              : ''
          }
        </div>
        <div class="fc-face-foot">
          ${ICONS.flip}
          <span class="fc-hint-touch">Glisser ← À revoir · → Je maîtrise</span>
          <span class="fc-hint-desktop">Cliquer pour revoir la question</span>
        </div>
      </div>
    `;

    // 3. Emplacement des boutons de tri actif
    const actionsSlot = document.createElement('div');
    actionsSlot.className = 'fc-actions-slot';
    actionsSlot.innerHTML = `<p class="fc-flip-prompt">Retourne la carte pour t'auto-évaluer.</p>`;

    function mountGradeButtons() {
      const wrap = document.createElement('div');
      wrap.className = 'fc-grade-actions';

      const againBtn = document.createElement('button');
      againBtn.type = 'button';
      againBtn.id = 'fc-again-btn';
      againBtn.className = 'fc-grade-btn fc-grade-btn--again';
      againBtn.innerHTML = `
        ${ICONS.again}
        <span>À revoir</span>
        <kbd class="fc-kbd" aria-hidden="true">←</kbd>
      `;
      againBtn.addEventListener('click', () => handleGrade(false));

      const masteredBtn = document.createElement('button');
      masteredBtn.type = 'button';
      masteredBtn.id = 'fc-mastered-btn';
      masteredBtn.className = 'fc-grade-btn fc-grade-btn--mastered';
      masteredBtn.innerHTML = `
        ${ICONS.check}
        <span>Je maîtrise</span>
        <kbd class="fc-kbd" aria-hidden="true">→</kbd>
      `;
      masteredBtn.addEventListener('click', () => handleGrade(true));

      wrap.append(againBtn, masteredBtn);
      actionsSlot.replaceChildren(wrap);
    }

    let justSwiped = false;
    let isCommittingSwipe = false;

    function toggleFlip() {
      if (isCommittingSwipe) return;
      hapticTap();
      const firstFlip = !session.isFlipped;
      session.isFlipped = !session.isFlipped;
      cardBtn.classList.toggle('is-flipped', session.isFlipped);
      cardBtn.setAttribute('aria-pressed', String(session.isFlipped));

      if (firstFlip && !actionsSlot.querySelector('.fc-grade-actions')) {
        mountGradeButtons();
      }
    }

    cardBtn.addEventListener('click', (event) => {
      if (justSwiped) {
        event.preventDefault();
        justSwiped = false;
        return;
      }
      if (event.target.closest('.geo-figure')) {
        return;
      }
      toggleFlip();
    });

    const swipePill = document.createElement('div');
    swipePill.className = 'fc-swipe-pill';
    swipePill.setAttribute('aria-hidden', 'true');

    // Geste tactile horizontal sur mobile (recto : retourner ; verso : ← À revoir / → Je maîtrise)
    let touchStartX = 0;
    let touchStartY = 0;
    let lastDx = 0;
    let swipeAxis = null; // null | 'x' | 'y'

    const resetSwipeVisual = () => {
      scene.classList.remove('is-dragging');
      scene.style.transform = '';
      scene.style.opacity = '';
      swipePill.style.opacity = '0';
      swipePill.classList.remove('is-again', 'is-mastered');
    };

    scene.addEventListener(
      'touchstart',
      (event) => {
        if (isCommittingSwipe || event.touches.length !== 1) return;
        const touch = event.touches[0];
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        lastDx = 0;
        swipeAxis = null;
      },
      { passive: true }
    );

    scene.addEventListener(
      'touchmove',
      (event) => {
        if (isCommittingSwipe || event.touches.length !== 1) return;
        const touch = event.touches[0];
        const dx = touch.clientX - touchStartX;
        const dy = touch.clientY - touchStartY;

        if (!swipeAxis) {
          if (Math.hypot(dx, dy) < 10) return;
          swipeAxis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
        }

        if (swipeAxis !== 'x') return;

        event.preventDefault();
        lastDx = dx;
        scene.classList.add('is-dragging');

        if (session.isFlipped) {
          const clampedDx = Math.max(-160, Math.min(160, dx));
          const rot = clampedDx * 0.035;
          scene.style.transform = `translate3d(${clampedDx}px, 0, 0) rotate(${rot}deg)`;

          const ratio = Math.min(1, Math.max(0, (Math.abs(dx) - 18) / 60));
          swipePill.style.opacity = String(ratio);
          if (dx > 0) {
            swipePill.textContent = 'Je maîtrise →';
            swipePill.classList.add('is-mastered');
            swipePill.classList.remove('is-again');
          } else {
            swipePill.textContent = '← À revoir';
            swipePill.classList.add('is-again');
            swipePill.classList.remove('is-mastered');
          }
        } else {
          // Recto : léger effet élastique, un swipe franc retourne la carte
          const resistDx = Math.max(-42, Math.min(42, dx * 0.28));
          scene.style.transform = `translate3d(${resistDx}px, 0, 0)`;
          swipePill.style.opacity = '0';
        }
      },
      { passive: false }
    );

    const finishTouch = () => {
      if (isCommittingSwipe || swipeAxis !== 'x') {
        swipeAxis = null;
        return;
      }

      const dx = lastDx;
      swipeAxis = null;
      lastDx = 0;

      if (Math.abs(dx) > 12) {
        justSwiped = true;
        window.setTimeout(() => {
          justSwiped = false;
        }, 280);
      }

      if (session.isFlipped && Math.abs(dx) >= 72) {
        const isMastered = dx > 0;
        isCommittingSwipe = true;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) {
          resetSwipeVisual();
          handleGrade(isMastered);
          return;
        }
        scene.classList.remove('is-dragging');
        scene.style.transform = `translate3d(${isMastered ? 260 : -260}px, 0, 0) rotate(${isMastered ? 8 : -8}deg)`;
        scene.style.opacity = '0';
        window.setTimeout(() => {
          handleGrade(isMastered);
        }, 170);
        return;
      }

      if (!session.isFlipped && Math.abs(dx) >= 56) {
        resetSwipeVisual();
        toggleFlip();
        return;
      }

      resetSwipeVisual();
    };

    scene.addEventListener('touchend', finishTouch, { passive: true });
    scene.addEventListener('touchcancel', () => {
      swipeAxis = null;
      lastDx = 0;
      resetSwipeVisual();
    });

    scene.append(cardBtn, swipePill);
    stage.append(scene, actionsSlot);

    bodyEl.replaceChildren(toolbar, stage);
    bodyEl.scrollTop = 0;

    // Garde le focus dans la modale pour les raccourcis clavier immédiats (Espace / flèches)
    if (isOpen && document.activeElement !== closeBtn) {
      dialog.focus({ preventScroll: true });
    }
  }

  function handleGrade(isMastered) {
    if (!session || !currentDeck || session.queue.length === 0) return;

    const currentCard = session.queue.shift();

    if (isMastered) {
      hapticSuccess();
      session.completedCount += 1;
      if (!session.requeuedIds.has(currentCard.id)) {
        session.firstTryCount += 1;
      }
      saveMasteredId(currentDeck, currentCard.id);
      if (typeof onProgressChange === 'function') {
        onProgressChange();
      }
    } else {
      hapticError();
      session.requeuedIds.add(currentCard.id);
      // Replace en fin de pile dans la session en cours
      session.queue.push(currentCard);
    }

    session.isFlipped = false;
    renderCurrentCard({ slide: true });
  }

  function renderSummary() {
    if (!session || !currentDeck) return;

    const total = session.initialTotal;
    const firstTry = session.firstTryCount;
    const reviewed = Math.max(0, total - firstTry);

    counterEl.textContent = 'Bilan';
    setProgressRatio(1);

    const wrap = document.createElement('div');
    wrap.className = 'fc-summary';

    const card = document.createElement('div');
    card.className = 'fc-summary-card';
    card.innerHTML = `
      <div class="fc-summary-head">
        <span class="fc-summary-badge" aria-hidden="true">${ICONS.check}</span>
        <div>
          <h4 class="fc-summary-title">Paquet maîtrisé !</h4>
          <p class="fc-summary-sub">Toutes les notions essentielles de cette session ont été validées.</p>
        </div>
      </div>

      <div class="fc-summary-stats">
        <div class="fc-stat-box">
          <span class="fc-stat-value fc-stat-value--green">${firstTry} / ${total}</span>
          <span class="fc-stat-label">Maîtrisées du premier coup</span>
        </div>
        <div class="fc-stat-box">
          <span class="fc-stat-value">${reviewed}</span>
          <span class="fc-stat-label">${reviewed > 1 ? 'Revues puis acquises' : 'Revue puis acquise'}</span>
        </div>
      </div>

      <div class="summary-gauge-track" aria-hidden="true">
        <div class="summary-gauge-fill is-perfect" style="transform: scaleX(1)"></div>
      </div>
    `;

    const actions = document.createElement('div');
    actions.className = 'fc-summary-actions';

    if (openedFromQuizBilan) {
      const backQuizBtn = document.createElement('button');
      backQuizBtn.type = 'button';
      backQuizBtn.className = 'quiz-btn quiz-btn--primary';
      backQuizBtn.textContent = 'Retour au bilan du quiz';
      backQuizBtn.addEventListener('click', () => {
        hapticTap();
        close();
      });
      actions.appendChild(backQuizBtn);
    } else if (activeContext?.chapitre?.quiz && typeof onOpenQuiz === 'function') {
      const quizBridgeBtn = document.createElement('button');
      quizBridgeBtn.type = 'button';
      quizBridgeBtn.className = 'quiz-btn quiz-btn--primary';
      quizBridgeBtn.innerHTML = `<span>Passer au quiz Se tester</span>${ICONS.arrowRight}`;
      quizBridgeBtn.addEventListener('click', () => {
        hapticTap();
        const ctx = activeContext;
        const trigger = lastTriggerEl;
        close({ restoreFocus: false });
        onOpenQuiz({ niveau: ctx.niveau, chapitre: ctx.chapitre, triggerEl: trigger });
      });
      actions.appendChild(quizBridgeBtn);
    }

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className =
      openedFromQuizBilan || activeContext?.chapitre?.quiz
        ? 'quiz-btn quiz-btn--secondary'
        : 'quiz-btn quiz-btn--primary';
    restartBtn.innerHTML = `${ICONS.reset}<span>Recommencer</span>`;
    restartBtn.addEventListener('click', () => {
      hapticTap();
      startSession({ forceFullDeck: true, shuffled: false });
      showToast('Nouvelle session de révision prête');
    });

    if (openedFromQuizBilan) {
      actions.append(restartBtn);
    } else {
      const closeActionBtn = document.createElement('button');
      closeActionBtn.type = 'button';
      closeActionBtn.className = 'quiz-btn quiz-btn--secondary';
      closeActionBtn.textContent = 'Retour aux cours';
      closeActionBtn.addEventListener('click', () => close());
      actions.append(restartBtn, closeActionBtn);
    }
    wrap.append(card, actions);
    bodyEl.replaceChildren(wrap);
    bodyEl.scrollTop = 0;

    (actions.querySelector('button') || restartBtn).focus({ preventScroll: true });
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      hapticTap();
      close();
    });
  }

  closeBtn.addEventListener('click', () => close());
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  // Raccourcis clavier (Espace / Entrée pour retourner, ← / 1 À revoir, → / 2 Je maîtrise)
  document.addEventListener('keydown', (event) => {
    if (!isOpen || !session || session.queue.length === 0) return;

    const cardBtn = bodyEl.querySelector('#fc-card-btn');
    if (!cardBtn) return;

    if (event.key === ' ' || event.key === 'Enter') {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        activeEl !== cardBtn &&
        activeEl !== dialog &&
        activeEl !== document.body &&
        activeEl.tagName === 'BUTTON'
      ) {
        return;
      }
      event.preventDefault();
      cardBtn.click();
      return;
    }

    if (!bodyEl.querySelector('.fc-grade-actions')) return;

    if (event.key === 'ArrowLeft' || event.key === '1') {
      event.preventDefault();
      handleGrade(false);
    } else if (event.key === 'ArrowRight' || event.key === '2') {
      event.preventDefault();
      handleGrade(true);
    }
  });

  return {
    open,
    close,
    prefetchDeck,
    isOpen: () => isOpen,
  };
}
