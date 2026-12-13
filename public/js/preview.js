/* Tiroir latéral d'aperçu PDF (ordinateur uniquement) */

import { getTypeBadgeLabel } from './render.js?v=20261213-15';

const DESKTOP_PREVIEW_QUERY = '(min-width: 768px) and (hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function isDesktopPreview() {
  return window.matchMedia(DESKTOP_PREVIEW_QUERY).matches;
}

export function createPdfPreview() {
  const backdrop = document.getElementById('drawer-backdrop');
  const drawer = document.getElementById('pdf-drawer');
  const drawerBody = document.getElementById('drawer-body');
  const metaEl = document.getElementById('drawer-meta');
  const titleEl = document.getElementById('drawer-title');
  const openTabEl = document.getElementById('drawer-open-tab');
  const downloadEl = document.getElementById('drawer-download');
  const closeBtn = document.getElementById('drawer-close');

  let isOpen = false;
  let lastTriggerEl = null;
  let settleTimer = null;

  function mountFrame(pdfUrl, docTitle) {
    const frame = document.createElement('iframe');
    frame.className = 'pdf-frame';
    frame.title = `Aperçu — ${docTitle}`;
    frame.src = pdfUrl;
    drawerBody.replaceChildren(frame);
  }

  function open({ niveau, chapitre, doc, triggerEl }) {
    lastTriggerEl = triggerEl || null;
    window.clearTimeout(settleTimer);

    const pdfUrl = `${doc.fichier}#view=FitH`;
    metaEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · ${getTypeBadgeLabel(doc.type)}`;
    titleEl.textContent = doc.titre;
    openTabEl.href = doc.fichier;
    downloadEl.href = doc.fichier;

    // Crée un nouvel iframe propre une fois le tiroir posé (évite la pollution d'historique et les artefacts GPU)
    drawerBody.replaceChildren();
    drawer.classList.remove('is-settled');

    isOpen = true;
    document.body.classList.add('drawer-open');
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');

    const finishOpen = () => {
      if (!isOpen) return;
      drawer.classList.add('is-settled');
      mountFrame(pdfUrl, doc.titre);
    };

    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      finishOpen();
    } else {
      const onEnd = (event) => {
        if (event.target !== drawer || event.propertyName !== 'transform') return;
        drawer.removeEventListener('transitionend', onEnd);
        window.clearTimeout(settleTimer);
        finishOpen();
      };
      drawer.addEventListener('transitionend', onEnd);
      settleTimer = window.setTimeout(() => {
        drawer.removeEventListener('transitionend', onEnd);
        finishOpen();
      }, 400);
    }

    closeBtn.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen) return;

    isOpen = false;
    window.clearTimeout(settleTimer);

    drawerBody.replaceChildren();
    drawer.classList.remove('is-settled');
    void drawer.offsetWidth;

    document.body.classList.remove('drawer-open');
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', close);

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}
