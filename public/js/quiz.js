/* Moteur générique « Se tester » — 100 % statique, zéro dépendance externe */

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

const ICONS = {
  check: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `,
  cross: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 6 6 18"></path>
      <path d="m6 6 12 12"></path>
    </svg>
  `,
  arrowRight: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14"></path>
      <path d="m13 6 6 6-6 6"></path>
    </svg>
  `,
  refresh: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36"></path>
      <polyline points="21 3 21 9 15 9"></polyline>
    </svg>
  `,
  chevronDown: `
    <svg class="mistakes-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9"></polyline>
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
 * Formate de façon sûre les expressions mathématiques (fractions empilées [[frac:a:b]] et exposants [[sup:n]]).
 */
export function formatMathHtml(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\[\[frac:([^:\]]+):([^\]]+)\]\]/g, (_, num, den) => {
      return `<span class="math-frac" aria-label="${num} sur ${den}"><span class="math-frac-num">${num}</span><span class="math-frac-den">${den}</span></span>`;
    })
    .replace(/\[\[sup:([^\]]+)\]\]/g, '<sup>$1</sup>');
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Tire `targetCount` questions de façon équilibrée par compétence, en privilégiant
 * les questions non encore vues dans la session, puis mélange l'ordre final.
 */
function drawBalancedQuestions(quizData, recentlySeenIds) {
  const targetCount = Math.min(
    quizData.nombreQuestionsSerie || 10,
    quizData.questions.length
  );
  const compIds = quizData.competences.map((c) => c.id);
  const byComp = new Map(compIds.map((id) => [id, []]));

  quizData.questions.forEach((q) => {
    if (!byComp.has(q.competence)) {
      byComp.set(q.competence, []);
    }
    byComp.get(q.competence).push(q);
  });

  const activeCompIds = [...byComp.keys()].filter((id) => byComp.get(id).length > 0);
  const baseQuota = Math.floor(targetCount / activeCompIds.length);
  let remainder = targetCount % activeCompIds.length;

  const selected = [];
  const selectedIds = new Set();

  const orderedCompIds = shuffle(activeCompIds);
  orderedCompIds.forEach((compId) => {
    const pool = byComp.get(compId);
    const quota = Math.min(pool.length, baseQuota + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder -= 1;

    const unseen = shuffle(pool.filter((q) => !recentlySeenIds.has(q.id)));
    const seen = shuffle(pool.filter((q) => recentlySeenIds.has(q.id)));
    const combined = [...unseen, ...seen];

    for (let i = 0; i < quota; i += 1) {
      selected.push(combined[i]);
      selectedIds.add(combined[i].id);
    }
  });

  // Complète si une compétence contenait moins de questions que son quota
  if (selected.length < targetCount) {
    const leftover = shuffle(quizData.questions.filter((q) => !selectedIds.has(q.id)));
    while (selected.length < targetCount && leftover.length > 0) {
      const q = leftover.pop();
      selected.push(q);
      selectedIds.add(q.id);
    }
  }

  // Prépare chaque question (mélange des choix QCM)
  return shuffle(selected).map((q) => {
    if (q.type === 'qcm') {
      return { ...q, choixMelanges: shuffle(q.choix) };
    }
    return { ...q };
  });
}

function formatAnswerDisplay(question, value) {
  if (question.type === 'vrai-faux') {
    return value === true ? 'Vrai' : 'Faux';
  }
  return String(value);
}

export function createQuizModule() {
  const overlay = document.getElementById('quiz-overlay');
  const dialog = document.getElementById('quiz-dialog');
  const kickerEl = document.getElementById('quiz-kicker');
  const titleEl = document.getElementById('quiz-title');
  const counterEl = document.getElementById('quiz-counter');
  const progressFillEl = document.getElementById('quiz-progress-fill');
  const closeBtn = document.getElementById('quiz-close');
  const bodyEl = document.getElementById('quiz-body');

  const cache = new Map();
  const seenByQuiz = new Map();

  let isOpen = false;
  let lastTriggerEl = null;
  let currentQuiz = null;
  let currentContext = null;
  let session = null;

  async function loadQuizData(url) {
    if (cache.has(url)) {
      return cache.get(url);
    }
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    cache.set(url, data);
    return data;
  }

  function startNewSeries() {
    if (!currentQuiz) return;
    const seenSet = seenByQuiz.get(currentQuiz.id) || new Set();
    if (seenSet.size >= currentQuiz.questions.length) {
      seenSet.clear();
    }

    const questions = drawBalancedQuestions(currentQuiz, seenSet);
    questions.forEach((q) => seenSet.add(q.id));
    seenByQuiz.set(currentQuiz.id, seenSet);

    const compMap = new Map(currentQuiz.competences.map((c) => [c.id, c]));

    session = {
      questions,
      compMap,
      index: 0,
      selectedValue: null,
      validated: false,
      results: [],
    };

    renderQuestion();
  }

  async function open({ niveau, chapitre, triggerEl }) {
    lastTriggerEl = triggerEl || null;
    currentContext = { niveau, chapitre };

    kickerEl.textContent = `${niveau.label} · CH. ${chapitre.numero} · Se tester`;
    titleEl.textContent = chapitre.titre;
    counterEl.textContent = '';
    progressFillEl.style.width = '0%';
    bodyEl.innerHTML = `<div class="quiz-card"><p class="empty-desc" style="margin:0">Chargement de la série…</p></div>`;

    isOpen = true;
    document.body.classList.add('drawer-open');
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    closeBtn.focus({ preventScroll: true });

    try {
      currentQuiz = await loadQuizData(chapitre.quiz);
      if (!isOpen) return;
      startNewSeries();
    } catch (error) {
      console.error('Erreur lors du chargement du quiz :', error);
      if (!isOpen) return;
      bodyEl.innerHTML = `
        <div class="quiz-card">
          <p class="empty-title">Impossible de charger le questionnaire</p>
          <p class="empty-desc">Vérifiez le fichier <code>${escapeHtml(chapitre.quiz)}</code>.</p>
          <button type="button" class="quiz-btn quiz-btn--secondary" id="quiz-error-close">Fermer</button>
        </div>
      `;
      bodyEl.querySelector('#quiz-error-close')?.addEventListener('click', close);
    }
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    document.body.classList.remove('drawer-open');
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');

    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
    lastTriggerEl = null;
  }

  function getCurrentQuestion() {
    return session?.questions[session.index] || null;
  }

  function checkAnswer(question, rawValue) {
    if (question.type === 'numerique') {
      const cleaned = String(rawValue ?? '').replace(/\s+/g, '');
      if (!/^-?\d+$/.test(cleaned)) return { valid: false, isCorrect: false, parsed: null };
      const parsed = Number.parseInt(cleaned, 10);
      return { valid: true, isCorrect: parsed === question.reponse, parsed };
    }
    return { valid: rawValue !== null && rawValue !== undefined, isCorrect: rawValue === question.reponse, parsed: rawValue };
  }

  function renderQuestion() {
    const q = getCurrentQuestion();
    if (!q) {
      renderSummary();
      return;
    }

    const total = session.questions.length;
    const stepNum = session.index + 1;
    const comp = session.compMap.get(q.competence);

    counterEl.textContent = `Question ${stepNum} / ${total}`;
    const progressPct = ((session.index + (session.validated ? 1 : 0)) / total) * 100;
    progressFillEl.style.width = `${progressPct}%`;

    const stage = document.createElement('div');
    stage.className = 'quiz-stage';

    const card = document.createElement('div');
    card.className = 'quiz-card';

    // Badge compétence
    const compPill = document.createElement('div');
    compPill.className = 'quiz-competence-pill';
    compPill.textContent = comp ? comp.nom : q.competence;

    // Énoncé
    const prompt = document.createElement('p');
    prompt.className = 'quiz-prompt';
    prompt.innerHTML = formatMathHtml(q.enonce);

    card.append(compPill, prompt);

    // Zone de réponse selon le type
    let validateBtn = null;
    let numericInput = null;

    if (q.type === 'qcm') {
      const opts = document.createElement('div');
      opts.className = 'quiz-options';
      opts.setAttribute('role', 'radiogroup');
      opts.setAttribute('aria-label', 'Choix de réponse');

      q.choixMelanges.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.dataset.choice = choice;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.innerHTML = `
          <span class="quiz-option-key" aria-hidden="true">${OPTION_KEYS[idx] || idx + 1}</span>
          <span class="quiz-option-text">${formatMathHtml(choice)}</span>
        `;

        btn.addEventListener('click', () => {
          if (session.validated) return;
          session.selectedValue = choice;
          opts.querySelectorAll('.quiz-option').forEach((el) => {
            const selected = el === btn;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-checked', String(selected));
          });
          if (validateBtn) validateBtn.disabled = false;
        });

        opts.appendChild(btn);
      });

      card.appendChild(opts);
    } else if (q.type === 'vrai-faux') {
      const opts = document.createElement('div');
      opts.className = 'quiz-options quiz-options--binary';
      opts.setAttribute('role', 'radiogroup');
      opts.setAttribute('aria-label', 'Vrai ou Faux');

      [
        { label: 'Vrai', value: true },
        { label: 'Faux', value: false },
      ].forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.dataset.bool = String(item.value);
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.innerHTML = `<span class="quiz-option-text">${item.label}</span>`;

        btn.addEventListener('click', () => {
          if (session.validated) return;
          session.selectedValue = item.value;
          opts.querySelectorAll('.quiz-option').forEach((el) => {
            const selected = el === btn;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-checked', String(selected));
          });
          if (validateBtn) validateBtn.disabled = false;
        });

        opts.appendChild(btn);
      });

      card.appendChild(opts);
    } else if (q.type === 'numerique') {
      const field = document.createElement('div');
      field.className = 'quiz-number-field';

      const label = document.createElement('label');
      label.className = 'quiz-number-label';
      label.htmlFor = 'quiz-numeric-input';
      label.textContent = 'Saisis un nombre entier :';

      numericInput = document.createElement('input');
      numericInput.id = 'quiz-numeric-input';
      numericInput.className = 'quiz-number-input';
      numericInput.type = 'text';
      numericInput.inputMode = 'numeric';
      numericInput.pattern = '[0-9]*';
      numericInput.autocomplete = 'off';
      numericInput.placeholder = 'Ta réponse…';

      numericInput.addEventListener('input', () => {
        if (session.validated) return;
        const cleaned = numericInput.value.replace(/[^\d]/g, '');
        if (numericInput.value !== cleaned) {
          numericInput.value = cleaned;
        }
        session.selectedValue = cleaned;
        if (validateBtn) validateBtn.disabled = cleaned.length === 0;
      });

      numericInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !session.validated && numericInput.value.trim().length > 0) {
          event.preventDefault();
          validateCurrentAnswer(card, feedbackSlot, actionsRow);
        }
      });

      field.append(label, numericInput);
      card.appendChild(field);
    }

    const feedbackSlot = document.createElement('div');
    card.appendChild(feedbackSlot);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'quiz-footer-actions';

    validateBtn = document.createElement('button');
    validateBtn.type = 'button';
    validateBtn.className = 'quiz-btn quiz-btn--primary';
    validateBtn.textContent = 'Valider';
    validateBtn.disabled = true;
    validateBtn.addEventListener('click', () => {
      validateCurrentAnswer(card, feedbackSlot, actionsRow);
    });

    actionsRow.appendChild(validateBtn);
    card.appendChild(actionsRow);
    stage.appendChild(card);
    bodyEl.replaceChildren(stage);
    bodyEl.scrollTop = 0;

    if (numericInput) {
      window.requestAnimationFrame(() => numericInput.focus());
    }
  }

  function validateCurrentAnswer(card, feedbackSlot, actionsRow) {
    if (session.validated) return;
    const q = getCurrentQuestion();
    const { valid, isCorrect, parsed } = checkAnswer(q, session.selectedValue);
    if (!valid) return;

    session.validated = true;
    session.results.push({
      question: q,
      given: parsed,
      isCorrect,
    });

    const total = session.questions.length;
    progressFillEl.style.width = `${((session.index + 1) / total) * 100}%`;

    // Verrouillage visuel des options / saisie
    if (q.type === 'qcm') {
      card.querySelectorAll('.quiz-option').forEach((btn) => {
        btn.disabled = true;
        const val = btn.dataset.choice;
        if (val === q.reponse) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-correct');
        } else if (val === parsed) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-wrong');
        } else {
          btn.classList.add('is-dimmed');
        }
      });
    } else if (q.type === 'vrai-faux') {
      card.querySelectorAll('.quiz-option').forEach((btn) => {
        btn.disabled = true;
        const val = btn.dataset.bool === 'true';
        if (val === q.reponse) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-correct');
        } else if (val === parsed) {
          btn.classList.remove('is-selected');
          btn.classList.add('is-wrong');
        } else {
          btn.classList.add('is-dimmed');
        }
      });
    } else if (q.type === 'numerique') {
      const input = card.querySelector('#quiz-numeric-input');
      if (input) {
        input.disabled = true;
        input.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      }
    }

    // Affichage immédiat du corrigé
    const fb = document.createElement('div');
    fb.className = `quiz-feedback ${isCorrect ? 'quiz-feedback--correct' : 'quiz-feedback--wrong'}`;
    fb.setAttribute('role', 'status');

    const expectedDisplay = formatMathHtml(formatAnswerDisplay(q, q.reponse));
    fb.innerHTML = `
      <div class="quiz-feedback-head">
        ${isCorrect ? ICONS.check : ICONS.cross}
        <span>${isCorrect ? 'Bonne réponse' : 'Réponse incorrecte'}</span>
      </div>
      ${
        isCorrect
          ? ''
          : `<p class="quiz-feedback-answer"><strong>Bonne réponse :</strong> ${expectedDisplay}</p>`
      }
      <p class="quiz-feedback-text">${formatMathHtml(q.explication)}</p>
    `;
    feedbackSlot.replaceChildren(fb);

    // Bouton Question suivante / Voir le bilan
    const isLast = session.index === total - 1;
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'quiz-btn quiz-btn--primary';
    nextBtn.id = 'quiz-next-btn';
    nextBtn.innerHTML = `
      <span>${isLast ? 'Voir le bilan' : 'Question suivante'}</span>
      ${ICONS.arrowRight}
    `;
    nextBtn.addEventListener('click', () => {
      session.index += 1;
      session.selectedValue = null;
      session.validated = false;
      renderQuestion();
    });

    actionsRow.replaceChildren(nextBtn);
    nextBtn.focus({ preventScroll: true });
  }

  function renderSummary() {
    const total = session.questions.length;
    const score = session.results.filter((r) => r.isCorrect).length;
    const mistakes = session.results.filter((r) => !r.isCorrect);

    counterEl.textContent = 'Bilan';
    progressFillEl.style.width = '100%';

    // Calcul par compétence (dans l'ordre du cours)
    const statsByComp = currentQuiz.competences.map((comp) => {
      const items = session.results.filter((r) => r.question.competence === comp.id);
      const ok = items.filter((r) => r.isCorrect).length;
      return { comp, ok, total: items.length };
    }).filter((entry) => entry.total > 0);

    const toReview = statsByComp.filter((entry) => entry.ok < entry.total);

    let verdict = 'Les notions essentielles demandent encore de l’entraînement : reprends les conseils ci-dessous puis relance une série.';
    if (score === total) {
      verdict = 'Maîtrise complète sur cette série — toutes les compétences du chapitre sont validées.';
    } else if (score >= Math.ceil(total * 0.8)) {
      verdict = 'Très solide. Un rapide point sur les quelques erreurs suffira à consolider le chapitre.';
    } else if (score >= Math.ceil(total * 0.5)) {
      verdict = 'De bonnes bases. Consolide les points à retravailler ci-dessous avant une nouvelle série.';
    }

    const wrap = document.createElement('div');
    wrap.className = 'quiz-summary';

    // 1. Score global
    const scoreCard = document.createElement('div');
    scoreCard.className = 'summary-score-card';
    scoreCard.innerHTML = `
      <div class="summary-score-main">
        <span class="summary-score-label">Résultat de la série</span>
        <div class="summary-score-value">${score}<span class="summary-score-total"> / ${total}</span></div>
      </div>
      <p class="summary-verdict">${escapeHtml(verdict)}</p>
    `;
    wrap.appendChild(scoreCard);

    // 2. Détail visuel par compétence
    const compSection = document.createElement('section');
    compSection.className = 'summary-section';
    compSection.innerHTML = `<h4 class="summary-section-title">Détail par compétence</h4>`;

    const compList = document.createElement('div');
    compList.className = 'competence-breakdown';

    statsByComp.forEach(({ comp, ok, total: compTotal }) => {
      const isPerfect = ok === compTotal;
      const pct = compTotal > 0 ? Math.round((ok / compTotal) * 100) : 0;

      const row = document.createElement('div');
      row.className = 'comp-row';
      row.innerHTML = `
        <div class="comp-row-head">
          <span class="comp-name">${escapeHtml(comp.nom)}</span>
          <span class="comp-score ${isPerfect ? 'is-perfect' : 'is-needs-work'}">${ok} / ${compTotal}</span>
        </div>
        <div class="comp-bar-track" aria-hidden="true">
          <div class="comp-bar-fill ${isPerfect ? 'is-perfect' : ''}" style="width: ${pct}%"></div>
        </div>
      `;
      compList.appendChild(row);
    });

    compSection.appendChild(compList);
    wrap.appendChild(compSection);

    // 3. Points à retravailler (ou félicitations sobres si 10/10)
    const adviceSection = document.createElement('section');
    adviceSection.className = 'summary-section';
    adviceSection.innerHTML = `<h4 class="summary-section-title">${
      toReview.length > 0 ? 'Points à retravailler' : 'Bilan des compétences'
    }</h4>`;

    if (toReview.length === 0) {
      const perfect = document.createElement('div');
      perfect.className = 'perfect-banner';
      perfect.innerHTML = `
        ${ICONS.check}
        <span>Aucune erreur sur cette série : chaque compétence évaluée est maîtrisée. Tu peux lancer une nouvelle série pour confirmer sur d'autres questions.</span>
      `;
      adviceSection.appendChild(perfect);
    } else {
      const adviceList = document.createElement('div');
      adviceList.className = 'advice-list';

      toReview.forEach(({ comp, ok, total: compTotal }) => {
        const item = document.createElement('div');
        item.className = 'advice-item';
        item.innerHTML = `
          <p class="advice-item-title">${escapeHtml(comp.nom)} (${ok} / ${compTotal})</p>
          <p class="advice-item-text">${formatMathHtml(comp.conseil)}</p>
        `;
        adviceList.appendChild(item);
      });

      adviceSection.appendChild(adviceList);
    }
    wrap.appendChild(adviceSection);

    // 4. Détail des erreurs de la série
    if (mistakes.length > 0) {
      const details = document.createElement('details');
      details.className = 'mistakes-details';

      const summary = document.createElement('summary');
      summary.className = 'mistakes-summary';
      summary.innerHTML = `
        <span>Revoir le détail des erreurs (${mistakes.length})</span>
        ${ICONS.chevronDown}
      `;

      const list = document.createElement('div');
      list.className = 'mistakes-list';

      mistakes.forEach(({ question, given }) => {
        const comp = session.compMap.get(question.competence);
        const card = document.createElement('article');
        card.className = 'mistake-card';
        card.innerHTML = `
          <p class="mistake-comp">${escapeHtml(comp ? comp.nom : question.competence)}</p>
          <p class="mistake-prompt">${formatMathHtml(question.enonce)}</p>
          <div class="mistake-answers">
            <span class="mistake-given">Ta réponse : ${formatMathHtml(formatAnswerDisplay(question, given))}</span>
            <span class="mistake-expected">Bonne réponse : ${formatMathHtml(formatAnswerDisplay(question, question.reponse))}</span>
          </div>
          <p class="mistake-expl">${formatMathHtml(question.explication)}</p>
        `;
        list.appendChild(card);
      });

      details.append(summary, list);
      wrap.appendChild(details);
    }

    // 5. Actions finales
    const actions = document.createElement('div');
    actions.className = 'summary-actions';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'quiz-btn quiz-btn--primary';
    retryBtn.innerHTML = `
      ${ICONS.refresh}
      <span>Refaire une série (${total} nouvelles questions)</span>
    `;
    retryBtn.addEventListener('click', startNewSeries);

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'quiz-btn quiz-btn--secondary';
    doneBtn.textContent = 'Retour aux cours';
    doneBtn.addEventListener('click', close);

    actions.append(retryBtn, doneBtn);
    wrap.appendChild(actions);

    bodyEl.replaceChildren(wrap);
    bodyEl.scrollTop = 0;
    retryBtn.focus({ preventScroll: true });
  }

  // Fermeture au clic sur le bouton ou l'arrière-plan
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  // Raccourcis clavier dans la modale (Échap géré aussi par app.js)
  dialog.addEventListener('keydown', (event) => {
    if (!isOpen || !session) return;
    if (event.key === 'Enter' && session.validated) {
      const nextBtn = bodyEl.querySelector('#quiz-next-btn');
      if (nextBtn && document.activeElement !== closeBtn) {
        event.preventDefault();
        nextBtn.click();
      }
    }
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}
