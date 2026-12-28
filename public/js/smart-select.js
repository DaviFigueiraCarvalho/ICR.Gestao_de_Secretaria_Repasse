// SmartSelect vanilla: busca com debounce, paginação por scroll e navegação por teclado.
const DEBOUNCE_MS = 300;
const PAGE_SIZE = 10;

function createSmartSelect(host, { label, required = false, placeholder = 'Selecione...', searchable = true, fetchItems, onSelect }) {
  const uid = `ss-${Math.random().toString(36).slice(2, 8)}`;
  host.classList.add('ss');
  host.innerHTML = `
    <label id="${uid}-l" for="${uid}-t">${label}${required ? ' *' : ''}</label>
    <button type="button" id="${uid}-t" class="ss-trigger empty" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${uid}-l ${uid}-t"></button>
    <div class="ss-panel" hidden>
      ${searchable ? `<input class="ss-search" type="text" role="combobox" aria-controls="${uid}-list" aria-expanded="true" aria-label="Buscar ${label.toLowerCase()}" placeholder="Buscar ${label.toLowerCase()}" autocomplete="off">` : ''}
      <ul class="ss-list" id="${uid}-list" role="listbox" aria-labelledby="${uid}-l"></ul>
    </div>`;
  const trigger = host.querySelector('.ss-trigger');
  const panel = host.querySelector('.ss-panel');
  const search = host.querySelector('.ss-search');
  const list = host.querySelector('.ss-list');
  trigger.textContent = placeholder;

  let items = [], page = 1, hasMore = true, loading = false, query = '', error = '', active = -1, selected = null, timer = null, token = 0;

  const msg = (text, cls = '') => { const li = document.createElement('li'); li.className = `msg ${cls}`; li.setAttribute('role', 'presentation'); li.textContent = text; return li; };

  function render() {
    list.replaceChildren();
    if (error) list.append(msg(error, 'err'));
    else if (loading && !items.length) list.append(msg('Carregando...'));
    else if (!items.length) list.append(msg(query.trim() ? 'Nenhum resultado encontrado.' : searchable ? 'Digite para buscar...' : 'Nenhum item disponível.'));
    items.forEach((it, i) => {
      const li = document.createElement('li');
      li.id = `${uid}-o${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.textContent = it.name;
      li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(it); });
      list.append(li);
    });
    if (loading && items.length) list.append(msg('Carregando mais...'));
    (search ?? trigger).setAttribute('aria-activedescendant', active >= 0 ? `${uid}-o${active}` : '');
  }

  async function load(reset) {
    const my = ++token;
    if (reset) { page = 1; items = []; hasMore = true; active = -1; }
    loading = true; error = ''; render();
    try {
      const got = await fetchItems(page, query);
      if (my !== token) return;
      hasMore = got.length >= PAGE_SIZE;
      items = reset ? got : items.concat(got);
      if (reset && items.length) active = 0;
    } catch (e) {
      if (my !== token) return;
      error = e instanceof Error ? e.message : 'Erro ao carregar itens';
    } finally {
      if (my === token) { loading = false; render(); }
    }
  }

  function open() {
    panel.hidden = false; trigger.setAttribute('aria-expanded', 'true');
    query = ''; if (search) search.value = '';
    load(true);
    (search ?? list).focus?.();
  }
  function close(refocus = true) {
    panel.hidden = true; trigger.setAttribute('aria-expanded', 'false');
    clearTimeout(timer);
    if (refocus) trigger.focus();
  }
  function choose(it) {
    selected = it;
    trigger.textContent = it.name; trigger.classList.remove('empty');
    close(); onSelect?.(it);
    window.nextField?.(trigger)?.focus();
  }
  function move(delta) {
    if (!items.length) return;
    active = (active + delta + items.length) % items.length;
    render(); list.children[active]?.scrollIntoView({ block: 'nearest' });
  }

  trigger.addEventListener('click', () => (panel.hidden ? open() : close()));
  trigger.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && panel.hidden) { e.preventDefault(); open(); } });
  search?.addEventListener('input', () => {
    query = search.value; clearTimeout(timer);
    timer = setTimeout(() => load(true), DEBOUNCE_MS);
  });
  host.addEventListener('keydown', (e) => {
    if (panel.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(items[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  list.addEventListener('scroll', () => {
    if (hasMore && !loading && list.scrollHeight - list.scrollTop - list.clientHeight < 100) { page += 1; load(false); }
  });
  document.addEventListener('mousedown', (e) => { if (!panel.hidden && !host.contains(e.target)) close(false); });

  return {
    get value() { return selected; },
    setDisabled(d) { trigger.disabled = d; if (d) close(false); },
    reset() { selected = null; close(false); trigger.textContent = placeholder; trigger.classList.add('empty'); },
  };
}
