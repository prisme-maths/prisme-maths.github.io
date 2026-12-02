/* Notification « Toast » façon pilule flottante (#111111 + coche SVG animée) */

const CHECK_ICON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path class="toast-check-path" d="M5 13l4.2 4.2L19 7.5"></path>
  </svg>
`;

let hideTimer = null;
let removeTimer = null;

function ensureToastRegion() {
  let region = document.getElementById('toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'toast-region';
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    document.body.appendChild(region);
  }
  return region;
}

/**
 * Affiche une pilule toast en bas d'écran pendant `duration` ms (~2,5 s par défaut).
 */
export function showToast(message, { duration = 2500 } = {}) {
  const region = ensureToastRegion();

  window.clearTimeout(hideTimer);
  window.clearTimeout(removeTimer);
  region.replaceChildren();

  const pill = document.createElement('div');
  pill.className = 'toast-pill';

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = CHECK_ICON;

  const text = document.createElement('span');
  text.className = 'toast-text';
  text.textContent = message;

  pill.append(icon, text);
  region.appendChild(pill);

  // Déclenche la transition ressort au frame suivant
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      pill.classList.add('is-visible');
    });
  });

  hideTimer = window.setTimeout(() => {
    pill.classList.remove('is-visible');
    pill.classList.add('is-leaving');
    removeTimer = window.setTimeout(() => {
      if (pill.parentNode === region) {
        pill.remove();
      }
    }, 240);
  }, duration);
}
