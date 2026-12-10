/* Module « Méthodes » — Liens vidéo externes sobres (zéro iframe, zéro traceur, 100 % RGPD) */

import { hapticTap } from './haptics.js?v=20261206-1';

const ICONS = {
  play: `
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="7.5 5 19.5 12 7.5 19"></polygon>
    </svg>
  `,
  external: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M7 17 17 7"></path>
      <path d="M8 7h9v9"></path>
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

/**
 * Valide une URL externe (uniquement http:// ou https://). Retourne '' sinon.
 */
export function sanitizeMethodUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

function detectPlatformLabel(href) {
  try {
    const host = new URL(href).hostname.toLowerCase();
    if (host === 'youtu.be' || host.endsWith('.youtube.com') || host === 'youtube.com') {
      return 'YouTube';
    }
    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
      return 'Vimeo';
    }
    if (host === 'dailymotion.com' || host.endsWith('.dailymotion.com')) {
      return 'Dailymotion';
    }
  } catch {
    // Ignore
  }
  return '';
}

/**
 * Retourne uniquement les entrées `methods` d'un chapitre ayant un titre et une URL externe valide.
 */
export function getValidMethods(chapitre) {
  const list = Array.isArray(chapitre?.methods) ? chapitre.methods : [];
  const valid = [];

  list.forEach((entry) => {
    const title = typeof entry?.title === 'string' ? entry.title.trim() : '';
    const url = sanitizeMethodUrl(entry?.url);
    if (!title || !url) return;

    const source = typeof entry?.source === 'string' ? entry.source.trim() : '';
    const group = typeof entry?.group === 'string' ? entry.group.trim() : '';
    const platform = detectPlatformLabel(url);
    valid.push({ title, url, source, group, platform });
  });

  return valid;
}

export function createMethodsModule() {
  const overlay = document.getElementById('methods-overlay');
  const dialog = document.getElementById('methods-dialog');
  const kickerEl = document.getElementById('methods-kicker');
  const titleEl = document.getElementById('methods-title');
  const counterEl = document.getElementById('methods-counter');
  const backBtn = document.getElementById('methods-back');
  const closeBtn = document.getElementById('methods-close');
  const bodyEl = document.getElementById('methods-body');

  let isOpen = false;
  let lastTriggerEl = null;

  function open({ niveau, chapitre, triggerEl = null, fromQuizBilan = false }) {
    if (!overlay || !dialog || !bodyEl) return;
    const items = getValidMethods(chapitre);
    if (items.length === 0) return;

    lastTriggerEl = triggerEl || document.activeElement || null;
    if (backBtn) {
      backBtn.hidden = !fromQuizBilan;
    }

    kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Méthodes`;
    titleEl.textContent = chapitre.titre;
    counterEl.textContent = `${items.length} ${items.length > 1 ? 'vidéos' : 'vidéo'}`;

    const buildMethodCard = (item, idx) => {
      const numStr = String(idx + 1).padStart(2, '0');
      const metaParts = [];
      if (item.platform) {
        metaParts.push(item.platform);
      }
      if (item.source) {
        metaParts.push(item.source);
      }
      if (metaParts.length === 0) {
        metaParts.push('Lien externe');
      }

      const link = document.createElement('a');
      link.className = 'method-card';
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute(
        'aria-label',
        `${item.title} (${metaParts.join(' · ')}, ouvre dans un nouvel onglet)`
      );

      link.innerHTML = `
        <span class="method-card-icon" aria-hidden="true">
          ${ICONS.play}
        </span>
        <span class="method-card-copy">
          <span class="method-card-title">
            <span class="method-card-num" aria-hidden="true">${numStr}</span>
            <span>${escapeHtml(item.title)}</span>
          </span>
          <span class="method-card-meta">${escapeHtml(metaParts.join(' · '))}</span>
        </span>
        <span class="method-card-ext" aria-hidden="true">${ICONS.external}</span>
      `;

      link.addEventListener('click', () => {
        hapticTap();
      });

      return link;
    };

    const stage = document.createElement('div');
    stage.className = 'methods-stage';

    const hasGroups = items.some((it) => Boolean(it.group));

    if (hasGroups) {
      const grouped = new Map();
      items.forEach((item) => {
        const key = item.group || 'Autres méthodes';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(item);
      });

      grouped.forEach((groupItems, groupTitle) => {
        const groupSection = document.createElement('section');
        groupSection.className = 'methods-group';

        const head = document.createElement('div');
        head.className = 'methods-group-head';
        head.innerHTML = `
          <h4 class="methods-kicker-label">${escapeHtml(groupTitle)}</h4>
          <span class="methods-group-count">${groupItems.length}</span>
        `;

        const list = document.createElement('div');
        list.className = 'methods-list';
        groupItems.forEach((item, idx) => {
          list.appendChild(buildMethodCard(item, idx));
        });

        groupSection.append(head, list);
        stage.appendChild(groupSection);
      });
    } else {
      const head = document.createElement('div');
      head.className = 'methods-section-head';
      head.innerHTML = `<h4 class="methods-kicker-label">Vidéos de méthode</h4>`;
      stage.appendChild(head);

      const list = document.createElement('div');
      list.className = 'methods-list';
      items.forEach((item, idx) => {
        list.appendChild(buildMethodCard(item, idx));
      });
      stage.appendChild(list);
    }

    bodyEl.replaceChildren(stage);
    bodyEl.scrollTop = 0;

    isOpen = true;
    document.body.classList.add('drawer-open');
    overlay.setAttribute('aria-hidden', 'false');
    void dialog.offsetHeight;
    window.requestAnimationFrame(() => {
      if (!isOpen) return;
      overlay.classList.add('is-open');
      if (closeBtn) {
        closeBtn.focus({ preventScroll: true });
      }
    });
  }

  function close({ restoreFocus = true } = {}) {
    if (!overlay || !isOpen) return;
    isOpen = false;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    if (backBtn) {
      backBtn.hidden = true;
    }
    if (
      !document.querySelector(
        '.quiz-overlay.is-open, .fc-overlay.is-open, .cmd-overlay.is-open, .legal-overlay.is-open, #pdf-drawer.is-open'
      )
    ) {
      document.body.classList.remove('drawer-open');
    }

    if (restoreFocus && lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      hapticTap();
      close();
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      hapticTap();
      close();
    });
  }

  if (overlay) {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close();
      }
    });
  }

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}
