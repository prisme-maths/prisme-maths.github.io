/* Calculatrice collège discrète et autonome (6e–4e) — sans eval() ni dépendance externe */

import { hapticTap } from './haptics.js?v=20261205-3';

const MAX_EXPR_LENGTH = 64;
const EPSILON_ZERO = 1e-12;

function isIosSafariBrowser() {
  try {
    const ua = navigator.userAgent || '';
    const isIos =
      /iP(hone|ad|od)/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!isIos) return false;
    const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    return /Safari/i.test(ua) && !isOtherBrowser && !isStandalone;
  } catch {
    return false;
  }
}

/**
 * Formate un résultat numérique à la française (virgule) en éliminant les artefacts flottants JS.
 * Ex. : 0.1 + 0.2 -> "0,3", 1.4² -> "1,96", 10 / 4 -> "2,5".
 */
export function formatResult(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  if (Math.abs(value) < EPSILON_ZERO) {
    return '0';
  }

  // Nettoie les artefacts binaires IEEE-754 (ex. 0.30000000000000004, 1.9599999999999997)
  const snapped = Number(value.toPrecision(12));
  if (!Number.isFinite(snapped)) {
    return null;
  }
  if (Object.is(snapped, -0) || Math.abs(snapped) < EPSILON_ZERO) {
    return '0';
  }

  const absVal = Math.abs(snapped);
  let raw;
  if (absVal >= 1e12 || absVal < 1e-7) {
    raw = snapped.toPrecision(8).replace(/\.?0+(?=e)/, '');
  } else {
    // Arrondi propre à 8 décimales max, sans zéros de fin inutiles
    raw = snapped.toFixed(8).replace(/\.?0+$/, '');
  }

  if (raw === '-0') raw = '0';
  return raw.replace('.', ',');
}

/**
 * Tokenise une expression mathématique et insère les multiplications implicites valides
 * (ex. 2(3+4), 2√9, 2√(9), (2+1)(3+1), 3²(2)).
 */
function tokenize(rawInput) {
  const src = String(rawInput ?? '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-');

  if (!src) {
    return { ok: false, error: 'Expression vide' };
  }

  const rawTokens = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let start = i;
      let dotCount = 0;
      while (i < src.length && ((src[i] >= '0' && src[i] <= '9') || src[i] === '.')) {
        if (src[i] === '.') dotCount += 1;
        i += 1;
      }
      const numStr = src.slice(start, i);
      if (dotCount > 1 || numStr === '.') {
        return { ok: false, error: 'Nombre invalide' };
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) {
        return { ok: false, error: 'Nombre hors limite' };
      }
      rawTokens.push({ type: 'num', value: val });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      rawTokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '²') {
      rawTokens.push({ type: 'sq' });
      i += 1;
      continue;
    }

    if (ch === '√') {
      rawTokens.push({ type: 'sqrt' });
      i += 1;
      continue;
    }

    if (ch === '(') {
      rawTokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      rawTokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }

    return { ok: false, error: `Caractère inconnu : ${ch}` };
  }

  // Insertion des multiplications implicites sûres
  const tokens = [];
  for (let idx = 0; idx < rawTokens.length; idx += 1) {
    const cur = rawTokens[idx];
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevEndsValue = prev.type === 'num' || prev.type === 'rparen' || prev.type === 'sq';
      const curStartsFactor = cur.type === 'lparen' || cur.type === 'sqrt';
      const implicitAfterClose = (prev.type === 'rparen' || prev.type === 'sq') && cur.type === 'num';
      if ((prevEndsValue && curStartsFactor) || implicitAfterClose) {
        tokens.push({ type: 'op', value: '*' });
      }
    }
    tokens.push(cur);
  }

  return { ok: true, tokens };
}

/**
 * Évaluateur mathématique par descente récursive (strictement sans eval ni Function).
 * Grammaire :
 *   Expr    := Term (('+' | '-') Term)*
 *   Term    := Unary (('*' | '/') Unary)*
 *   Unary   := ('+' | '-') Unary | Power
 *   Power   := Prefix ('²' | '^' Unary)*
 *   Prefix  := '√' Unary | Primary
 *   Primary := NUMBER | '(' Expr ')'
 */
export function evaluateExpression(rawInput) {
  const lex = tokenize(rawInput);
  if (!lex.ok) {
    return { ok: false, error: lex.error };
  }

  const { tokens } = lex;
  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }

  function consume() {
    const tok = tokens[pos];
    pos += 1;
    return tok;
  }

  function parseExpr() {
    let left = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      if (op === '/') {
        if (Math.abs(right) < 1e-15) {
          throw new Error('Division par zéro');
        }
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower() {
    let base = parsePrefix();
    while (peek()) {
      if (peek().type === 'sq') {
        consume();
        base = base * base;
      } else if (peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parseUnary();
        base = Math.pow(base, exp);
        if (!Number.isFinite(base)) {
          throw new Error('Résultat non défini');
        }
      } else {
        break;
      }
    }
    return base;
  }

  function parsePrefix() {
    if (peek() && peek().type === 'sqrt') {
      consume();
      const operand = parseUnary();
      if (operand < 0) {
        throw new Error('Racine carrée négative');
      }
      return Math.sqrt(operand);
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) {
      throw new Error('Expression incomplète');
    }
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      if (!peek() || peek().type !== 'rparen') {
        throw new Error('Parenthèse non fermée');
      }
      consume();
      return val;
    }
    throw new Error('Syntaxe invalide');
  }

  try {
    const result = parseExpr();
    if (pos !== tokens.length) {
      return { ok: false, error: 'Syntaxe invalide' };
    }
    const formatted = formatResult(result);
    if (formatted === null) {
      return { ok: false, error: 'Résultat hors limite' };
    }
    return { ok: true, value: Number(formatted.replace(',', '.')), formatted };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erreur' };
  }
}

/* --- Interface tactile & clavier de la calculatrice dans la modale de quiz --- */

const CLOSE_ICON = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  </svg>
`;

const BACKSPACE_ICON = `
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"></path>
    <line x1="18" y1="9" x2="12" y2="15"></line>
    <line x1="12" y1="9" x2="18" y2="15"></line>
  </svg>
`;

const KEY_DEFS = [
  // Ligne 1 : commandes & touches collège
  { id: 'ac', label: 'AC', aria: 'Tout effacer', cls: 'calc-key--util' },
  { id: '(', label: '(', aria: 'Parenthèse ouvrante', cls: 'calc-key--fn' },
  { id: ')', label: ')', aria: 'Parenthèse fermante', cls: 'calc-key--fn' },
  { id: 'sq', label: 'x²', aria: 'Élever au carré', cls: 'calc-key--fn' },
  { id: 'sqrt', label: '√', aria: 'Racine carrée', cls: 'calc-key--fn' },
  // Ligne 2
  { id: '7', label: '7', aria: '7' },
  { id: '8', label: '8', aria: '8' },
  { id: '9', label: '9', aria: '9' },
  { id: 'bs', label: BACKSPACE_ICON, html: true, aria: 'Effacer le dernier caractère', cls: 'calc-key--util' },
  { id: '÷', label: '÷', aria: 'Diviser', cls: 'calc-key--op' },
  // Ligne 3
  { id: '4', label: '4', aria: '4' },
  { id: '5', label: '5', aria: '5' },
  { id: '6', label: '6', aria: '6' },
  { id: '×', label: '×', aria: 'Multiplier', cls: 'calc-key--op' },
  { id: '−', label: '−', aria: 'Soustraire', cls: 'calc-key--op' },
  // Ligne 4
  { id: '1', label: '1', aria: '1' },
  { id: '2', label: '2', aria: '2' },
  { id: '3', label: '3', aria: '3' },
  { id: '+', label: '+', aria: 'Additionner', cls: 'calc-key--op calc-key--tall-plus' },
  { id: '=', label: '=', aria: 'Calculer le résultat', cls: 'calc-key--equals' },
  // Ligne 5
  { id: '0', label: '0', aria: '0', cls: 'calc-key--zero' },
  { id: ',', label: ',', aria: 'Virgule décimale' },
];

const BINARY_OPS = new Set(['+', '−', '×', '÷']);

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

export function createQuizCalculator({ mountEl, onToggle } = {}) {
  if (isIosSafariBrowser()) {
    document.documentElement.classList.add('is-ios-safari');
  }

  let openState = false;
  let expr = '';
  let history = '';
  let justEvaluated = false;
  let hasError = false;

  const panel = document.createElement('section');
  panel.className = 'quiz-calc-panel';
  panel.id = 'quiz-calc-panel';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Calculatrice collège');
  panel.setAttribute('aria-hidden', 'true');
  panel.tabIndex = -1;

  panel.innerHTML = `
    <div class="calc-handle-bar" aria-hidden="true"><span class="calc-handle"></span></div>
    <div class="calc-head">
      <span class="calc-title">Calculatrice</span>
      <button type="button" class="calc-close-btn" aria-label="Fermer la calculatrice (Échap)" title="Fermer (Échap)">
        ${CLOSE_ICON}
      </button>
    </div>
    <div class="calc-screen" aria-live="polite">
      <div class="calc-history" id="calc-history"></div>
      <div class="calc-display" id="calc-display">0</div>
    </div>
    <div class="calc-keypad"></div>
  `;

  const closeBtn = panel.querySelector('.calc-close-btn');
  const historyEl = panel.querySelector('#calc-history');
  const displayEl = panel.querySelector('#calc-display');
  const keypadEl = panel.querySelector('.calc-keypad');

  KEY_DEFS.forEach((def) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `calc-key ${def.cls || ''}`.trim();
    btn.dataset.key = def.id;
    btn.setAttribute('aria-label', def.aria);
    if (def.html) {
      btn.innerHTML = def.label;
    } else {
      btn.textContent = def.label;
    }
    btn.addEventListener('click', () => {
      hapticTap();
      pressKey(def.id);
      btn.blur();
    });
    keypadEl.appendChild(btn);
  });

  if (mountEl) {
    mountEl.appendChild(panel);
  }

  function updateDisplay() {
    historyEl.textContent = history;
    displayEl.textContent = expr || '0';
    displayEl.classList.toggle('is-error', hasError);
    // Défilement fluide à droite pour toujours voir les derniers chiffres saisis
    historyEl.scrollLeft = historyEl.scrollWidth;
    displayEl.scrollLeft = displayEl.scrollWidth;
  }

  function currentNumberSegment() {
    let idx = expr.length - 1;
    while (idx >= 0 && (isDigit(expr[idx]) || expr[idx] === ',')) {
      idx -= 1;
    }
    return expr.slice(idx + 1);
  }

  function lastNonSpaceChar() {
    const trimmed = expr.trimEnd();
    return trimmed ? trimmed[trimmed.length - 1] : '';
  }

  function resetState() {
    expr = '';
    history = '';
    justEvaluated = false;
    hasError = false;
    updateDisplay();
  }

  function pressKey(keyId) {
    if (keyId === 'ac') {
      resetState();
      return;
    }

    if (keyId === 'bs') {
      if (hasError) {
        resetState();
        return;
      }
      if (justEvaluated) {
        history = '';
        justEvaluated = false;
      }
      if (!expr) return;
      // Supprime un opérateur entouré d'espaces d'un seul coup
      if (expr.endsWith(' ')) {
        expr = expr.replace(/\s+[+−×÷]\s+$/, '');
      } else {
        expr = expr.slice(0, -1);
      }
      updateDisplay();
      return;
    }

    if (keyId === '=') {
      if (hasError || !expr.trim()) return;
      const evalRes = evaluateExpression(expr);
      if (evalRes.ok) {
        history = `${expr} =`;
        expr = evalRes.formatted;
        justEvaluated = true;
        hasError = false;
      } else {
        history = expr;
        expr = 'Erreur';
        hasError = true;
        justEvaluated = false;
      }
      updateDisplay();
      return;
    }

    if (hasError) {
      expr = '';
      history = '';
      hasError = false;
      justEvaluated = false;
    }

    // Chiffre 0–9
    if (keyId.length === 1 && isDigit(keyId)) {
      if (justEvaluated) {
        expr = keyId;
        history = '';
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const seg = currentNumberSegment();
      if (seg === '0') {
        expr = expr.slice(0, -1) + keyId;
      } else {
        expr += keyId;
      }
      updateDisplay();
      return;
    }

    // Virgule décimale
    if (keyId === ',') {
      if (justEvaluated) {
        expr = '0,';
        history = '';
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const seg = currentNumberSegment();
      if (seg.includes(',')) return;
      const last = lastNonSpaceChar();
      if (!seg) {
        if (last === ')' || last === '²') return;
        expr += '0,';
      } else {
        expr += ',';
      }
      updateDisplay();
      return;
    }

    // Opérateurs binaires + − × ÷
    if (BINARY_OPS.has(keyId)) {
      if (justEvaluated) {
        history = '';
        justEvaluated = false;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;

      const trimmed = expr.trimEnd();
      if (!trimmed) {
        if (keyId === '−') {
          expr = '−';
          updateDisplay();
        }
        return;
      }

      const last = trimmed[trimmed.length - 1];
      if (last === '(' || last === '√') {
        if (keyId === '−') {
          expr += '−';
          updateDisplay();
        }
        return;
      }

      if (BINARY_OPS.has(last)) {
        // Autorise « × − » ou « ÷ − » pour un nombre négatif, sinon remplace l'opérateur
        if (keyId === '−' && (last === '×' || last === '÷')) {
          expr = `${trimmed} −`;
        } else if (trimmed.length === 1 && last === '−') {
          return;
        } else {
          expr = trimmed.replace(/\s*[+−×÷]$/, '') + ` ${keyId} `;
        }
        updateDisplay();
        return;
      }

      expr = `${trimmed} ${keyId} `;
      updateDisplay();
      return;
    }

    // Carré x²
    if (keyId === 'sq') {
      if (justEvaluated) {
        history = '';
        justEvaluated = false;
        if (expr.startsWith('-') || expr.startsWith('−')) {
          expr = `(${expr})²`;
        } else {
          expr += '²';
        }
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const last = lastNonSpaceChar();
      if (isDigit(last) || last === ')' || last === '²') {
        expr = `${expr.trimEnd()}²`;
        updateDisplay();
      }
      return;
    }

    // Racine carrée √
    if (keyId === 'sqrt') {
      if (justEvaluated) {
        expr = '√';
        history = '';
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      expr += '√';
      updateDisplay();
      return;
    }

    // Parenthèses ( et )
    if (keyId === '(' || keyId === ')') {
      if (justEvaluated) {
        if (keyId === '(') {
          expr = '(';
          history = '';
          justEvaluated = false;
          updateDisplay();
        }
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      expr += keyId;
      updateDisplay();
    }
  }

  function onGlobalKeyDown(event) {
    if (!openState) return;

    // Échap ferme toujours la calculatrice en priorité (sans fermer le quiz)
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      close();
      return;
    }

    // Si l'élève a volontairement cliqué dans le champ de réponse numérique, on laisse la saisie passer
    const active = document.activeElement;
    if (active && active.id === 'quiz-numeric-input') {
      return;
    }

    let mapped = null;
    if (event.key.length === 1 && isDigit(event.key)) {
      mapped = event.key;
    } else if (event.key === '.' || event.key === ',') {
      mapped = ',';
    } else if (event.key === '+') {
      mapped = '+';
    } else if (event.key === '-') {
      mapped = '−';
    } else if (event.key === '*' || event.key === 'x' || event.key === 'X') {
      mapped = '×';
    } else if (event.key === '/') {
      mapped = '÷';
    } else if (event.key === '(' || event.key === ')') {
      mapped = event.key;
    } else if (event.key === '²' || event.key === '^') {
      mapped = 'sq';
    } else if (event.key === 'r' || event.key === 'R') {
      mapped = 'sqrt';
    } else if (event.key === 'Backspace') {
      mapped = 'bs';
    } else if (event.key === 'Delete') {
      mapped = 'ac';
    } else if (event.key === 'Enter' || event.key === '=') {
      mapped = '=';
    }

    if (mapped) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      pressKey(mapped);
    }
  }

  function open() {
    if (openState) return;
    openState = true;
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    document.addEventListener('keydown', onGlobalKeyDown, true);
    if (typeof onToggle === 'function') {
      onToggle(true);
    }
    // Sur ordinateur, place le focus sur la calculatrice pour saisir immédiatement au clavier
    if (window.matchMedia('(min-width: 768px)').matches) {
      panel.focus({ preventScroll: true });
    }
  }

  function close() {
    if (!openState) return;
    openState = false;
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onGlobalKeyDown, true);
    if (typeof onToggle === 'function') {
      onToggle(false);
    }
  }

  function toggle() {
    if (openState) {
      close();
    } else {
      open();
    }
  }

  closeBtn.addEventListener('click', () => {
    hapticTap();
    close();
  });

  updateDisplay();

  return {
    open,
    close,
    toggle,
    reset: resetState,
    isOpen: () => openState,
    getOccupiedBottomHeight: () => {
      const rect = panel.getBoundingClientRect();
      if (!rect || rect.height <= 0) return 340;
      const fromBottom = window.innerHeight - rect.top;
      return Math.max(rect.height, fromBottom > 0 ? fromBottom : rect.height);
    },
    el: panel,
  };
}
