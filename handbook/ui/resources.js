window.Handbook ||= {};
Handbook.resources = function (main, { esc, refHtml, shelf, KIND }) {
  const { concepts, chapters } = DATA;
  const bySlug = Object.fromEntries(concepts.map((c) => [c.slug, c]));
  const saved = new Set(
    (() => {
      try {
        return JSON.parse(localStorage.getItem('gfg.saved') || '[]');
      } catch {
        return [];
      }
    })(),
  );
  const ext = (url, title) => `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)}</a>`;
  const option = (key, title) => `<option value="${esc(key)}">${esc(title)}</option>`;
  const chapterOptions = Object.entries(chapters)
    .map(([id, [title]]) => option(id, title))
    .join('');
  const link = (c, where = '') => `<a href="/lessons/${c.slug}/">${esc(c.name)}</a>${where ? ` (${esc(where)})` : ''}`;
  const links = (list, where = {}) =>
    `<p class="resource-links">Lessons: ${list
      .slice(0, 3)
      .map((c) => link(c, where[c.slug]))
      .join(', ')}${
      list.length > 3
        ? ` <button class="quiet" data-reveal>and ${list.length - 3} more</button><span hidden>, ${list
            .slice(3)
            .map((c) => link(c, where[c.slug]))
            .join(', ')}</span>`
        : ''
    }</p>`;
  const tabs = { sources: 'Papers and talks', library: 'Books', cases: 'Case studies' };
  const pages = { sources: '/sources/', library: '/books/', cases: '/case-studies/' };
  const config = {
    sources: ['Sources', 'The research, talks and guides behind each lesson.', 'Title, author, year or DOI'],
    library: ['Books', 'Every book the lessons cite, with the lessons that cite it.', 'Title, author or ISBN'],
  };

  function rowsFor(view) {
    if (view === 'sources') {
      const index = new Map();
      for (const c of concepts) {
        for (const r of c.refs) {
          const key = r.doi || r.url;
          if (!index.has(key)) index.set(key, { ...r, key, lessons: [], refs: [] });
          const row = index.get(key);
          row.refs.push({ c, r });
          if (!row.lessons.includes(c)) row.lessons.push(c);
          row.first ||= r.first;
        }
      }
      return [...index.values()];
    }
    return shelf().map((b) => ({ ...b, key: b.url, lessons: b.cited.map((id) => bySlug[id]).filter(Boolean) }));
  }

  function render(view, arg) {
    const [title, desc, placeholder] = config[view];
    const rows = rowsFor(view);
    const sources = view === 'sources';
    const books = view === 'library';
    const extra = sources
      ? `<select class="field" name="type" aria-label="Source type"><option value="">All formats</option>${[...new Set(rows.map((r) => r.kind))]
          .sort()
          .map((k) => option(k, KIND[k] || k))
          .join('')}</select>`
      : '';
    main.innerHTML = `<section class="resources"><header class="page-head"><h1>${title}</h1><p class="lead">${desc}</p></header>
      <nav class="segments" aria-label="Source types">${Object.entries(tabs)
        .map(([key, name]) => `<a href="${pages[key]}" ${key === view ? 'aria-current="page"' : ''}>${name}</a>`)
        .join('')}</nav>
      <div class="filters"><input class="field" type="search" aria-label="Filter ${view}" placeholder="${placeholder}">${extra}
      <select class="field" name="chapter" aria-label="Chapter"><option value="">All chapters</option>${chapterOptions}</select></div>
      <div class="resource-tools">
      <select class="field" aria-label="Sort results" name="sort"><option value="">Most cited</option><option value="year">Newest first</option><option value="az">A–Z</option></select>
      <label><input type="checkbox" name="recommended">${books ? 'Free online' : 'Best first reads'}</label>
      <label><input type="checkbox" name="saved">Saved</label>
      <button class="quiet" data-clear>Clear</button><span role="status"></span></div>
      <div class="results"></div><button class="button more-sources">Show more</button></section>`;

    const root = main.querySelector('.resources');
    const get = (name) => root.querySelector('[name=' + name + ']');
    const input = root.querySelector('input');
    const more = root.querySelector('.more-sources');
    const results = root.querySelector('.results');

    if (books && arg) {
      try {
        input.value = decodeURIComponent(arg);
      } catch {
        input.value = arg;
      }
    }

    let filtered, shown, terms;
    const matches = (text) => terms.every((t) => text.toLowerCase().includes(t));

    function content(row) {
      if (sources) {
        const chapter = get('chapter').value;
        const r =
          row.refs.find(
            (x) =>
              (!chapter || x.c.category_id === chapter) &&
              (!get('recommended').checked || x.r.first) &&
              matches([x.r.title, x.r.by, x.r.why, x.r.where, x.c.name].join(' ')),
          )?.r ||
          row.refs.find((x) => x.c.category_id === chapter)?.r ||
          row;
        return refHtml(r) + links(row.lessons);
      }
      return `<h2>${ext(row.url, row.title)}</h2><p class="meta">${[row.by, row.year, row.publisher, row.free && 'Free online']
        .filter(Boolean)
        .map(esc)
        .join(' · ')}</p><p>${esc(row.blurb || '')}</p>${links(row.lessons, row.where)}`;
    }

    function append() {
      const page = filtered.slice(shown, shown + 24);
      results.insertAdjacentHTML(
        'beforeend',
        page
          .map(
            (row) =>
              `<article>${content(row)}<button class="quiet" data-save="${esc(row.key)}" aria-pressed="${saved.has(row.key)}">${
                saved.has(row.key) ? 'Saved' : 'Save'
              }</button></article>`,
          )
          .join(''),
      );
      shown += page.length;
      more.hidden = shown >= filtered.length;
    }

    function filter() {
      terms = input.value.toLowerCase().trim().split(/\s+/);
      filtered = rows.filter((r) => {
        if (get('saved').checked && !saved.has(r.key)) return false;
        if (
          get('recommended')?.checked &&
          !(books ? r.free : r.refs.some((x) => x.r.first && (!get('chapter').value || x.c.category_id === get('chapter').value)))
        )
          return false;
        if (get('type')?.value && r.kind !== get('type').value) return false;
        if (get('chapter').value && !r.lessons.some((c) => c.category_id === get('chapter').value)) return false;
        return matches(
          [
            r.title,
            r.by,
            r.isbn,
            r.blurb,
            r.publisher,
            r.year,
            r.venue,
            r.doi,
            ...(r.refs || []).map(({ r: ref }) => ref.where + ' ' + ref.why),
            ...r.lessons.map((c) => c.name + ' ' + (c.terms || []).join(' ')),
          ].join(' '),
        );
      });
      const sort = get('sort')?.value;
      if (sort === 'az') filtered.sort((a, b) => a.title.localeCompare(b.title));
      else if (sort === 'year') filtered.sort((a, b) => (parseInt(b.year) || 0) - (parseInt(a.year) || 0));
      else filtered.sort((a, b) => b.lessons.length - a.lessons.length);
      shown = 0;
      results.replaceChildren();
      root.querySelector('[role=status]').textContent = filtered.length + ' of ' + rows.length;
      if (!filtered.length) results.innerHTML = '<p>No matches. Try a shorter search or reset the filters.</p>';
      append();
    }

    root.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && input.value) {
        e.preventDefault();
        input.value = '';
        filter();
      }
    });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b === more) return append();
      if ('reveal' in b.dataset) {
        b.nextElementSibling.hidden = false;
        b.remove();
      }
      if (b.hasAttribute('data-clear')) {
        root.querySelectorAll('input,select').forEach((el) => {
          el.value = '';
          el.checked = false;
        });
        filter();
      }
      if (b.dataset.save) {
        const key = b.dataset.save;
        if (saved.has(key)) saved.delete(key);
        else saved.add(key);
        try {
          localStorage.setItem('gfg.saved', JSON.stringify([...saved]));
        } catch {}
        b.setAttribute('aria-pressed', String(saved.has(key)));
        b.textContent = saved.has(key) ? 'Saved' : 'Save';
        if (get('saved').checked) filter();
      }
    });
    filter();
  }
  return render;
};
