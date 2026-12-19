window.Handbook ||= {};
Handbook.learning = function (main, esc) {
  // Storage can be blocked (private windows, strict settings); progress then lasts for the page view only.
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch {}
    },
  };
  const { concepts, chapters, questions, stages } = DATA;
  const known = new Set(concepts.map((c) => c.slug));
  const saved = (key) => new Set(JSON.parse(store.get(key) || '[]').filter((s) => known.has(s)));
  const passed = saved('gfg.passed');
  const review = saved('gfg.review');
  const group = (id) => concepts.filter((c) => c.category_id === id);
  const pending = (c) => !passed.has(c.slug) && !review.has(c.slug);
  const route = (c, reviewing = false) => '#/study/' + c.slug + (reviewing ? '/review' : '');
  const label = (id) => esc(chapters[id][0]);
  const stageOf = (id) => {
    const idx = stages.findIndex((s) => s.ids.includes(id));
    const themes = ['city', 'dusk', 'desert', 'dawn', 'snow', 'space'];
    return idx >= 0
      ? { index: idx, name: stages[idx].name, theme: stages[idx].theme || themes[idx % themes.length], tone: String((idx % 6) + 1) }
      : { index: 0, name: '', theme: 'city', tone: '1' };
  };
  const chapterIcon = (id) => {
    const path = chapters[id]?.[2];
    return path ? `<svg class="px-icon" viewBox="0 0 9 8" shape-rendering="crispEdges" aria-hidden="true"><path class="solid" d="${path}"/></svg>` : '';
  };
  const levelPill = (level) => {
    if (!level || !LEVEL_LABELS[level]) return '';
    return `<span class="level" data-level="${esc(level)}"><span class="level-steps" aria-hidden="true"><i></i><i></i><i></i></span>${LEVEL_LABELS[level]}</span>`;
  };
  const LEVEL_LABELS = { intro: 'Intro', core: 'Core', deep: 'Deep' };
  const PRESETS = [30, 45, 60, 90];
  const ICONS = {
    arrow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M9 4.5 12.5 8 9 11.5"/></svg>',
    back: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 8h-9M7 4.5 3.5 8 7 11.5"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>',
    cross: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5"/></svg>',
    clock: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>',
    shuffle: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 5h3l5 6h3M11.5 3l2 2-2 2M2.5 11h3l1.4-1.7M9.1 6.7 10.5 5h3M11.5 9l2 2-2 2"/></svg>',
    ext: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 3.5h6v6M12.5 3.5 6 10M9.5 12.5h-6v-6"/></svg>',
  };

  let timed = store.get('gfg.timed') === 'true';
  let seconds = Math.max(10, Math.min(3600, Math.round(Number(store.get('gfg.seconds')) || 45)));
  let interval;
  let scrollCleanup;

  function stop() {
    clearInterval(interval);
    interval = undefined;
    if (scrollCleanup) {
      scrollCleanup();
      scrollCleanup = undefined;
    }
  }

  function save() {
    store.set('gfg.passed', JSON.stringify([...passed]));
    store.set('gfg.review', JSON.stringify([...review]));
    document.querySelectorAll('[data-xp]').forEach((el) => (el.textContent = passed.size * 10 + ' XP'));
    window.dispatchEvent(new CustomEvent('gfg:progress'));
  }

  function shuffle(order) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  const deckKey = 'gfg.random';
  let deck = JSON.parse(sessionStorage.getItem(deckKey) || 'null');
  if (deck && !deck.remaining.every((s) => known.has(s))) deck = null;
  const randomRoute = () => '#/study/' + deck.remaining[0] + '/random';

  function startRandom(pool, title) {
    deck = { remaining: shuffle(pool.map((c) => c.slug)), total: pool.length, correct: 0, title };
    sessionStorage.setItem(deckKey, JSON.stringify(deck));
    location.hash = randomRoute();
  }

  function randomResult(correct) {
    deck.remaining.shift();
    if (correct) deck.correct++;
    if (!deck.remaining.length) {
      sessionStorage.removeItem(deckKey);
      return `<a class="button primary go" href="#/learn"><span>Shuffle complete · ${deck.correct}/${deck.total} correct</span>${ICONS.arrow}</a>`;
    }
    sessionStorage.setItem(deckKey, JSON.stringify(deck));
    return `<a class="button primary go" href="${randomRoute()}"><span>Next random lesson</span>${ICONS.arrow}</a>`;
  }

  const variants = JSON.parse(store.get('gfg.variants') || '{}');
  function bank(slug) {
    const base = questions[slug];
    return [base, ...(base.practice || [])];
  }

  function quiz(c, expired = false) {
    const items = bank(c.slug);
    const index = (variants[c.slug] || 0) % items.length;
    const { question, answers } = items[index];
    const order = shuffle([0, 1, 2]);
    const letters = ['A', 'B', 'C'];
    return `<section class="quiz check-card" data-quiz="${c.slug}" data-index="${index}">
      <div class="quiz-head">
        <p class="kicker">${expired ? 'Time’s up · Check your understanding' : `Check your understanding · ${esc(c.name)}`}</p>
        <h2 tabindex="-1">${esc(question)}</h2>
        <p class="instruction">Pick one answer · Press <kbd>A</kbd>–<kbd>C</kbd> or <kbd>1</kbd>–<kbd>3</kbd></p>
      </div>
      <div class="choices">${order
        .map(
          (id, pos) =>
            `<button type="button" data-answer="${id}"><kbd class="choice-key" aria-hidden="true">${letters[pos]}</kbd><span class="choice-text">${esc(answers[id])}</span></button>`,
        )
        .join('')}</div>
      <div class="feedback" role="status" tabindex="-1"></div>
    </section>`;
  }

  function onward(c, reviewing) {
    const list = reviewing ? concepts.filter((x) => review.has(x.slug)) : group(c.category_id);
    const after = concepts.indexOf(c);
    const eligible = list.filter((x) => x !== c && (reviewing || pending(x)));
    const follow = eligible.find((x) => concepts.indexOf(x) > after) || eligible[0];
    if (follow) return `<a class="button primary go" href="${route(follow, reviewing)}"><span>Next: ${esc(follow.name)}</span>${ICONS.arrow}</a>`;
    if (review.size) return `<a class="button primary go" href="#/learn/review"><span>Review mistakes (${review.size})</span>${ICONS.arrow}</a>`;
    const next = concepts.find(pending);
    return next
      ? `<a class="button primary go" href="#/learn/${next.category_id}"><span>Next chapter: ${label(next.category_id)}</span>${ICONS.arrow}</a>`
      : `<a class="button primary go" href="#/learn"><span>All lessons complete</span>${ICONS.arrow}</a>`;
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/INPUT|SELECT|TEXTAREA|CANVAS/.test(document.activeElement?.tagName || '')) return;
    const session = main.querySelector('.study-session');
    if (!session) return;
    const phase = session.dataset.phase;
    if (phase === 'question') {
      const map = { '1': 0, '2': 1, '3': 2, a: 0, b: 1, c: 2 };
      const idx = map[e.key.toLowerCase()];
      if (idx !== undefined) {
        const choice = session.querySelectorAll('.choices button[data-answer]')[idx];
        if (choice && !choice.disabled) {
          e.preventDefault();
          choice.click();
        }
      }
    } else if (phase === 'result' && e.key === 'Enter') {
      const active = document.activeElement;
      if (active && active !== document.body && !active.classList.contains('feedback') && !active.classList.contains('go')) return;
      const next = session.querySelector('.feedback .go');
      if (next) {
        e.preventDefault();
        next.click();
      }
    }
  });

  main.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('[data-copy-study-code]');
    if (copyBtn) {
      const code = copyBtn.closest('.apply-card')?.querySelector('pre')?.textContent ?? '';
      navigator.clipboard
        ?.writeText(code)
        .then(() => {
          copyBtn.textContent = 'Copied';
          setTimeout(() => (copyBtn.textContent = 'Copy'), 1500);
        })
        .catch(() => {});
      return;
    }

    const button = e.target.closest('[data-answer]');
    if (!button || button.disabled) return;
    const box = button.closest('[data-quiz]');
    if (!box || box.dataset.locked) return;
    box.dataset.locked = 'true';
    const slug = box.dataset.quiz;
    const c = concepts.find((x) => x.slug === slug);
    const correct = button.dataset.answer === '0';
    const earned = correct && !passed.has(slug);
    for (const choice of box.querySelectorAll('[data-answer]')) {
      choice.disabled = true;
      const right = choice.dataset.answer === '0';
      if (choice !== button && !right) continue;
      choice.classList.add(right ? 'right' : 'miss');
      const marker = document.createElement('small');
      marker.textContent = right && !correct ? 'Correct answer' : 'Your answer';
      choice.append(marker);
    }
    const items = bank(slug);
    const index = Number(box.dataset.index);
    const item = items[index];
    variants[slug] = correct ? (index + 1) % items.length : index;
    store.set('gfg.variants', JSON.stringify(variants));
    if (correct) {
      passed.add(slug);
      review.delete(slug);
    } else {
      review.add(slug);
    }
    save();

    const session = box.closest('.study-session');
    session.dataset.phase = 'result';
    const instr = box.querySelector('.instruction');
    if (instr) instr.hidden = true;

    // Unlock the collapsed reading notes now that the learner has answered.
    const recall = session.querySelector('.reading-recall');
    if (recall) {
      recall.removeAttribute('data-locked');
      const sum = recall.querySelector('summary');
      if (sum) sum.textContent = 'Review lesson notes';
    }

    const feedback = box.querySelector('.feedback');
    feedback.classList.add(correct ? 'success' : 'incorrect');
    feedback.innerHTML = `<div class="verdict">${correct ? ICONS.check : ICONS.cross}<strong>${
      correct ? 'Correct' + (earned ? ', +10 XP' : '') : 'Not quite'
    }</strong></div>
      <p>${esc(item.why)}</p>
      <div class="actions">${session.dataset.random === 'true' ? randomResult(correct) : onward(c, session.dataset.review === 'true')}
      ${correct && items.length > 1 && session.dataset.random !== 'true' ? '<button type="button" class="button" data-another>Try another question</button>' : ''}
      ${correct ? '' : '<a class="button" href="#/learn/review">Review mistakes</a>'}
      <a class="quiet ref-link" href="/lessons/${c.slug}/">Full lesson &amp; sources ${ICONS.ext}</a></div>`;

    const another = feedback.querySelector('[data-another]');
    if (another) {
      another.onclick = () => {
        session.dataset.phase = 'question';
        if (recall) {
          recall.open = false;
          recall.setAttribute('data-locked', 'true');
          const sum = recall.querySelector('summary');
          if (sum) sum.textContent = 'Lesson notes (unlocks after you answer)';
        }
        box.outerHTML = quiz(c, false);
        session.querySelector('.quiz h2')?.focus();
      };
    }
    feedback.focus({ preventScroll: true });
    if (feedback.getBoundingClientRect().bottom > innerHeight) feedback.scrollIntoView({ block: 'end' });
  });

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = String(totalSeconds % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function study(c, mode) {
    const reviewing = mode === 'review';
    const random = mode === 'random';
    if (random && deck?.remaining[0] !== c.slug) {
      location.replace(deck?.remaining.length ? randomRoute() : '#/learn');
      return;
    }
    const unit = c.category_id;
    const list = group(unit);
    const stage = stageOf(unit);
    const pos = random ? deck.total - deck.remaining.length + 1 : list.indexOf(c) + 1;
    const total = random ? deck.total : list.length;
    store.set('gfg.unit', unit);

    const levelBadge = levelPill(c.level);

    const readingSections = `
      ${c.whyTodayHtml ? `<section class="study-section"><h2>Why it matters today</h2><p>${c.whyTodayHtml}</p></section>` : ''}
      ${c.whenToUseHtml ? `<section class="study-section"><h2>When to use it</h2><p>${c.whenToUseHtml}</p></section>` : ''}
      ${
        c.mistakes?.length
          ? `<section class="study-section"><h2>${esc(c.mistakesTitle || 'Common mistakes')}</h2><ul class="study-list">${c.mistakes
              .map((item) => `<li>${item}</li>`)
              .join('')}</ul></section>`
          : ''
      }
      ${
        c.code
          ? `<section class="apply-card">
              <div class="apply-head"><h2>Core implementation</h2><button type="button" class="button" data-copy-study-code>Copy</button></div>
              <pre><code>${esc(c.code)}</code></pre>
            </section>`
          : ''
      }`;

    main.innerHTML = `<section class="study-session" data-stage="${reviewing ? 'review' : stage.tone}" data-random="${random}" data-review="${reviewing}" data-phase="read">
      <progress class="read-meter" data-read-fill max="1000" value="0" aria-hidden="true"></progress>
      <div class="session-top">
        <a class="session-back" href="#/learn/${reviewing ? 'review' : unit}">${ICONS.back}<span>${reviewing ? 'Review mistakes' : label(unit)}</span></a>
        <div class="session-pos">
          <span>${random ? `${esc(deck.title)} · ${pos}/${total}` : `Lesson ${pos} of ${total}`}</span>
          <progress class="session-bar" max="${total}" value="${pos}" aria-hidden="true"></progress>
        </div>
        <div class="session-controls">
          <div class="mode-switch" role="group" aria-label="Reading mode">
            <button type="button" data-session-mode="free" aria-pressed="${String(!timed)}">Own pace</button>
            <button type="button" data-session-mode="timed" aria-pressed="${String(timed)}">${ICONS.clock}<span>Timed ${seconds}s</span></button>
          </div>
          <b class="xp-pill" data-xp>${passed.size * 10} XP</b>
        </div>
      </div>

      <div class="clock" data-clock ${timed ? '' : 'hidden'}>
        <div class="clock-left">
          ${ICONS.clock}
          <b role="timer" data-clock-text>${formatTime(seconds)} left</b>
        </div>
        <progress data-clock-bar max="${seconds}" value="${seconds}" aria-label="Reading time remaining"></progress>
        <div class="clock-actions">
          <button type="button" class="button" data-pause-clock>Pause</button>
          <button type="button" class="button" data-extend-clock>+15s</button>
          <button type="button" class="button primary" data-ready><span>Ready</span>${ICONS.arrow}</button>
        </div>
      </div>

      <div class="reading" data-reading>
        <header class="reading-head">
          <p class="kicker">${reviewing ? 'Review queue' : `Stage ${stage.index + 1} · ${esc(stage.name)}`} · ${label(unit)}</p>
          <h1>${esc(c.name)}</h1>
          <p class="tagline">${c.taglineHtml ?? esc(c.tagline)}</p>
          <div class="reading-meta">
            ${levelBadge}
            ${c.deepDive ? '<span class="tag tag-deep">Deep dive</span>' : ''}
            <span>${c.minutes || 2} min read</span>
            <a class="ref-link" href="/lessons/${c.slug}/"><span>${c.deepDive ? 'Full deep dive' : 'Full lesson & sources'}</span>${ICONS.ext}</a>
          </div>
        </header>

        <div class="demo" data-slug="${c.slug}"></div>

        <div class="reading-prose">
          <p class="lead">${c.textHtml ?? esc(c.text)}</p>
          ${readingSections}
        </div>

        <section class="check-gate" data-check-gate>
          <div class="check-gate-copy">
            <p class="kicker">Check your understanding</p>
            <h2>Finished reading? Test what stuck.</h2>
            <p class="meta">${
              timed
                ? 'Answer before the timer ends — or wait for 0:00. Your notes fold away while you pick, then unlock right after.'
                : 'Your reading notes fold away while you answer so you test real recall, and unlock again right after.'
            }</p>
          </div>
          <div class="actions">
            <button type="button" class="button primary go" data-ready><span>Check your understanding</span>${ICONS.arrow}</button>
            <a class="button ref-link" href="/lessons/${c.slug}/"><span>Open full reference</span>${ICONS.ext}</a>
          </div>
        </section>
      </div>

      <div class="quiz-host" data-quiz-host hidden></div>
    </section>`;

    const root = main.querySelector('.study-session');
    const clockEl = root.querySelector('[data-clock]');
    const clockText = root.querySelector('[data-clock-text]');
    const clockBar = root.querySelector('[data-clock-bar]');
    const pauseBtn = root.querySelector('[data-pause-clock]');
    const extendBtn = root.querySelector('[data-extend-clock]');
    const readFill = root.querySelector('[data-read-fill]');
    const readingEl = root.querySelector('[data-reading]');
    const quizHost = root.querySelector('[data-quiz-host]');

    // Subtle reading progress fill as the learner scrolls through the lesson.
    const updateScrollFill = () => {
      if (!readingEl.isConnected || root.dataset.phase !== 'read') return;
      const rect = readingEl.getBoundingClientRect();
      const totalScroll = Math.max(1, readingEl.offsetHeight - window.innerHeight * 0.7);
      const passedScroll = Math.min(Math.max(0, -rect.top + window.innerHeight * 0.2), totalScroll);
      readFill.value = Math.round((passedScroll / totalScroll) * 1000);
    };
    window.addEventListener('scroll', updateScrollFill, { passive: true });
    scrollCleanup = () => window.removeEventListener('scroll', updateScrollFill);
    updateScrollFill();

    let remaining = seconds * 1000;
    let totalDuration = seconds;
    let deadline = performance.now() + remaining;
    let paused = false;

    function showQuestion(expired) {
      stop();
      if (!root.isConnected || root.dataset.phase !== 'read') return;
      document.body.classList.remove('noscroll');
      root.dataset.phase = 'question';
      clockEl.hidden = true;
      readFill.value = 1000;

      // Keep the reading material folded in a locked recall container so learners answer from memory,
      // and unlock it immediately after they submit their choice.
      const gate = readingEl.querySelector('[data-check-gate]');
      if (gate) gate.remove();
      const recall = document.createElement('details');
      recall.className = 'reading-recall';
      recall.setAttribute('data-locked', 'true');
      recall.innerHTML = `<summary>Lesson notes (unlocks after you answer)</summary><div class="recall-body"></div>`;
      recall.querySelector('summary').addEventListener('click', (ev) => {
        if (recall.hasAttribute('data-locked')) ev.preventDefault();
      });
      const prose = readingEl.querySelector('.reading-prose');
      if (prose) recall.querySelector('.recall-body').append(prose);
      readingEl.replaceWith(recall);

      quizHost.hidden = false;
      quizHost.innerHTML = quiz(c, expired);
      quizHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
      quizHost.querySelector('h2')?.focus({ preventScroll: true });
    }

    function tick() {
      if (!root.isConnected) return stop();
      if (paused) return;
      remaining = Math.max(0, deadline - performance.now());
      if (!remaining) return showQuestion(true);
      const n = Math.ceil(remaining / 1000);
      clockText.textContent = formatTime(n) + ' left';
      clockBar.max = totalDuration;
      clockBar.value = remaining / 1000;
      clockEl.classList.toggle('low', n <= 10);
      clockEl.classList.toggle('urgent', n <= 5);
    }

    function startClock() {
      clearInterval(interval);
      paused = false;
      totalDuration = seconds;
      remaining = seconds * 1000;
      deadline = performance.now() + remaining;
      clockEl.hidden = false;
      pauseBtn.textContent = 'Pause';
      interval = setInterval(tick, 100);
      tick();
    }

    function stopClock() {
      clearInterval(interval);
      interval = undefined;
      clockEl.hidden = true;
    }

    root.querySelectorAll('[data-ready]').forEach((b) => (b.onclick = () => showQuestion(false)));

    pauseBtn.onclick = () => {
      if (!paused) tick();
      paused = !paused;
      if (!paused) deadline = performance.now() + remaining;
      pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    };

    extendBtn.onclick = () => {
      if (!paused) tick();
      remaining += 15000;
      totalDuration = Math.max(totalDuration, Math.ceil(remaining / 1000));
      deadline = performance.now() + remaining;
      tick();
    };

    root.querySelectorAll('[data-session-mode]').forEach((btn) => {
      btn.onclick = () => {
        timed = btn.dataset.sessionMode === 'timed';
        store.set('gfg.timed', String(timed));
        root.querySelectorAll('[data-session-mode]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.sessionMode === 'timed') === timed)));
        if (root.dataset.phase === 'read') {
          if (timed) startClock();
          else stopClock();
        }
      };
    });

    if (timed) startClock();
  }

  function roadmap(arg) {
    const active = concepts.find(pending);
    const last = store.get('gfg.unit');
    const unit = Object.hasOwn(chapters, arg)
      ? arg
      : Object.hasOwn(chapters, last) && group(last).some(pending)
        ? last
        : active?.category_id || concepts[0].category_id;
    const reviewing = arg === 'review';
    const list = reviewing ? concepts.filter((c) => review.has(c.slug)) : group(unit);
    const target = (reviewing ? list[0] : list.find(pending)) || list.find((c) => review.has(c.slug));
    const doneIn = (lessons) => lessons.filter((c) => passed.has(c.slug)).length;
    const count = (lessons) => `${doneIn(lessons)}/${lessons.length}`;
    const status = (c) => (review.has(c.slug) ? 'Review' : passed.has(c.slug) ? 'Done' : c === target ? 'Next' : '');
    const stage = stageOf(unit);
    const unitDone = doneIn(list);
    const unitComplete = !reviewing && list.length > 0 && unitDone === list.length;
    const pct = Math.round((passed.size / concepts.length) * 100);
    const resume = deck?.remaining.length
      ? `<a class="button shuffle-resume" href="${randomRoute()}">Resume shuffle (${deck.remaining.length} left)</a>`
      : '';
    const start = target
      ? `<a href="${route(target, reviewing)}" class="button primary go"><span>${
          reviewing || review.has(target.slug) ? 'Review' : list.some((c) => passed.has(c.slug)) ? 'Continue' : 'Start'
        }: ${esc(target.name)}</span>${ICONS.arrow}</a>`
      : active
        ? `<a class="button primary go" href="#/learn/${active.category_id}"><span>Continue: ${label(active.category_id)}</span>${ICONS.arrow}</a>`
        : '<span class="complete-badge">All lessons complete</span>';

    const allChapterIds = stages.flatMap((s) => s.ids);
    const currentUnitIdx = allChapterIds.indexOf(unit);
    const nextChapterId = !reviewing && currentUnitIdx >= 0 ? allChapterIds[currentUnitIdx + 1] : undefined;
    const nextChapterStage = nextChapterId ? stageOf(nextChapterId) : undefined;
    const nextChapterLessons = nextChapterId ? group(nextChapterId) : [];

    main.innerHTML = `<section class="roadmap">
      <header class="study-hero">
        <div class="study-hero-copy">
          <p class="kicker">Study path</p>
          <h1 class="page-title">Read, play, check your understanding</h1>
          <p class="lead">
            Follow one focused chapter at a time across ${concepts.length} interactive lessons, then lock in what stuck with a quick check question.
            Progress syncs with <a href="/lessons/">the course</a>.
          </p>
        </div>

        <aside class="study-hub" aria-label="Progress and reading pace">
          <div class="hub-progress">
            <div class="hub-progress-row">
              <span><strong>${passed.size}</strong> of ${concepts.length} lessons (${pct}%)</span>
              <div class="course-pills">
                <b class="xp-pill" data-xp>${passed.size * 10} XP</b>
                ${review.size ? `<a class="review-pill" href="#/learn/review" ${reviewing ? 'aria-current="page"' : ''}>${review.size} to review</a>` : ''}
              </div>
            </div>
            <progress aria-label="Course completion" value="${passed.size}" max="${concepts.length}"></progress>
          </div>

          <div class="pace-box">
            <div class="pace-row">
              <span class="opt-label">Reading mode</span>
              <div class="mode-switch" role="group" aria-label="Reading mode">
                <button type="button" data-mode="free" aria-pressed="${String(!timed)}">Own pace</button>
                <button type="button" data-mode="timed" aria-pressed="${String(timed)}">${ICONS.clock}<span>Timed</span></button>
              </div>
            </div>
            <div class="timed-config" data-timed-config ${timed ? '' : 'hidden'}>
              <div class="preset-row" role="group" aria-label="Reading timer presets">
                ${PRESETS.map(
                  (sec) => `<button type="button" class="preset-btn" data-preset="${sec}" aria-pressed="${String(seconds === sec)}">${sec}s</button>`,
                ).join('')}
                <label class="duration"><input class="field" type="number" inputmode="numeric" min="10" max="3600" step="5" value="${seconds}" aria-label="Custom seconds"><span>sec</span></label>
              </div>
              <p class="meta">Read through the page before time runs out, then answer from recall.</p>
            </div>
          </div>
        </aside>
      </header>

      <nav class="stage-journey" aria-label="Six stages of the study path">
        ${stages
          .map((st, idx) => {
            const tone = String((idx % 6) + 1);
            const stageLessons = st.ids.flatMap((key) => group(key));
            const stageDone = doneIn(stageLessons);
            const isActive = !reviewing && st.ids.includes(unit);
            const isComplete = stageLessons.length > 0 && stageDone === stageLessons.length;
            const stageTarget = st.ids.find((key) => group(key).some(pending)) || st.ids[0];
            return `<a class="journey-stop" href="#/learn/${stageTarget}" data-stage="${tone}" ${isActive ? 'aria-current="step"' : ''} ${
              isComplete ? 'data-complete="true"' : ''
            }>
              <span class="journey-stop-top">
                <span class="journey-num">0${idx + 1}</span>
                <small>${stageDone}/${stageLessons.length}</small>
              </span>
              <strong class="journey-name">${esc(st.name)}</strong>
              <progress class="journey-bar" value="${stageDone}" max="${stageLessons.length}" aria-hidden="true"></progress>
            </a>`;
          })
          .join('')}
      </nav>

      <div class="path-grid">
        <select class="unit-picker field" aria-label="Chapter">
          ${reviewing ? '<option selected disabled>Review mistakes</option>' : ''}
          ${stages
            .map(
              (st) =>
                `<optgroup label="${esc(st.name)}">${st.ids
                  .map(
                    (key) =>
                      `<option value="${key}" ${!reviewing && unit === key ? 'selected' : ''}>${label(key)} (${count(group(key))})</option>`,
                  )
                  .join('')}</optgroup>`,
            )
            .join('')}
        </select>

        <nav class="path-nav" aria-label="Chapters">
          ${
            review.size
              ? `<a class="nav-review" href="#/learn/review" ${reviewing ? 'aria-current="page"' : ''}><span>Review mistakes</span><small>${review.size}</small></a>`
              : ''
          }
          ${stages
            .map((st, idx) => {
              const tone = String((idx % 6) + 1);
              const stageLessons = st.ids.flatMap((key) => group(key));
              const stageDone = doneIn(stageLessons);
              const isOpen = !reviewing && st.ids.includes(unit);
              return `<details class="nav-stage" data-stage="${tone}" ${isOpen ? 'open' : ''}>
                <summary>
                  <span class="nav-stage-name"><i class="stage-dot" aria-hidden="true"></i><span>${esc(st.name)}</span></span>
                  <small ${stageDone === stageLessons.length && stageLessons.length ? 'data-complete="true"' : ''}>${stageDone}/${stageLessons.length}</small>
                </summary>
                <div class="nav-chapters">${st.ids
                  .map((key) => {
                    const lessons = group(key);
                    const done = doneIn(lessons);
                    return `<a href="#/learn/${key}" ${!reviewing && unit === key ? 'aria-current="page"' : ''} ${
                      done === lessons.length ? 'data-complete="true"' : ''
                    }><span class="nav-ch-label">${chapterIcon(key)}<span>${label(key)}</span></span><small>${done}/${lessons.length}</small></a>`;
                  })
                  .join('')}</div>
              </details>`;
            })
            .join('')}
        </nav>

        <div class="trail" data-stage="${reviewing ? 'review' : stage.tone}">
          <header class="trail-head" ${unitComplete ? 'data-complete="true"' : ''}>
            <div class="trail-banner">
              <canvas class="scene" data-world-canvas data-world-theme="${reviewing ? 'cavern' : stage.theme}" data-world-seed="${stage.index + 2}" data-world-hero="true" aria-hidden="true"></canvas>
              <div class="trail-banner-scrim" aria-hidden="true"></div>
              <div class="trail-banner-meta">
                <span class="stage-tag">${reviewing ? 'Spaced review' : `Stage ${stage.index + 1} · ${esc(stage.name)}`}</span>
                <span class="unit-stat">${reviewing ? `${list.length} remaining` : `${unitDone} of ${list.length} done`}</span>
              </div>
            </div>

            <div class="trail-head-body">
              <div class="trail-title-row">
                ${!reviewing ? `<span class="trail-chapter-icon" aria-hidden="true">${chapterIcon(unit)}</span>` : ''}
                <div class="trail-title-copy">
                  <h2>${reviewing ? 'Review mistakes' : label(unit)}</h2>
                  <p class="meta">${reviewing ? 'Answer correctly to clear a lesson from your review queue.' : esc(chapters[unit][1])}</p>
                </div>
              </div>
              ${!reviewing ? `<progress class="unit-progress" aria-label="Chapter completion" value="${unitDone}" max="${list.length}"></progress>` : ''}
              <div class="trail-actions">
                <div class="actions">${start}${resume}</div>
                <div class="shuffle-inline">
                  <select class="field" aria-label="Shuffle lessons from" data-pool>
                    ${list.length ? `<option value="unit">${reviewing ? 'Review queue' : 'This chapter'}</option>` : ''}
                    <option value="all">All chapters</option>
                  </select>
                  <button type="button" class="button" data-shuffle>${ICONS.shuffle}<span>Shuffle</span></button>
                </div>
              </div>
            </div>
          </header>

          ${
            list.length
              ? `<ol class="steps">${list
                  .map((c, i) => {
                    const st = status(c);
                    const lvl = levelPill(c.level);
                    const mins = c.minutes ? `<span class="step-meta">${c.minutes} min</span>` : '';
                    const deep = c.deepDive ? '<span class="tag tag-deep">Deep dive</span>' : '';
                    const badgeText = st === 'Next' ? 'Up next' : st;
                    return `<li class="step-row" data-status="${st}">
                      <span class="step-rail" aria-hidden="true">
                        <b class="step-node">${st === 'Done' ? ICONS.check : i + 1}</b>
                      </span>
                      <a href="${route(c, reviewing)}" class="step" data-status="${st}">
                        <span class="step-body">
                          <span class="step-head">
                            <strong>${esc(c.name)}</strong>
                            ${badgeText ? `<small class="step-status">${badgeText}</small>` : ''}
                          </span>
                          <span class="step-tag">${c.taglineHtml ?? esc(c.tagline)}</span>
                          <span class="step-sub">${lvl}${deep}${mins}</span>
                        </span>
                        <span class="step-thumb" aria-hidden="true">
                          <canvas data-demo="${c.slug}" data-rate="12" width="320" height="200"></canvas>
                        </span>
                      </a>
                    </li>`;
                  })
                  .join('')}</ol>`
              : `<div class="empty-state"><strong>No mistakes to review.</strong><p>Every missed question has been cleared. Jump back into the study path to keep going.</p><a class="button primary" href="#/learn/${
                  active ? active.category_id : concepts[0].category_id
                }"><span>Back to study path</span>${ICONS.arrow}</a></div>`
          }

          ${
            nextChapterId
              ? `<a class="next-chapter-card" href="#/learn/${nextChapterId}" data-stage="${nextChapterStage.tone}">
                  <span class="next-chapter-icon" aria-hidden="true">${chapterIcon(nextChapterId)}</span>
                  <span class="next-chapter-copy">
                    <span class="next-chapter-kicker">Up next · Stage ${nextChapterStage.index + 1} · ${esc(nextChapterStage.name)}</span>
                    <strong>${label(nextChapterId)}</strong>
                    <span class="meta">${nextChapterLessons.length} lessons · ${esc(chapters[nextChapterId][1])}</span>
                  </span>
                  <span class="next-chapter-cta"><span>Open chapter</span>${ICONS.arrow}</span>
                </a>`
              : ''
          }

          <p class="page-foot">
            <a href="/lessons/#${reviewing ? (active ? active.category_id : concepts[0].category_id) : unit}">Browse this chapter in the Course →</a>
            ${review.size && !reviewing ? `<a href="#/learn/review">Review ${review.size} ${review.size === 1 ? 'mistake' : 'mistakes'}</a>` : ''}
            ${passed.size || review.size ? '<button type="button" class="quiet" data-reset>Reset progress</button>' : ''}
          </p>
        </div>
      </div>
    </section>`;

    main.querySelector('[data-shuffle]').onclick = () => {
      const all = main.querySelector('[data-pool]').value === 'all';
      startRandom(all ? concepts : list, all ? 'All chapters' : reviewing ? 'Review mistakes' : chapters[unit][0]);
    };

    const timedConfig = main.querySelector('[data-timed-config]');
    const input = timedConfig.querySelector('input');
    const presetBtns = [...timedConfig.querySelectorAll('[data-preset]')];

    function syncPresets() {
      presetBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.preset) === seconds)));
    }

    function syncMode() {
      main.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mode === 'timed') === timed)));
      timedConfig.hidden = !timed;
      syncPresets();
    }

    main.querySelectorAll('[data-mode]').forEach((b) => {
      b.onclick = () => {
        timed = b.dataset.mode === 'timed';
        store.set('gfg.timed', String(timed));
        syncMode();
      };
    });

    presetBtns.forEach((b) => {
      b.onclick = () => {
        seconds = Number(b.dataset.preset);
        input.value = String(seconds);
        store.set('gfg.seconds', String(seconds));
        syncPresets();
      };
    });

    input.oninput = () => {
      if (!input.value || !input.validity.valid) return;
      seconds = Math.max(10, Math.min(3600, Math.round(input.valueAsNumber)));
      store.set('gfg.seconds', String(seconds));
      syncPresets();
    };
    input.onchange = () => {
      input.value = String(seconds);
    };
    syncMode();

    main.querySelector('.unit-picker').onchange = (e) => {
      location.hash = '#/learn/' + e.target.value;
    };
  }

  return {
    roadmap,
    study,
    stop,
    passed,
    reset() {
      for (const slug of Object.keys(variants)) delete variants[slug];
      try {
        localStorage.removeItem('gfg.variants');
        localStorage.removeItem('gfg.unit');
      } catch {}
      passed.clear();
      review.clear();
      deck = null;
      sessionStorage.removeItem(deckKey);
      save();
    },
  };
};
