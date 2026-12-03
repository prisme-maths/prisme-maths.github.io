/* Utilitaire de rendu mathématique local (KaTeX) — $...$ inline et $$...$$ bloc */

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatPlainSegment(segment) {
  return escapeHtml(segment).replaceAll('\n', '<br>');
}

function renderLatex(expr, displayMode) {
  const trimmed = String(expr ?? '').trim();
  if (!trimmed) return '';

  const katexApi = typeof window !== 'undefined' ? window.katex : null;
  if (katexApi && typeof katexApi.renderToString === 'function') {
    try {
      return katexApi.renderToString(trimmed, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
      });
    } catch {
      return `<code>${escapeHtml(trimmed)}</code>`;
    }
  }

  return `<code>${escapeHtml(trimmed)}</code>`;
}

/**
 * Transforme les délimiteurs $$...$$ (bloc) et $...$ (en ligne) via KaTeX local
 * tout en préservant intact le texte normal échappé contre l'injection HTML.
 */
export function renderMathText(input) {
  const source = String(input ?? '');
  if (!source) return '';

  // Tokenisation sûre : \$ littéral, $$...$$ bloc, ou $...$ inline (sans saut de ligne vide)
  const pattern = /\\\$|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

  let result = '';
  let lastIndex = 0;
  let match = null;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > lastIndex) {
      result += formatPlainSegment(source.slice(lastIndex, match.index));
    }

    if (match[0] === '\\$') {
      result += '$';
    } else if (match[1] !== undefined) {
      result += `<span class="math-block">${renderLatex(match[1], true)}</span>`;
    } else if (match[2] !== undefined) {
      result += renderLatex(match[2], false);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < source.length) {
    result += formatPlainSegment(source.slice(lastIndex));
  }

  return result;
}
