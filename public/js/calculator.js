/* Calculatrice scientifique collège (6e–3e) — double disposition Casio / TI, 100 % JS natif, zéro eval() */

import { hapticTap } from './haptics.js?v=20261206-1';

const MAX_EXPR_LENGTH = 96;
const MAX_HISTORY = 20;
const EPSILON_ZERO = 1e-12;
const MAX_RATIONAL_DEN = 1_000_000n;
const MAX_RATIONAL_NUM = 1_000_000_000_000n;
const MODEL_STORAGE_KEY = 'prisme_calc_model';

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

function readStoredModel() {
  try {
    const raw = window.localStorage.getItem(MODEL_STORAGE_KEY);
    return raw === 'ti' ? 'ti' : 'casio';
  } catch {
    return 'casio';
  }
}

function writeStoredModel(model) {
  try {
    window.localStorage.setItem(MODEL_STORAGE_KEY, model);
  } catch {
    // Stockage local indisponible
  }
}

/* ============================================================================
 * 1. ARITHMÉTIQUE RATIONNELLE EXACTE (BigInt) & FORMATAGE FRANÇAIS
 * ============================================================================ */

function bigAbs(n) {
  return n < 0n ? -n : n;
}

function bigGcd(a, b) {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function makeRat(n, d = 1n) {
  if (d === 0n) return null;
  if (n === 0n) return { n: 0n, d: 1n };
  let num = n;
  let den = d;
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = bigGcd(num, den);
  num /= g;
  den /= g;
  if (bigAbs(num) > MAX_RATIONAL_NUM || den > MAX_RATIONAL_DEN) {
    return null;
  }
  return { n: num, d: den };
}

function ratFromDecimalString(str) {
  const clean = str.replace(',', '.');
  const dotIdx = clean.indexOf('.');
  if (dotIdx === -1) {
    try {
      return makeRat(BigInt(clean), 1n);
    } catch {
      return null;
    }
  }
  const intPart = clean.slice(0, dotIdx) || '0';
  const fracPart = clean.slice(dotIdx + 1);
  if (fracPart.length > 12) return null;
  try {
    const den = 10n ** BigInt(fracPart.length);
    const num = BigInt(intPart + fracPart);
    return makeRat(num, den);
  } catch {
    return null;
  }
}

function ratAdd(a, b) {
  if (!a || !b) return null;
  return makeRat(a.n * b.d + b.n * a.d, a.d * b.d);
}

function ratSub(a, b) {
  if (!a || !b) return null;
  return makeRat(a.n * b.d - b.n * a.d, a.d * b.d);
}

function ratMul(a, b) {
  if (!a || !b) return null;
  return makeRat(a.n * b.n, a.d * b.d);
}

function ratDiv(a, b) {
  if (!a || !b || b.n === 0n) return null;
  return makeRat(a.n * b.d, a.d * b.n);
}

function ratNeg(a) {
  if (!a) return null;
  return { n: -a.n, d: a.d };
}

function ratPowInt(a, expInt) {
  if (!a || !Number.isInteger(expInt) || Math.abs(expInt) > 30) return null;
  if (expInt === 0) return { n: 1n, d: 1n };
  const neg = expInt < 0;
  const k = BigInt(Math.abs(expInt));
  const baseN = neg ? a.d : a.n;
  const baseD = neg ? a.n : a.d;
  if (baseD === 0n) return null;
  try {
    return makeRat(baseN ** k, baseD ** k);
  } catch {
    return null;
  }
}

function bigIsqrt(n) {
  if (n < 0n) return null;
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x * x === n ? x : null;
}

function ratSqrt(a) {
  if (!a || a.n < 0n) return null;
  const sn = bigIsqrt(a.n);
  const sd = bigIsqrt(a.d);
  if (sn === null || sd === null) return null;
  return makeRat(sn, sd);
}

function ratToNumber(r) {
  return Number(r.n) / Number(r.d);
}

/**
 * Retourne l'écriture décimale exacte d'un rationnel si son dénominateur n'a que 2 et 5
 * comme facteurs premiers (et au plus 10 décimales), sinon null.
 */
function ratToExactDecimalString(r) {
  if (!r) return null;
  if (r.d === 1n) return r.n.toString();

  let temp = r.d;
  let twos = 0;
  let fives = 0;
  while (temp % 2n === 0n) {
    temp /= 2n;
    twos += 1;
  }
  while (temp % 5n === 0n) {
    temp /= 5n;
    fives += 1;
  }
  if (temp !== 1n) return null;

  const places = Math.max(twos, fives);
  if (places > 10) return null;

  const sign = r.n < 0n ? '-' : '';
  const scale2 = places - twos;
  const scale5 = places - fives;
  const scaled = bigAbs(r.n) * (2n ** BigInt(scale2)) * (5n ** BigInt(scale5));
  const digits = scaled.toString().padStart(places + 1, '0');
  const intPart = digits.slice(0, digits.length - places);
  const fracPart = digits.slice(digits.length - places).replace(/0+$/, '');
  return fracPart ? `${sign}${intPart},${fracPart}` : `${sign}${intPart}`;
}

function formatFraction(r) {
  if (!r) return null;
  if (r.d === 1n) return r.n.toString();
  return `${r.n.toString()}/${r.d.toString()}`;
}

/**
 * Formate un nombre flottant à la française (virgule), jusqu'à 10 chiffres significatifs,
 * sans zéros de fin ni artefacts IEEE-754 (ex. 0.1+0.2 -> "0,3", cos(90) -> "0").
 */
export function formatResult(value, exactRat = null) {
  if (exactRat) {
    const exactDec = ratToExactDecimalString(exactRat);
    if (exactDec !== null) return exactDec;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  if (Math.abs(value) < EPSILON_ZERO) {
    return '0';
  }

  const snapped = Number(value.toPrecision(10));
  if (!Number.isFinite(snapped)) {
    return null;
  }
  if (Object.is(snapped, -0) || Math.abs(snapped) < EPSILON_ZERO) {
    return '0';
  }

  const absVal = Math.abs(snapped);
  let raw;
  if (absVal >= 1e10 || absVal < 1e-6) {
    raw = snapped.toPrecision(10).replace(/\.?0+(?=e)/, '').replace('e+', '×10^').replace('e', '×10^');
  } else {
    const intDigits = absVal >= 1 ? Math.floor(Math.log10(absVal)) + 1 : 0;
    const decPlaces = Math.max(0, 10 - intDigits);
    raw = snapped.toFixed(decPlaces).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
  }

  if (raw === '-0') raw = '0';
  return raw.replace('.', ',');
}

/* ============================================================================
 * 2. TRIGONOMÉTRIE EN DEGRÉS (VALEURS REMARQUABLES EXACTES)
 * ============================================================================ */

function makeVal(value, exact = null) {
  if (exact) {
    return { value: ratToNumber(exact), exact };
  }
  return { value, exact: null };
}

function normDeg360(deg) {
  let d = deg % 360;
  if (d < 0) d += 360;
  if (Math.abs(d - 360) < 1e-11 || Math.abs(d) < 1e-11) return 0;
  return d;
}

function nearDeg(d, target) {
  return Math.abs(d - target) < 1e-10;
}

function evalCosDeg(arg) {
  const d = normDeg360(arg.value);
  if (nearDeg(d, 0)) return makeVal(1, makeRat(1n, 1n));
  if (nearDeg(d, 180)) return makeVal(-1, makeRat(-1n, 1n));
  if (nearDeg(d, 90) || nearDeg(d, 270)) return makeVal(0, makeRat(0n, 1n));
  if (nearDeg(d, 60) || nearDeg(d, 300)) return makeVal(0.5, makeRat(1n, 2n));
  if (nearDeg(d, 120) || nearDeg(d, 240)) return makeVal(-0.5, makeRat(-1n, 2n));
  const val = Math.cos((d * Math.PI) / 180);
  return makeVal(Math.abs(val) < EPSILON_ZERO ? 0 : val, null);
}

function evalSinDeg(arg) {
  const d = normDeg360(arg.value);
  if (nearDeg(d, 0) || nearDeg(d, 180)) return makeVal(0, makeRat(0n, 1n));
  if (nearDeg(d, 90)) return makeVal(1, makeRat(1n, 1n));
  if (nearDeg(d, 270)) return makeVal(-1, makeRat(-1n, 1n));
  if (nearDeg(d, 30) || nearDeg(d, 150)) return makeVal(0.5, makeRat(1n, 2n));
  if (nearDeg(d, 210) || nearDeg(d, 330)) return makeVal(-0.5, makeRat(-1n, 2n));
  const val = Math.sin((d * Math.PI) / 180);
  return makeVal(Math.abs(val) < EPSILON_ZERO ? 0 : val, null);
}

function evalTanDeg(arg) {
  const d = normDeg360(arg.value);
  if (nearDeg(d, 90) || nearDeg(d, 270)) {
    throw new Error('Domaine invalide');
  }
  if (nearDeg(d, 0) || nearDeg(d, 180)) return makeVal(0, makeRat(0n, 1n));
  if (nearDeg(d, 45) || nearDeg(d, 225)) return makeVal(1, makeRat(1n, 1n));
  if (nearDeg(d, 135) || nearDeg(d, 315)) return makeVal(-1, makeRat(-1n, 1n));
  const val = Math.tan((d * Math.PI) / 180);
  return makeVal(Math.abs(val) < EPSILON_ZERO ? 0 : val, null);
}

function snapInverseDeg(rad) {
  const deg = (rad * 180) / Math.PI;
  const roundedInt = Math.round(deg);
  if (Math.abs(deg - roundedInt) < 1e-10) {
    return makeVal(roundedInt, makeRat(BigInt(roundedInt), 1n));
  }
  return makeVal(deg, null);
}

function evalArccosDeg(arg) {
  let x = arg.value;
  if (x < -1 - 1e-11 || x > 1 + 1e-11) {
    throw new Error('Domaine invalide');
  }
  x = Math.max(-1, Math.min(1, x));
  return snapInverseDeg(Math.acos(x));
}

function evalArcsinDeg(arg) {
  let x = arg.value;
  if (x < -1 - 1e-11 || x > 1 + 1e-11) {
    throw new Error('Domaine invalide');
  }
  x = Math.max(-1, Math.min(1, x));
  return snapInverseDeg(Math.asin(x));
}

function evalArctanDeg(arg) {
  return snapInverseDeg(Math.atan(arg.value));
}

/* ============================================================================
 * 3. LEXER & PARSEUR PAR DESCENTE RÉCURSIVE (ZÉRO eval(), ZÉRO Function())
 * ============================================================================ */

const FUNC_MAP = {
  arccos: 'arccos',
  acos: 'arccos',
  arcsin: 'arcsin',
  asin: 'arcsin',
  arctan: 'arctan',
  atan: 'arctan',
  cos: 'cos',
  sin: 'sin',
  tan: 'tan',
};

const SCI10_SENTINEL = '\uE000';

function tokenize(rawInput) {
  const src = String(rawInput ?? '')
    .replace(/(\S)×10\^/g, `$1${SCI10_SENTINEL}`)
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[×·]/g, '*')
    .replace(/[−–]/g, '-');

  if (!src) {
    return { ok: false, error: 'Erreur de syntaxe' };
  }

  const rawTokens = [];
  let hasFractionSlash = false;
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    // Nombre décimal ou entier
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      const start = i;
      let dotCount = 0;
      while (i < src.length && ((src[i] >= '0' && src[i] <= '9') || src[i] === '.')) {
        if (src[i] === '.') dotCount += 1;
        i += 1;
      }
      const numStr = src.slice(start, i);
      if (dotCount > 1 || numStr === '.') {
        return { ok: false, error: 'Erreur de syntaxe' };
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) {
        return { ok: false, error: 'Résultat hors limite' };
      }
      rawTokens.push({ type: 'num', value: val, exact: ratFromDecimalString(numStr) });
      continue;
    }

    // Constante π
    if (ch === 'π') {
      rawTokens.push({ type: 'const', name: 'pi' });
      i += 1;
      continue;
    }

    // Identifiants : Rép, pi, cos, sin, tan, arccos, arcsin, arctan
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === 'é' || ch === 'É') {
      const start = i;
      while (
        i < src.length &&
        ((src[i] >= 'a' && src[i] <= 'z') ||
          (src[i] >= 'A' && src[i] <= 'Z') ||
          src[i] === 'é' ||
          src[i] === 'É')
      ) {
        i += 1;
      }
      const word = src.slice(start, i).toLowerCase();
      if (word === 'rép' || word === 'rep' || word === 'ans') {
        rawTokens.push({ type: 'ans' });
        continue;
      }
      if (word === 'pi') {
        rawTokens.push({ type: 'const', name: 'pi' });
        continue;
      }
      // Accepte aussi sin⁻¹, cos⁻¹, tan⁻¹ suivis de ⁻¹
      if ((word === 'sin' || word === 'cos' || word === 'tan') && src.slice(i, i + 2) === '⁻¹') {
        rawTokens.push({ type: 'func', name: `arc${word}` });
        i += 2;
        continue;
      }
      if (FUNC_MAP[word]) {
        rawTokens.push({ type: 'func', name: FUNC_MAP[word] });
        continue;
      }
      return { ok: false, error: 'Erreur de syntaxe' };
    }

    // Notation scientifique serrée ×10^ (priorité plus forte que × et ÷)
    if (ch === SCI10_SENTINEL) {
      rawTokens.push({ type: 'sci10' });
      i += 1;
      continue;
    }

    // Division euclidienne ⊢
    if (ch === '⊢') {
      rawTokens.push({ type: 'euclid' });
      i += 1;
      continue;
    }

    // Pourcentage % (postfixe : divise par 100)
    if (ch === '%') {
      rawTokens.push({ type: 'pct' });
      i += 1;
      continue;
    }

    // Fraction / ou division ÷
    if (ch === '/') {
      hasFractionSlash = true;
      rawTokens.push({ type: 'op', value: '/' });
      i += 1;
      continue;
    }

    if (ch === '÷') {
      rawTokens.push({ type: 'op', value: '÷' });
      i += 1;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '^') {
      rawTokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '²') {
      rawTokens.push({ type: 'sq' });
      i += 1;
      continue;
    }

    if (ch === '³') {
      rawTokens.push({ type: 'cube' });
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

    return { ok: false, error: 'Erreur de syntaxe' };
  }

  // Insertion automatique des multiplications implicites sûres :
  // 2π, 3(4+5), (2+3)(4+1), 2√(9), 2Rép, 3cos(60), 25%(80)
  const tokens = [];
  for (let idx = 0; idx < rawTokens.length; idx += 1) {
    const cur = rawTokens[idx];
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevEndsAtom =
        prev.type === 'num' ||
        prev.type === 'const' ||
        prev.type === 'ans' ||
        prev.type === 'rparen' ||
        prev.type === 'sq' ||
        prev.type === 'cube' ||
        prev.type === 'pct';
      const curStartsFactor =
        cur.type === 'lparen' ||
        cur.type === 'sqrt' ||
        cur.type === 'func' ||
        cur.type === 'const' ||
        cur.type === 'ans';
      const implicitBeforeNum =
        (prev.type === 'rparen' ||
          prev.type === 'sq' ||
          prev.type === 'cube' ||
          prev.type === 'pct' ||
          prev.type === 'const' ||
          prev.type === 'ans') &&
        cur.type === 'num';

      if ((prevEndsAtom && curStartsFactor) || implicitBeforeNum) {
        tokens.push({ type: 'op', value: '*' });
      }
    }
    tokens.push(cur);
  }

  return { ok: true, tokens, hasFractionSlash };
}

function autoCloseParens(exprStr) {
  let depth = 0;
  for (let i = 0; i < exprStr.length; i += 1) {
    if (exprStr[i] === '(') depth += 1;
    else if (exprStr[i] === ')') depth -= 1;
    if (depth < 0) return exprStr;
  }
  return depth > 0 ? exprStr + ')'.repeat(depth) : exprStr;
}

export function evaluateExpression(rawInput, { lastAnswer = null } = {}) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Erreur de syntaxe' };
  }

  const normalizedExpr = autoCloseParens(trimmed);
  const lex = tokenize(normalizedExpr);
  if (!lex.ok) {
    return { ok: false, error: lex.error };
  }

  const { tokens, hasFractionSlash } = lex;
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
      if (op === '+') {
        const ex = ratAdd(left.exact, right.exact);
        left = ex ? makeVal(ratToNumber(ex), ex) : makeVal(left.value + right.value, null);
      } else {
        const ex = ratSub(left.exact, right.exact);
        left = ex ? makeVal(ratToNumber(ex), ex) : makeVal(left.value - right.value, null);
      }
    }
    return left;
  }

  const RAT_10 = makeRat(10n, 1n);

  function parseTerm() {
    let left = parseSci();
    while (
      peek() &&
      peek().type === 'op' &&
      (peek().value === '*' || peek().value === '/' || peek().value === '÷')
    ) {
      const op = consume().value;
      const right = parseSci();
      if (op === '*') {
        const ex = ratMul(left.exact, right.exact);
        left = ex ? makeVal(ratToNumber(ex), ex) : makeVal(left.value * right.value, null);
      } else {
        const isZero = right.exact ? right.exact.n === 0n : Math.abs(right.value) < 1e-15;
        if (isZero) {
          throw new Error('Division par 0');
        }
        const ex = ratDiv(left.exact, right.exact);
        left = ex ? makeVal(ratToNumber(ex), ex) : makeVal(left.value / right.value, null);
      }
    }
    return left;
  }

  // Notation scientifique ×10^ (liée plus fortement que × et ÷ : 1×10^6 ÷ 2×10^3 = 500)
  function parseSci() {
    let left = parseUnary();
    while (peek() && peek().type === 'sci10') {
      consume();
      const exp = parseUnary();
      const expIsInt =
        (exp.exact && exp.exact.d === 1n) || Math.abs(exp.value - Math.round(exp.value)) < 1e-12;
      const expInt = Math.round(exp.value);

      let powVal = null;
      if (expIsInt) {
        const exPow = ratPowInt(RAT_10, expInt);
        if (exPow) {
          powVal = makeVal(ratToNumber(exPow), exPow);
        }
      }
      if (!powVal) {
        const res = Math.pow(10, exp.value);
        if (!Number.isFinite(res)) {
          throw new Error('Résultat hors limite');
        }
        powVal = makeVal(res, null);
      }

      const ex = ratMul(left.exact, powVal.exact);
      if (ex) {
        left = makeVal(ratToNumber(ex), ex);
      } else {
        const prod = left.value * powVal.value;
        if (!Number.isFinite(prod)) {
          throw new Error('Résultat hors limite');
        }
        left = makeVal(prod, null);
      }
    }
    return left;
  }

  // Priorité stricte : -3² = -(3²) = -9, tandis que (-3)² = 9
  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      if (op === '-') {
        return val.exact ? makeVal(-val.value, ratNeg(val.exact)) : makeVal(-val.value, null);
      }
      return val;
    }
    return parsePower();
  }

  function parsePower() {
    let base = parsePostfix();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      const exp = parseUnary();
      const expIsInt =
        (exp.exact && exp.exact.d === 1n) || Math.abs(exp.value - Math.round(exp.value)) < 1e-12;
      const expInt = Math.round(exp.value);

      if (Math.abs(base.value) < 1e-15 && exp.value < 0) {
        throw new Error('Division par 0');
      }
      if (base.value < 0 && !expIsInt) {
        throw new Error('Domaine invalide');
      }

      if (base.exact && expIsInt) {
        const ex = ratPowInt(base.exact, expInt);
        if (ex) {
          return makeVal(ratToNumber(ex), ex);
        }
      }

      const res = Math.pow(base.value, exp.value);
      if (!Number.isFinite(res)) {
        throw new Error('Résultat hors limite');
      }
      base = makeVal(res, null);
    }
    return base;
  }

  const RAT_100 = makeRat(100n, 1n);

  function parsePostfix() {
    let base = parsePrefix();
    while (peek() && (peek().type === 'sq' || peek().type === 'cube' || peek().type === 'pct')) {
      const t = consume().type;
      if (t === 'sq') {
        const ex = ratMul(base.exact, base.exact);
        if (ex) {
          base = makeVal(ratToNumber(ex), ex);
        } else {
          const sq = base.value * base.value;
          if (!Number.isFinite(sq)) {
            throw new Error('Résultat hors limite');
          }
          base = makeVal(sq, null);
        }
      } else if (t === 'cube') {
        const ex = ratPowInt(base.exact, 3);
        if (ex) {
          base = makeVal(ratToNumber(ex), ex);
        } else {
          const cu = base.value * base.value * base.value;
          if (!Number.isFinite(cu)) {
            throw new Error('Résultat hors limite');
          }
          base = makeVal(cu, null);
        }
      } else {
        // Pourcentage % : divise exactement par 100
        const ex = ratDiv(base.exact, RAT_100);
        base = ex ? makeVal(ratToNumber(ex), ex) : makeVal(base.value / 100, null);
      }
    }
    return base;
  }

  function parsePrefix() {
    const tok = peek();
    if (!tok) {
      throw new Error('Erreur de syntaxe');
    }

    if (tok.type === 'sqrt') {
      consume();
      const operand = parsePrimaryOrUnaryForPrefix();
      if (operand.value < -1e-14) {
        throw new Error('Domaine invalide');
      }
      const safeVal = operand.value < 0 ? 0 : operand.value;
      const ex = operand.exact ? ratSqrt(operand.exact) : null;
      return ex ? makeVal(ratToNumber(ex), ex) : makeVal(Math.sqrt(safeVal), null);
    }

    if (tok.type === 'func') {
      const fn = consume().name;
      const operand = parsePrimaryOrUnaryForPrefix();
      switch (fn) {
        case 'cos':
          return evalCosDeg(operand);
        case 'sin':
          return evalSinDeg(operand);
        case 'tan':
          return evalTanDeg(operand);
        case 'arccos':
          return evalArccosDeg(operand);
        case 'arcsin':
          return evalArcsinDeg(operand);
        case 'arctan':
          return evalArctanDeg(operand);
        default:
          throw new Error('Erreur de syntaxe');
      }
    }

    return parsePrimary();
  }

  function parsePrimaryOrUnaryForPrefix() {
    if (peek() && peek().type === 'lparen') {
      return parsePrimary();
    }
    return parseUnary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) {
      throw new Error('Erreur de syntaxe');
    }
    if (tok.type === 'num') {
      consume();
      return makeVal(tok.value, tok.exact);
    }
    if (tok.type === 'const' && tok.name === 'pi') {
      consume();
      return makeVal(Math.PI, null);
    }
    if (tok.type === 'ans') {
      consume();
      if (!lastAnswer) {
        return makeVal(0, makeRat(0n, 1n));
      }
      return makeVal(lastAnswer.value, lastAnswer.exact || null);
    }
    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      if (!peek() || peek().type !== 'rparen') {
        throw new Error('Erreur de syntaxe');
      }
      consume();
      return val;
    }
    throw new Error('Erreur de syntaxe');
  }

  try {
    const first = parseExpr();

    // Division euclidienne : a ⊢ b (entiers naturels uniquement, b > 0)
    if (peek() && peek().type === 'euclid') {
      consume();
      const second = parseExpr();
      if (pos !== tokens.length) {
        return { ok: false, error: 'Erreur de syntaxe' };
      }

      const isFirstInt =
        (first.exact && first.exact.d === 1n) || Math.abs(first.value - Math.round(first.value)) < 1e-12;
      const isSecondInt =
        (second.exact && second.exact.d === 1n) || Math.abs(second.value - Math.round(second.value)) < 1e-12;

      if (!isFirstInt || !isSecondInt) {
        return { ok: false, error: 'Domaine invalide' };
      }

      const a = Math.round(first.value);
      const b = Math.round(second.value);
      if (b === 0) {
        return { ok: false, error: 'Division par 0' };
      }
      if (a < 0 || b < 0 || !Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
        return { ok: false, error: 'Domaine invalide' };
      }

      const q = Math.floor(a / b);
      const r = a % b;
      return {
        ok: true,
        kind: 'euclid',
        quotient: q,
        remainder: r,
        value: q,
        exact: makeRat(BigInt(q), 1n),
        formatted: `Q = ${q} ; R = ${r}`,
        decimalFormatted: `Q = ${q} ; R = ${r}`,
        fractionFormatted: null,
        defaultMode: 'decimal',
        normalizedExpr,
      };
    }

    if (pos !== tokens.length) {
      return { ok: false, error: 'Erreur de syntaxe' };
    }

    if (!Number.isFinite(first.value)) {
      return { ok: false, error: 'Résultat hors limite' };
    }

    const decimalFormatted = formatResult(first.value, first.exact);
    if (decimalFormatted === null) {
      return { ok: false, error: 'Résultat hors limite' };
    }

    const exactDec = first.exact ? ratToExactDecimalString(first.exact) : null;
    const isProperFraction = Boolean(first.exact && first.exact.d > 1n);
    const fractionFormatted = isProperFraction ? formatFraction(first.exact) : null;

    const preferFraction =
      isProperFraction &&
      (hasFractionSlash || (exactDec === null && first.exact.d <= 10_000n));

    const defaultMode = preferFraction ? 'fraction' : 'decimal';
    const formatted = defaultMode === 'fraction' ? fractionFormatted : decimalFormatted;

    return {
      ok: true,
      kind: 'number',
      value: first.value,
      exact: first.exact,
      decimalFormatted,
      fractionFormatted,
      defaultMode,
      formatted,
      normalizedExpr,
    };
  } catch (err) {
    const msg = err?.message || 'Erreur de syntaxe';
    if (
      msg === 'Division par 0' ||
      msg === 'Domaine invalide' ||
      msg === 'Erreur de syntaxe' ||
      msg === 'Résultat hors limite'
    ) {
      return { ok: false, error: msg };
    }
    return { ok: false, error: 'Erreur de syntaxe' };
  }
}

/* ============================================================================
 * 4. DISPOSITIONS FIDÈLES CASIO (fx-92+ Collège) & TI (TI-Collège Plus)
 * ============================================================================ */

const CLOSE_ICON = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  </svg>
`;

const GRIP_ICON = `
  <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="4" r="1.25"></circle>
    <circle cx="11" cy="4" r="1.25"></circle>
    <circle cx="5" cy="8" r="1.25"></circle>
    <circle cx="11" cy="8" r="1.25"></circle>
    <circle cx="5" cy="12" r="1.25"></circle>
    <circle cx="11" cy="12" r="1.25"></circle>
  </svg>
`;

const BACKSPACE_ICON = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"></path>
    <line x1="18" y1="9" x2="12" y2="15"></line>
    <line x1="12" y1="9" x2="18" y2="15"></line>
  </svg>
`;

const TRASH_ICON = `
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
    <path d="M10 11v6"></path>
    <path d="M14 11v6"></path>
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
  </svg>
`;

const CHEVRON_ICON = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6"></path>
  </svg>
`;

const FRAC_CASIO_HTML = `<span class="calc-frac-glyph" aria-hidden="true"><span>□</span><span>□</span></span>`;
const FRAC_TI_HTML = `<span class="calc-frac-glyph calc-frac-glyph--ti" aria-hidden="true"><span>n</span><span>d</span></span>`;
const TI_ARROWS_HTML = `
  <svg class="calc-ti-arrows" viewBox="0 0 30 12" width="24" height="10" fill="currentColor" aria-hidden="true">
    <polygon points="10,1.5 2,6 10,10.5"></polygon>
    <polygon points="20,1.5 28,6 20,10.5"></polygon>
  </svg>
`;

// --- Style Casio (inspiré fx-92+ Collège) : 2 lignes × 6 cols + 4 lignes × 5 cols ---
const CASIO_SCI_KEYS = [
  // Ligne 1 (6 colonnes)
  { id: '2nde', label: 'SECONDE', aria: 'Activer les fonctions secondaires', cls: 'calc-key--shift calc-key--casio-shift' },
  { id: 'frac', label: FRAC_CASIO_HTML, html: true, aria: 'Fraction', cls: 'calc-key--sci' },
  { id: 'sqrt', label: '√', aria: 'Racine carrée', cls: 'calc-key--sci' },
  { id: 'pow', label: 'xʸ', aria: 'Puissance', cls: 'calc-key--sci' },
  { id: 'sq', label: 'x²', aria: 'Élever au carré', cls: 'calc-key--sci' },
  { id: 'ans', label: 'Rép', aria: 'Dernier résultat', cls: 'calc-key--sci' },
  // Ligne 2 (6 colonnes)
  { id: 'neg', label: '(-)', aria: 'Signe négatif', cls: 'calc-key--sci' },
  { id: 'sin', label: 'sin', shiftId: 'arcsin', shiftLabel: 'sin⁻¹', aria: 'Sinus (SECONDE : arcsin)', cls: 'calc-key--sci' },
  { id: 'cos', label: 'cos', shiftId: 'arccos', shiftLabel: 'cos⁻¹', aria: 'Cosinus (SECONDE : arccos)', cls: 'calc-key--sci' },
  { id: 'tan', label: 'tan', shiftId: 'arctan', shiftLabel: 'tan⁻¹', aria: 'Tangente (SECONDE : arctan)', cls: 'calc-key--sci' },
  { id: '(', label: '(', aria: 'Parenthèse ouvrante', cls: 'calc-key--sci' },
  { id: ')', label: ')', aria: 'Parenthèse fermante', cls: 'calc-key--sci' },
];

const CASIO_MAIN_KEYS = [
  // Ligne 3 (5 colonnes)
  { id: '7', label: '7', shiftId: 'pi', shiftLabel: 'π', aria: '7 (SECONDE : π)', cls: 'calc-key--num' },
  { id: '8', label: '8', aria: '8', cls: 'calc-key--num' },
  { id: '9', label: '9', aria: '9', cls: 'calc-key--num' },
  { id: 'bs', label: BACKSPACE_ICON, html: true, aria: 'Effacer le dernier caractère', cls: 'calc-key--util' },
  { id: 'ac', label: 'AC', shiftId: 'clear-hist', shiftLabel: 'Hist.', aria: 'Effacer la ligne (SECONDE ou double-clic : vider l’historique)', cls: 'calc-key--util calc-key--ac' },
  // Ligne 4
  { id: '4', label: '4', aria: '4', cls: 'calc-key--num' },
  { id: '5', label: '5', aria: '5', cls: 'calc-key--num' },
  { id: '6', label: '6', aria: '6', cls: 'calc-key--num' },
  { id: '×', label: '×', shiftId: 'ans', shiftLabel: 'Rép', aria: 'Multiplier (SECONDE : Rép)', cls: 'calc-key--op' },
  { id: '÷', label: '÷', shiftId: 'euclid', shiftLabel: '⊢', aria: 'Diviser (SECONDE : division euclidienne)', cls: 'calc-key--op' },
  // Ligne 5
  { id: '1', label: '1', aria: '1', cls: 'calc-key--num' },
  { id: '2', label: '2', aria: '2', cls: 'calc-key--num' },
  { id: '3', label: '3', aria: '3', cls: 'calc-key--num' },
  { id: '+', label: '+', aria: 'Additionner', cls: 'calc-key--op' },
  { id: '−', label: '−', shiftId: 'neg', shiftLabel: '(-)', aria: 'Soustraire (SECONDE : signe négatif)', cls: 'calc-key--op' },
  // Ligne 6
  { id: '0', label: '0', aria: '0', cls: 'calc-key--num' },
  { id: ',', label: ',', aria: 'Virgule décimale', cls: 'calc-key--num' },
  { id: 'pow10', label: '×10ˣ', aria: 'Puissance de 10', cls: 'calc-key--fn' },
  { id: 'sd', label: 'FORMAT', aria: 'Basculer fraction exacte et décimal', cls: 'calc-key--sd' },
  { id: '=', label: 'EXE', aria: 'Valider le calcul', cls: 'calc-key--equals' },
];

// --- Style TI (inspiré TI-Collège Plus Solaire) : grille uniforme 5 colonnes × 7 lignes ---
const TI_KEYS = [
  // Ligne 1
  { id: '2nde', label: '2nde', aria: 'Activer les fonctions secondaires', cls: 'calc-key--shift calc-key--ti-shift' },
  { id: 'frac', label: FRAC_TI_HTML, html: true, aria: 'Fraction n/d', cls: 'calc-key--ti-sci' },
  { id: 'pow10', label: '×10ⁿ', aria: 'Puissance de 10', cls: 'calc-key--ti-sci' },
  { id: 'bs', label: 'suppr', aria: 'Effacer le dernier caractère', cls: 'calc-key--ti-sci calc-key--ti-sm' },
  { id: 'ac', label: 'annul', shiftId: 'clear-hist', shiftLabel: 'hist.', aria: 'Effacer la ligne (2nde ou double-clic : vider l’historique)', cls: 'calc-key--ti-sci calc-key--ti-sm' },
  // Ligne 2
  { id: 'pi', label: 'π', aria: 'Pi', cls: 'calc-key--ti-sci' },
  { id: 'sin', label: 'sin', shiftId: 'arcsin', shiftLabel: 'arcsin', aria: 'Sinus (2nde : arcsin)', cls: 'calc-key--ti-sci' },
  { id: 'cos', label: 'cos', shiftId: 'arccos', shiftLabel: 'arccos', aria: 'Cosinus (2nde : arccos)', cls: 'calc-key--ti-sci' },
  { id: 'tan', label: 'tan', shiftId: 'arctan', shiftLabel: 'arctan', aria: 'Tangente (2nde : arctan)', cls: 'calc-key--ti-sci' },
  { id: '÷', label: '÷', shiftId: 'euclid', shiftLabel: '⊢', aria: 'Diviser (2nde : division euclidienne)', cls: 'calc-key--ti-op' },
  // Ligne 3
  { id: 'pow', label: 'xⁿ', aria: 'Puissance', cls: 'calc-key--ti-sci' },
  { id: 'pct', label: '%', aria: 'Pourcentage', cls: 'calc-key--ti-sci' },
  { id: '(', label: '(', aria: 'Parenthèse ouvrante', cls: 'calc-key--ti-sci' },
  { id: ')', label: ')', aria: 'Parenthèse fermante', cls: 'calc-key--ti-sci' },
  { id: '×', label: '×', aria: 'Multiplier', cls: 'calc-key--ti-op' },
  // Ligne 4
  { id: 'sq', label: 'x²', shiftId: 'sqrt', shiftLabel: '√', aria: 'Carré (2nde : racine carrée)', cls: 'calc-key--ti-sci' },
  { id: '7', label: '7', aria: '7', cls: 'calc-key--ti-num' },
  { id: '8', label: '8', aria: '8', cls: 'calc-key--ti-num' },
  { id: '9', label: '9', aria: '9', cls: 'calc-key--ti-num' },
  { id: '−', label: '−', aria: 'Soustraire', cls: 'calc-key--ti-op' },
  // Ligne 5
  { id: 'cube', label: 'x³', aria: 'Élever au cube', cls: 'calc-key--ti-sci' },
  { id: '4', label: '4', aria: '4', cls: 'calc-key--ti-num' },
  { id: '5', label: '5', aria: '5', cls: 'calc-key--ti-num' },
  { id: '6', label: '6', aria: '6', cls: 'calc-key--ti-num' },
  { id: '+', label: '+', aria: 'Additionner', cls: 'calc-key--ti-op' },
  // Ligne 6
  { id: 'ans', label: 'rép', aria: 'Dernier résultat', cls: 'calc-key--ti-sci' },
  { id: '1', label: '1', aria: '1', cls: 'calc-key--ti-num' },
  { id: '2', label: '2', aria: '2', cls: 'calc-key--ti-num' },
  { id: '3', label: '3', aria: '3', cls: 'calc-key--ti-num' },
  { id: 'sd', label: TI_ARROWS_HTML, html: true, aria: 'Basculer fraction exacte et décimal', cls: 'calc-key--ti-op calc-key--ti-sd' },
  // Ligne 7
  { id: 'clear-hist', label: 'C', aria: 'Vider l’historique', cls: 'calc-key--ti-sci' },
  { id: '0', label: '0', aria: '0', cls: 'calc-key--ti-num' },
  { id: ',', label: ',', aria: 'Virgule décimale', cls: 'calc-key--ti-num' },
  { id: 'neg', label: '(-)', shiftId: 'ans', shiftLabel: 'rép', aria: 'Signe négatif (2nde : rép)', cls: 'calc-key--ti-num' },
  { id: '=', label: 'entrer =', aria: 'Valider le calcul', cls: 'calc-key--ti-op calc-key--ti-enter' },
];

const BINARY_OPS = new Set(['+', '−', '×', '÷']);
const TOKEN_DELETES = ['arccos(', 'arcsin(', 'arctan(', 'cos(', 'sin(', 'tan(', '×10^(', '×10^', 'Rép', '√('];

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable);
}

export function createQuizCalculator({ mountEl, onToggle } = {}) {
  if (isIosSafariBrowser()) {
    document.documentElement.classList.add('is-ios-safari');
  }

  let openState = false;
  let collapsedMobile = false;
  let calcModel = readStoredModel(); // 'casio' | 'ti'
  let shiftActive = false;
  let expr = '';
  let justEvaluated = false;
  let errorMessage = '';
  let lastAcTapTime = 0;

  let historyItems = [];
  let lastResult = null;
  let nextHistoryId = 1;

  // Position de la fenêtre flottante sur ordinateur (>= 640px)
  let dragPos = null;
  let activePointerId = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const desktopMq = window.matchMedia('(min-width: 640px)');

  const panel = document.createElement('section');
  panel.className = 'quiz-calc-panel';
  panel.id = 'quiz-calc-panel';
  panel.dataset.calcModel = calcModel;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Calculatrice scientifique collège');
  panel.setAttribute('aria-hidden', 'true');
  panel.tabIndex = -1;

  panel.innerHTML = `
    <div class="calc-handle-bar" aria-hidden="true"><span class="calc-handle"></span></div>
    <div class="calc-head" id="calc-drag-handle">
      <div class="calc-head-left">
        <span class="calc-grip" aria-hidden="true">${GRIP_ICON}</span>
        <span class="calc-title">Calculatrice</span>
      </div>
      <div class="calc-head-right">
        <div class="calc-model-switch" role="group" aria-label="Style de calculatrice">
          <button type="button" class="calc-model-btn" data-model="casio">Casio</button>
          <button type="button" class="calc-model-btn" data-model="ti">TI</button>
        </div>
        <button type="button" class="calc-collapse-btn" aria-label="Replier ou déplier la calculatrice" title="Replier / Déplier">
          ${CHEVRON_ICON}
        </button>
        <button type="button" class="calc-close-btn" aria-label="Fermer la calculatrice (Échap)" title="Fermer (Échap)">
          ${CLOSE_ICON}
        </button>
      </div>
    </div>
    <div class="calc-body-wrap">
      <div class="calc-screen" aria-live="polite">
        <div class="calc-status-bar">
          <div class="calc-indicators">
            <span class="calc-badge calc-badge--shift" id="calc-shift-badge" aria-hidden="true">SECONDE</span>
          </div>
          <button type="button" class="calc-clear-hist-btn" id="calc-clear-hist" title="Vider l’historique" aria-label="Vider l’historique">
            ${TRASH_ICON}
            <span>Vider</span>
          </button>
        </div>
        <div class="calc-history-list" id="calc-history-list" role="log" aria-label="Historique des calculs"></div>
        <div class="calc-input-line" id="calc-display">
          <span class="calc-input-text" id="calc-input-text">0</span><span class="calc-cursor" aria-hidden="true"></span>
        </div>
      </div>
      <div class="calc-keypads-slot" id="calc-keypads-slot"></div>
    </div>
  `;

  const handleBarEl = panel.querySelector('.calc-handle-bar');
  const headEl = panel.querySelector('#calc-drag-handle');
  const modelBtns = Array.from(panel.querySelectorAll('.calc-model-btn'));
  const collapseBtn = panel.querySelector('.calc-collapse-btn');
  const closeBtn = panel.querySelector('.calc-close-btn');
  const shiftBadgeEl = panel.querySelector('#calc-shift-badge');
  const clearHistBtn = panel.querySelector('#calc-clear-hist');
  const historyListEl = panel.querySelector('#calc-history-list');
  const displayWrapEl = panel.querySelector('#calc-display');
  const inputTextEl = panel.querySelector('#calc-input-text');
  const keypadsSlotEl = panel.querySelector('#calc-keypads-slot');

  let activeKeyEntries = [];

  function buildKeyCell(def) {
    const cell = document.createElement('div');
    cell.className = `calc-cell${def.shiftLabel ? ' has-shift' : ''}`;

    const above = document.createElement('span');
    above.className = 'calc-sec-label';
    above.setAttribute('aria-hidden', 'true');
    above.textContent = def.shiftLabel || '';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `calc-key ${def.cls || ''}`.trim();
    btn.dataset.key = def.id;
    if (def.shiftId) {
      btn.dataset.shiftKey = def.shiftId;
    }
    btn.setAttribute('aria-label', def.aria);

    if (def.html) {
      btn.innerHTML = def.label;
    } else {
      btn.textContent = def.label;
    }

    btn.addEventListener('click', () => {
      hapticTap();
      pressKey(def.id, def.shiftId || null);
      if (desktopMq.matches) {
        panel.focus({ preventScroll: true });
      } else {
        btn.blur();
      }
    });

    cell.append(above, btn);
    activeKeyEntries.push({ def, cell, btn });
    return cell;
  }

  function renderKeypad() {
    activeKeyEntries = [];
    const frag = document.createDocumentFragment();

    if (calcModel === 'ti') {
      const tiGrid = document.createElement('div');
      tiGrid.className = 'calc-keypad-ti';
      TI_KEYS.forEach((def) => tiGrid.appendChild(buildKeyCell(def)));
      frag.appendChild(tiGrid);
    } else {
      const sciGrid = document.createElement('div');
      sciGrid.className = 'calc-keypad-sci';
      CASIO_SCI_KEYS.forEach((def) => sciGrid.appendChild(buildKeyCell(def)));

      const mainGrid = document.createElement('div');
      mainGrid.className = 'calc-keypad-main';
      CASIO_MAIN_KEYS.forEach((def) => mainGrid.appendChild(buildKeyCell(def)));

      frag.append(sciGrid, mainGrid);
    }

    keypadsSlotEl.replaceChildren(frag);
    syncModelUI();
    syncShiftUI();
  }

  function syncModelUI() {
    panel.dataset.calcModel = calcModel;
    shiftBadgeEl.textContent = calcModel === 'ti' ? '2nde' : 'SECONDE';
    modelBtns.forEach((btn) => {
      const active = btn.dataset.model === calcModel;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function setModel(nextModel) {
    const normalized = nextModel === 'ti' ? 'ti' : 'casio';
    if (normalized === calcModel) return;
    calcModel = normalized;
    shiftActive = false;
    writeStoredModel(calcModel);
    renderKeypad();
    if (openState) {
      if (desktopMq.matches && dragPos) {
        window.requestAnimationFrame(() => applyDragPosition(dragPos.left, dragPos.top));
      } else if (!desktopMq.matches && typeof onToggle === 'function') {
        onToggle(true);
      }
    }
  }

  modelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      hapticTap();
      setModel(btn.dataset.model);
      if (desktopMq.matches) {
        panel.focus({ preventScroll: true });
      }
    });
  });

  if (mountEl) {
    mountEl.appendChild(panel);
  }

  /* --- Rendu de l'écran et de l'historique --- */

  function syncShiftUI() {
    panel.classList.toggle('is-shift', shiftActive);
    shiftBadgeEl.classList.toggle('is-active', shiftActive);
    shiftBadgeEl.setAttribute('aria-hidden', String(!shiftActive));

    activeKeyEntries.forEach(({ def, cell, btn }) => {
      if (def.id === '2nde') {
        btn.classList.toggle('is-active', shiftActive);
        btn.setAttribute('aria-pressed', String(shiftActive));
      }
      if (def.shiftLabel) {
        cell.classList.toggle('is-shifted', shiftActive);
      }
    });
  }

  function renderHistory() {
    clearHistBtn.disabled = historyItems.length === 0;
    historyListEl.classList.toggle('is-empty', historyItems.length === 0);

    if (historyItems.length === 0) {
      historyListEl.innerHTML = `<div class="calc-history-empty">Historique des calculs</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    historyItems.forEach((item) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `calc-history-row${item.isError ? ' is-error' : ''}`;
      row.title = item.isError
        ? 'Cliquer pour reprendre cette expression'
        : 'Cliquer pour insérer ce résultat dans la saisie';

      const exprSpan = document.createElement('span');
      exprSpan.className = 'calc-history-expr';
      exprSpan.textContent = item.expr;

      const resSpan = document.createElement('span');
      resSpan.className = 'calc-history-res';
      resSpan.textContent = item.isError ? item.formatted : `= ${item.formatted}`;

      row.append(exprSpan, resSpan);
      row.addEventListener('click', () => {
        hapticTap();
        injectFromHistory(item);
        if (desktopMq.matches) {
          panel.focus({ preventScroll: true });
        }
      });
      frag.appendChild(row);
    });

    historyListEl.replaceChildren(frag);
    historyListEl.scrollTop = historyListEl.scrollHeight;
  }

  function updateDisplay() {
    const hasErr = Boolean(errorMessage);
    inputTextEl.textContent = hasErr ? errorMessage : expr || '0';
    displayWrapEl.classList.toggle('is-error', hasErr);
    displayWrapEl.classList.toggle('is-result', justEvaluated && !hasErr);
    displayWrapEl.classList.toggle('is-placeholder', !hasErr && !expr);
    displayWrapEl.scrollLeft = displayWrapEl.scrollWidth;
    syncShiftUI();
  }

  function injectFromHistory(item) {
    errorMessage = '';
    if (item.isError) {
      expr = item.expr;
      justEvaluated = false;
      updateDisplay();
      return;
    }

    let tokenText;
    if (item.kind === 'euclid') {
      tokenText = String(item.quotient);
    } else if (item.mode === 'fraction' && item.fractionFormatted) {
      tokenText = `(${item.fractionFormatted})`;
    } else {
      const raw = item.decimalFormatted;
      const needsParens = raw.includes('×10^') || raw.startsWith('-') || raw.startsWith('−');
      tokenText = needsParens ? `(${raw})` : raw;
    }

    if (justEvaluated || !expr) {
      expr = tokenText;
      justEvaluated = false;
    } else if (expr.length + tokenText.length <= MAX_EXPR_LENGTH) {
      expr += tokenText;
    }
    updateDisplay();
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

  function clearCurrentLine() {
    expr = '';
    justEvaluated = false;
    errorMessage = '';
    shiftActive = false;
    updateDisplay();
  }

  function clearHistory() {
    historyItems = [];
    lastResult = null;
    renderHistory();
  }

  function resetAll() {
    expr = '';
    justEvaluated = false;
    errorMessage = '';
    shiftActive = false;
    historyItems = [];
    lastResult = null;
    renderHistory();
    updateDisplay();
  }

  /* --- Logique d'appui sur une touche --- */

  function toggleStandardDecimal() {
    if (!lastResult || lastResult.kind !== 'number' || !lastResult.fractionFormatted) {
      return;
    }
    const nextMode = lastResult.mode === 'fraction' ? 'decimal' : 'fraction';
    const nextFormatted =
      nextMode === 'fraction' ? lastResult.fractionFormatted : lastResult.decimalFormatted;

    lastResult.mode = nextMode;
    lastResult.formatted = nextFormatted;

    for (let i = historyItems.length - 1; i >= 0; i -= 1) {
      if (historyItems[i].id === lastResult.id) {
        historyItems[i].mode = nextMode;
        historyItems[i].formatted = nextFormatted;
        break;
      }
    }

    if (justEvaluated && !errorMessage) {
      expr = nextFormatted;
    }

    renderHistory();
    updateDisplay();
  }

  function pressKey(baseId, shiftId = null) {
    if (baseId === '2nde') {
      shiftActive = !shiftActive;
      syncShiftUI();
      return;
    }

    let keyId = baseId;
    if (shiftActive) {
      if (shiftId) {
        keyId = shiftId;
      }
      shiftActive = false;
      syncShiftUI();
    }

    // Vider tout l'historique (SECONDE/2nde + AC/annul ou touche C sur TI)
    if (keyId === 'clear-hist') {
      resetAll();
      return;
    }

    // AC / annul : 1er clic efface la ligne ; double-clic rapide vide aussi l'historique
    if (keyId === 'ac') {
      const now = Date.now();
      if (now - lastAcTapTime < 420 && (!expr || justEvaluated || errorMessage)) {
        lastAcTapTime = 0;
        resetAll();
        return;
      }
      lastAcTapTime = now;
      clearCurrentLine();
      return;
    }

    // Bascule directe fraction ⇔ décimal (FORMAT sur Casio, ◄► sur TI)
    if (keyId === 'sd') {
      toggleStandardDecimal();
      return;
    }

    // Effacer ⌫ / suppr
    if (keyId === 'bs') {
      if (errorMessage) {
        errorMessage = '';
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (justEvaluated) {
        justEvaluated = false;
      }
      if (!expr) return;

      for (const tok of TOKEN_DELETES) {
        if (expr.endsWith(tok)) {
          expr = expr.slice(0, -tok.length);
          updateDisplay();
          return;
        }
      }

      if (expr.endsWith(' ')) {
        expr = expr.replace(/\s+[+−×÷⊢]\s+$/, '');
      } else {
        expr = expr.slice(0, -1);
      }
      updateDisplay();
      return;
    }

    // Validation = / EXE / entrer =
    if (keyId === '=') {
      if (errorMessage || !expr.trim()) return;
      const evalRes = evaluateExpression(expr, { lastAnswer: lastResult });
      if (evalRes.ok) {
        const entry = {
          id: nextHistoryId++,
          expr: evalRes.normalizedExpr,
          kind: evalRes.kind,
          quotient: evalRes.quotient,
          remainder: evalRes.remainder,
          value: evalRes.value,
          exact: evalRes.exact,
          decimalFormatted: evalRes.decimalFormatted,
          fractionFormatted: evalRes.fractionFormatted,
          mode: evalRes.defaultMode,
          formatted: evalRes.formatted,
          isError: false,
        };
        historyItems.push(entry);
        if (historyItems.length > MAX_HISTORY) {
          historyItems = historyItems.slice(-MAX_HISTORY);
        }
        lastResult = entry;
        expr = entry.formatted;
        justEvaluated = true;
        errorMessage = '';
      } else {
        const errEntry = {
          id: nextHistoryId++,
          expr: expr.trim(),
          formatted: evalRes.error,
          isError: true,
        };
        historyItems.push(errEntry);
        if (historyItems.length > MAX_HISTORY) {
          historyItems = historyItems.slice(-MAX_HISTORY);
        }
        errorMessage = evalRes.error;
        justEvaluated = false;
      }
      renderHistory();
      updateDisplay();
      return;
    }

    // Efface un message d'erreur dès la saisie suivante
    if (errorMessage) {
      expr = '';
      errorMessage = '';
      justEvaluated = false;
    }

    // Chiffre 0–9
    if (keyId.length === 1 && isDigit(keyId)) {
      if (justEvaluated) {
        expr = keyId;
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
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const seg = currentNumberSegment();
      if (seg.includes(',')) return;
      const last = lastNonSpaceChar();
      if (!seg) {
        if (last === ')' || last === '²' || last === '³' || last === '%' || last === 'π' || expr.endsWith('Rép')) return;
        expr += '0,';
      } else {
        expr += ',';
      }
      updateDisplay();
      return;
    }

    // Pourcentage %
    if (keyId === 'pct') {
      if (justEvaluated) {
        const baseStr = lastResult && lastResult.kind === 'euclid' ? String(lastResult.quotient) : expr;
        justEvaluated = false;
        expr = `${baseStr}%`;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const last = lastNonSpaceChar();
      if (isDigit(last) || last === ')' || last === '²' || last === '³' || last === 'π' || expr.endsWith('Rép')) {
        expr = `${expr.trimEnd()}%`;
        updateDisplay();
      }
      return;
    }

    // Signe négatif unaire (-)
    if (keyId === 'neg') {
      if (justEvaluated) {
        expr = '−';
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      expr += '−';
      updateDisplay();
      return;
    }

    // Constante π et Rép
    if (keyId === 'pi' || keyId === 'ans') {
      const token = keyId === 'pi' ? 'π' : 'Rép';
      if (justEvaluated) {
        expr = token;
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length + token.length > MAX_EXPR_LENGTH) return;
      expr += token;
      updateDisplay();
      return;
    }

    // Fonctions avec parenthèse ouvrante automatique
    const FN_PREFIXES = {
      sqrt: '√(',
      cos: 'cos(',
      sin: 'sin(',
      tan: 'tan(',
      arccos: 'arccos(',
      arcsin: 'arcsin(',
      arctan: 'arctan(',
    };
    if (FN_PREFIXES[keyId]) {
      const token = FN_PREFIXES[keyId];
      if (justEvaluated) {
        expr = token;
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length + token.length > MAX_EXPR_LENGTH) return;
      expr += token;
      updateDisplay();
      return;
    }

    // Puissance de 10 : ×10^
    if (keyId === 'pow10') {
      if (justEvaluated) {
        if (lastResult && lastResult.kind === 'euclid') {
          expr = `${lastResult.quotient}×10^`;
        } else {
          expr = `${expr}×10^`;
        }
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length + 4 > MAX_EXPR_LENGTH) return;
      const last = lastNonSpaceChar();
      if (!last || BINARY_OPS.has(last) || last === '(' || last === '⊢') {
        expr += '10^';
      } else {
        expr = `${expr.trimEnd()}×10^`;
      }
      updateDisplay();
      return;
    }

    // Fraction /
    if (keyId === 'frac') {
      if (justEvaluated) {
        expr = lastResult && lastResult.kind === 'euclid' ? `${lastResult.quotient}/` : `${expr}/`;
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const last = lastNonSpaceChar();
      if (!last || BINARY_OPS.has(last) || last === '(' || last === '/' || last === '⊢') return;
      expr = `${expr.trimEnd()}/`;
      updateDisplay();
      return;
    }

    // Division euclidienne ⊢
    if (keyId === 'euclid') {
      if (justEvaluated) {
        expr = lastResult && lastResult.kind === 'euclid' ? `${lastResult.quotient} ⊢ ` : `${expr} ⊢ `;
        justEvaluated = false;
        updateDisplay();
        return;
      }
      if (expr.length + 3 > MAX_EXPR_LENGTH || expr.includes('⊢')) return;
      const trimmed = expr.trimEnd();
      if (!trimmed) return;
      expr = `${trimmed} ⊢ `;
      updateDisplay();
      return;
    }

    // Carré x², cube x³ et puissance xʸ / xⁿ
    if (keyId === 'sq' || keyId === 'cube' || keyId === 'pow') {
      const suffix = keyId === 'sq' ? '²' : keyId === 'cube' ? '³' : '^';
      if (justEvaluated) {
        const baseStr = lastResult && lastResult.kind === 'euclid' ? String(lastResult.quotient) : expr;
        justEvaluated = false;
        if (
          baseStr.startsWith('-') ||
          baseStr.startsWith('−') ||
          baseStr.includes('/') ||
          baseStr.includes('×10^')
        ) {
          expr = `(${baseStr})${suffix}`;
        } else {
          expr = `${baseStr}${suffix}`;
        }
        updateDisplay();
        return;
      }
      if (expr.length >= MAX_EXPR_LENGTH) return;
      const last = lastNonSpaceChar();
      if (
        isDigit(last) ||
        last === ')' ||
        last === '²' ||
        last === '³' ||
        last === '%' ||
        last === 'π' ||
        expr.endsWith('Rép')
      ) {
        expr = `${expr.trimEnd()}${suffix}`;
        updateDisplay();
      }
      return;
    }

    // Opérateurs binaires + − × ÷
    if (BINARY_OPS.has(keyId)) {
      if (justEvaluated) {
        if (lastResult && lastResult.kind === 'euclid') {
          expr = String(lastResult.quotient);
        }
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
      if (last === '(' || last === '^' || last === '/' || last === '⊢') {
        if (keyId === '−') {
          expr += '−';
          updateDisplay();
        }
        return;
      }

      if (BINARY_OPS.has(last)) {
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

    // Parenthèses ( et )
    if (keyId === '(' || keyId === ')') {
      if (justEvaluated) {
        if (keyId === '(') {
          expr = '(';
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

  /* --- Clavier physique sans conflit avec les champs de réponse du quiz --- */

  function onGlobalKeyDown(event) {
    if (!openState) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const active = document.activeElement;
    const isTypingInQuizInput = isEditableElement(active);

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      close();
      return;
    }

    // CRITIQUE : si l'élève saisit dans un champ du quiz, ne JAMAIS intercepter !
    if (isTypingInQuizInput) {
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
    } else if (event.key === '%') {
      mapped = 'pct';
    } else if (event.key === '(' || event.key === ')') {
      mapped = event.key;
    } else if (event.key === '²') {
      mapped = 'sq';
    } else if (event.key === '^') {
      mapped = 'pow';
    } else if (event.key === 'r' || event.key === 'R') {
      mapped = 'sqrt';
    } else if (event.key === 'p' || event.key === 'P') {
      mapped = 'pi';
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

  /* --- Déplacement fluide sur ordinateur (>= 640px) via Pointer Events --- */

  function applyDragPosition(left, top) {
    const margin = 8;
    const rect = panel.getBoundingClientRect();
    const w = rect.width || 348;
    const h = rect.height || 480;
    const maxLeft = Math.max(margin, window.innerWidth - w - margin);
    const maxTop = Math.max(margin, window.innerHeight - h - margin);
    const clampedLeft = Math.min(Math.max(margin, left), maxLeft);
    const clampedTop = Math.min(Math.max(margin, top), maxTop);

    dragPos = { left: clampedLeft, top: clampedTop };
    panel.style.left = `${clampedLeft}px`;
    panel.style.top = `${clampedTop}px`;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }

  function clearInlinePosition() {
    panel.style.left = '';
    panel.style.top = '';
    panel.style.right = '';
    panel.style.bottom = '';
  }

  function onViewportResize() {
    if (!openState) return;
    if (!desktopMq.matches) {
      clearInlinePosition();
      return;
    }
    if (dragPos) {
      applyDragPosition(dragPos.left, dragPos.top);
    }
  }

  headEl.addEventListener('pointerdown', (event) => {
    if (!desktopMq.matches || !openState) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (event.target.closest('button')) return;

    event.preventDefault();
    const rect = panel.getBoundingClientRect();
    activePointerId = event.pointerId;
    dragOffsetX = event.clientX - rect.left;
    dragOffsetY = event.clientY - rect.top;

    applyDragPosition(rect.left, rect.top);
    panel.classList.add('is-dragging');
    try {
      headEl.setPointerCapture(event.pointerId);
    } catch {
      // ignore si non supporté
    }
  });

  headEl.addEventListener('pointermove', (event) => {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    applyDragPosition(event.clientX - dragOffsetX, event.clientY - dragOffsetY);
  });

  function stopDragging(event) {
    if (activePointerId === null) return;
    if (event && event.pointerId !== activePointerId) return;
    try {
      headEl.releasePointerCapture(activePointerId);
    } catch {
      // ignore
    }
    activePointerId = null;
    panel.classList.remove('is-dragging');
  }

  headEl.addEventListener('pointerup', stopDragging);
  headEl.addEventListener('pointercancel', stopDragging);

  /* --- Repli / dépli mobile (< 640px) --- */

  function setMobileCollapsed(collapsed) {
    collapsedMobile = Boolean(collapsed);
    panel.classList.toggle('is-collapsed', collapsedMobile);
    collapseBtn.setAttribute('aria-expanded', String(!collapsedMobile));
    if (typeof onToggle === 'function') {
      onToggle(openState);
    }
  }

  collapseBtn.addEventListener('click', () => {
    hapticTap();
    setMobileCollapsed(!collapsedMobile);
  });

  handleBarEl.addEventListener('click', () => {
    if (desktopMq.matches) return;
    hapticTap();
    setMobileCollapsed(!collapsedMobile);
  });

  clearHistBtn.addEventListener('click', () => {
    hapticTap();
    clearHistory();
    if (desktopMq.matches) {
      panel.focus({ preventScroll: true });
    }
  });

  closeBtn.addEventListener('click', () => {
    hapticTap();
    close();
  });

  /* --- Ouverture / Fermeture --- */

  function open() {
    if (openState) return;
    openState = true;
    collapsedMobile = false;
    panel.classList.remove('is-collapsed');
    collapseBtn.setAttribute('aria-expanded', 'true');

    if (desktopMq.matches && dragPos) {
      applyDragPosition(dragPos.left, dragPos.top);
    } else if (!desktopMq.matches) {
      clearInlinePosition();
    }

    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    document.addEventListener('keydown', onGlobalKeyDown, true);
    window.addEventListener('resize', onViewportResize);

    if (typeof onToggle === 'function') {
      onToggle(true);
    }

    if (desktopMq.matches && !isEditableElement(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }
  }

  function close() {
    if (!openState) return;
    openState = false;
    stopDragging();
    panel.classList.remove('is-open', 'is-collapsed');
    panel.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onGlobalKeyDown, true);
    window.removeEventListener('resize', onViewportResize);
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

  renderKeypad();
  renderHistory();
  updateDisplay();

  return {
    open,
    close,
    toggle,
    reset: resetAll,
    clearLine: clearCurrentLine,
    clearHistory,
    setModel,
    getModel: () => calcModel,
    isOpen: () => openState,
    getOccupiedBottomHeight: () => {
      if (desktopMq.matches) return 0;
      const rect = panel.getBoundingClientRect();
      if (!rect || rect.height <= 0) return 440;
      const fromBottom = window.innerHeight - rect.top;
      return Math.max(rect.height, fromBottom > 0 ? fromBottom : rect.height);
    },
    el: panel,
  };
}
