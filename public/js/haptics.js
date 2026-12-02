/* Retour haptique progressif mobile (Android Vibration API + astuce iOS Safari switch) */

let iosSwitchLabel = null;
let iosSwitchReady = false;

function isIosTouchDevice() {
  try {
    const ua = navigator.userAgent || '';
    if (/iP(hone|ad|od)/i.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  } catch {
    return false;
  }
}

function ensureIosHapticSwitch() {
  if (iosSwitchReady) return iosSwitchLabel;
  iosSwitchReady = true;

  try {
    if (!document.body) return null;
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText =
      'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;margin:0;padding:0;';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = 'prisme-haptic-switch';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;margin:0;';

    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';

    host.append(input, label);
    document.body.appendChild(host);
    iosSwitchLabel = label;
    return iosSwitchLabel;
  } catch {
    return null;
  }
}

function triggerIosSwitchPulse() {
  try {
    const label = ensureIosHapticSwitch();
    if (!label) return;
    const prevFocus = document.activeElement;
    label.click();
    if (
      prevFocus &&
      prevFocus !== document.body &&
      document.activeElement &&
      document.activeElement.id === 'prisme-haptic-switch' &&
      typeof prevFocus.focus === 'function'
    ) {
      prevFocus.focus({ preventScroll: true });
    }
  } catch {
    // Silencieux en cas d'incompatibilité
  }
}

function vibrate(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return true;
    }
  } catch {
    // Silencieux si bloqué ou non supporté
  }
  return false;
}

/**
 * Impulsion tactile courte et sèche (navigation, filtre, copie, recherche).
 */
export function hapticTap() {
  try {
    if (vibrate(10)) return;
    if (isIosTouchDevice()) {
      triggerIosSwitchPulse();
    }
  } catch {
    // Silencieux
  }
}

/**
 * Motif subtil pour une bonne réponse dans le quiz.
 */
export function hapticSuccess() {
  try {
    if (vibrate([10, 42, 16])) return;
    if (isIosTouchDevice()) {
      triggerIosSwitchPulse();
    }
  } catch {
    // Silencieux
  }
}

/**
 * Motif distinct et discret pour une erreur dans le quiz.
 */
export function hapticError() {
  try {
    if (vibrate([22, 38, 22])) return;
    if (isIosTouchDevice()) {
      triggerIosSwitchPulse();
    }
  } catch {
    // Silencieux
  }
}
