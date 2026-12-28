const $ = (id) => document.getElementById(id);

/* ───── estado ───── */
const state = { step: 0, method: 'pix', touched: false, result: null, confirmedId: null, stopPolling: null, link: null };
const values = { arrecadacao: '' };
COSTS.forEach(([k]) => (values[k] = ''));

const STEPS = ['Cálculo', 'Pagamento', 'Concluído'];
const LIST_PAGE_SIZE = 10;

/* Escopo vem do login: 0 = igreja (fixa), 1 = área (só as igrejas da sua área), 2 = nacional (todas) */
let session, scope, fixedChurch = null, churchSel, refSel;
const getChurch = () => (scope === 0 ? fixedChurch : churchSel?.value) ?? null;

/* ───── login ───── */
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = $('u').value.trim(), p = $('p').value;
  if (!u || !p) return toast('Preencha todos os campos', 'error');
  const btn = $('login-btn'); btn.disabled = true; btn.textContent = 'Entrando...';
  try { await login(u, p); $('view-login').hidden = true; startApp(); }
  catch (err) { toast(err.message, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Entrar'; }
});
$('logout').addEventListener('click', logout);

/* ───── esqueci minha senha ───── */
const showForgot = (on) => {
  $('login-form').hidden = on;
  $('forgot-form').hidden = !on;
  if (on) { $('fu').value = $('u').value; $('fu').focus(); }
};
$('forgot').addEventListener('click', () => showForgot(true));
$('forgot-back').addEventListener('click', () => showForgot(false));
$('forgot-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const u = $('fu').value.trim();
  if (!u) return toast('Informe seu usuário', 'error');
  const msg = `Olá! Esqueci minha senha do Sistema de Gestão da ICR. Meu usuário é: ${u}`;
  window.open(`https://wa.me/5521964297572?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
});

/* ───── requisitar cadastro ───── */
const REQUESTS = '/api/v1/access-requests';
let candidateId = null;
const requestMessage = (text) => { $('request-msg').textContent = text; $('request-msg').hidden = !text; };
const clearCandidates = () => { candidateId = null; $('request-list').hidden = $('request-send').hidden = $('request-new').hidden = $('request-phone').hidden = true; };
const showRequest = (on) => {
  $('login-form').hidden = on;
  $('request-box').hidden = !on;
  if (on) { $('request-form').hidden = false; $('new-form').hidden = true; requestMessage(''); clearCandidates(); $('rn').focus(); }
};
$('request').addEventListener('click', () => showRequest(true));
$('request-back').addEventListener('click', () => showRequest(false));

$('request-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('rn').value.trim();
  if (name.length < 3) return toast('Digite pelo menos 3 letras do nome', 'error');
  const btn = $('request-search'); btn.disabled = true;
  try {
    const found = await fetchApi(`${REQUESTS}/candidates?name=${encodeURIComponent(name)}`);
    clearCandidates();
    requestMessage(found.length ? '' : 'Ninguém encontrado com esse nome.');
    $('request-new').hidden = false;
    if (!found.length) return;
    // textContent/append: nomes vêm do banco e nunca viram HTML
    $('request-list').replaceChildren(el('legend', { textContent: 'Quem é você?' }), ...found.map((c) =>
      el('label', { className: 'candidate' },
        el('input', { type: 'radio', name: 'candidate', onchange: () => { candidateId = c.memberId; $('request-send').disabled = false; } }),
        el('span', {}, el('span', { textContent: c.name }), el('span', { className: 'muted small', textContent: `${c.churchName} · ${c.cellName}` })))));
    $('request-list').hidden = $('request-send').hidden = $('request-phone').hidden = false;
    $('request-send').disabled = true;
  } catch (err) { toast(err.message, 'error'); }
  finally { btn.disabled = false; }
});

$('request-send').addEventListener('click', async () => {
  const phone = $('rp').value;
  if (![10, 11].includes(phone.replace(/\D/g, '').length)) return toast('Informe seu WhatsApp com DDD', 'error');
  const btn = $('request-send'); btn.disabled = true;
  try {
    await fetchApi(REQUESTS, { method: 'POST', body: JSON.stringify({ memberId: candidateId, phone }) });
    clearCandidates();
    $('request-form').hidden = true;
    requestMessage('Pedido enviado. Depois de aprovado, a secretaria envia seu login para o WhatsApp informado.');
  } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
});

/* quem não se achou: envia os dados da própria família para a secretaria conferir */
let churchOptions = [];
const option = (value, text) => el('option', { value, textContent: text });
const fillCells = () => {
  const cells = churchOptions.find((c) => String(c.id) === $('n-church').value)?.cells ?? [];
  $('n-cell').replaceChildren(option('', 'Não sei'), ...cells.map((c) => option(c.id, c.name)));
};
$('n-church').addEventListener('change', fillCells);
$('n-married').addEventListener('change', (e) => { $('n-spouse').hidden = $('n-spouse').disabled = !e.target.checked; });
$('request-new').addEventListener('click', async () => {
  clearCandidates(); requestMessage('');
  $('request-form').hidden = true;
  $('new-form').hidden = false;
  $('n-name').value = $('rn').value.trim();
  try {
    churchOptions = await fetchApi(`${REQUESTS}/churches`);
    $('n-church').replaceChildren(option('', 'Selecione'), ...churchOptions.map((c) => option(c.id, c.name)));
    fillCells();
  } catch (err) { toast(err.message, 'error'); }
});
$('new-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const person = (p) => ({ name: $(`${p}-name`).value, birthDate: $(`${p}-birth`).value, phone: $(`${p}-phone`).value || null });
  const married = $('n-married').checked;
  const btn = $('new-send'); btn.disabled = true;
  try {
    await fetchApi(`${REQUESTS}/new-family`, { method: 'POST', body: JSON.stringify({
      gender: Number($('n-gender').value),
      requester: person('n'),
      spouse: married ? person('s') : null,
      weddingDate: (married && $('s-wedding').value) || null,
      churchId: Number($('n-church').value),
      cellId: Number($('n-cell').value) || null,
    }) });
    $('new-form').reset(); $('new-form').hidden = true;
    requestMessage('Pedido enviado. Depois de aprovado, a secretaria envia seu login para o WhatsApp informado.');
  } catch (err) { toast(err.message, 'error'); }
  finally { btn.disabled = false; }
});

/* ───── app ───── */
async function startApp() {
  session = getSession();
  scope = Number(session.scope ?? 0);
  $('view-app').hidden = false;
  $('user-name').textContent = getUser();

  await setupSelectors();

  $('costs').innerHTML = COSTS.map(([k, label]) => `
    <div><label for="${k}">${label}</label>
    <div class="money"><span aria-hidden="true">R$</span><input class="input" id="${k}" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0,00"></div></div>`).join('');

  ['arrecadacao', ...COSTS.map(([k]) => k)].forEach((k) =>
    $(k).addEventListener('input', (e) => { values[k] = e.target.value; state.link = null; renderSummary(); validate(); }));

  // Os botões vivem dentro do resumo (redesenhado a cada digitação): delegação de evento
  $('step-0').addEventListener('click', (e) => {
    if (e.target.closest('#to-checkout')) { state.touched = true; if (validate()) goTo(1); }
    else if (e.target.closest('#gen-link')) generateLink();
    else if (e.target.closest('#copy-link')) copyLink();
  });
  $('back').addEventListener('click', () => goTo(0));

  document.querySelectorAll('.method').forEach((b) => b.addEventListener('click', () => {
    state.method = b.dataset.method;
    document.querySelectorAll('.method').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    renderSummary(); renderCheckout();
  }));
  bindCardMasks();

  $('pay').addEventListener('click', pay);
  $('copy-pix').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(state.result.pixQrCode); toast('Código Pix copiado'); }
    catch { toast('Não foi possível copiar o código', 'error'); }
  });
  $('recheck').addEventListener('click', () => { $('recheck').hidden = true; startWaiting(); });
  $('again').addEventListener('click', reset);

  renderStepper(); renderSummary(); renderCheckout();
}

/* Igreja conforme o escopo + referências pendentes da igreja escolhida */
async function setupSelectors() {
  const onChurchChange = () => {
    refSel.reset();
    refSel.setDisabled(!getChurch());
    state.link = null; renderSummary(); validate();
  };

  refSel = createSmartSelect($('ss-ref'), {
    label: 'Referência (Mês)', required: true, placeholder: 'Selecione a referência', searchable: false,
    fetchItems: async (page) => {
      const res = await fetchApi(`/api/calculadora/references?churchId=${getChurch().id}&pageNumber=${page}&pageQuantity=${LIST_PAGE_SIZE}`);
      return (Array.isArray(res) ? res : []).map((r) => ({ id: r.id, name: r.name }));
    },
    onSelect: () => { state.link = null; renderSummary(); validate(); },
  });

  if (scope === 0) {
    // Usuário de igreja: a igreja vem do login e não pode ser trocada
    const host = $('ss-church');
    host.innerHTML = '<div class="label">Igreja *</div><div class="fixed-val"></div>';
    const box = host.querySelector('.fixed-val');
    if (!session.churchId) {
      box.textContent = 'Usuário sem igreja vinculada';
      refSel.setDisabled(true);
      toast('Seu usuário não está vinculado a uma igreja. Procure a federação.', 'error');
      return;
    }
    box.textContent = `Igreja #${session.churchId}`;
    fixedChurch = { id: session.churchId, name: box.textContent };
    try {
      const c = await fetchApi(`/api/churches/${session.churchId}`);
      if (c?.name) { fixedChurch.name = c.name; box.textContent = c.name; }
    } catch { /* mantém o rótulo com o número */ }
    refSel.setDisabled(false);
    return;
  }

  // Área (1): só as igrejas da própria área. Nacional (2): todas.
  const base = scope === 1 ? `/api/churches/federation/${session.federationId}` : '/api/churches';
  churchSel = createSmartSelect($('ss-church'), {
    label: scope === 1 ? 'Igreja (da sua área)' : 'Igreja', required: true, placeholder: 'Selecione a igreja',
    fetchItems: async (page, query) => {
      if (scope === 1 && !session.federationId) throw new Error('Seu usuário não está vinculado a uma área.');
      const p = new URLSearchParams({ pageNumber: page, pageQuantity: LIST_PAGE_SIZE });
      if (query.trim()) p.append('querySearch', query.trim());
      const res = await fetchApi(`${base}?${p}`);
      return (Array.isArray(res) ? res : []).map((c) => ({ id: c.id, name: c.name }));
    },
    onSelect: onChurchChange,
  });
  refSel.setDisabled(true);
}

/* ───── render ───── */
function renderStepper() {
  $('stepper').innerHTML = STEPS.map((label, i) => {
    const cls = i < state.step ? 'done' : i === state.step ? 'active' : '';
    const dot = i < state.step ? '✓' : i + 1;
    return `<li class="${cls}"${i === state.step ? ' aria-current="step"' : ''}><span class="dot">${dot}</span><span>${label}</span>${i < STEPS.length - 1 ? '<span class="bar" aria-hidden="true"></span>' : ''}</li>`;
  }).join('');
}

function goTo(step) {
  state.step = step;
  ['step-0', 'step-1', 'step-2'].forEach((id, i) => ($(id).hidden = i !== step));
  renderStepper(); renderSummary(); renderCheckout();
  window.scrollTo({ top: 0 });
}

const estimated = () => bruto(calcular(values).repasse, FEE_PERCENT[state.method]);

function row(label, value, cls = '', muted = false) {
  const div = document.createElement('div');
  if (cls) div.className = cls;
  const dt = document.createElement('dt'); dt.textContent = label; if (muted) dt.className = 'muted';
  const dd = document.createElement('dd'); dd.textContent = value;
  div.append(dt, dd);
  return div;
}

function el(tag, props = {}, ...children) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
}

function renderSummary() {
  const c = calcular(values);
  const church = getChurch(), ref = refSel?.value;
  document.querySelectorAll('[data-summary]').forEach((aside) => {
    aside.replaceChildren();
    aside.append(
      el('div', { className: 'muted small', textContent: 'Valor do repasse' }),
      el('div', { className: 'big num', textContent: brl(estimated()) }),
    );
    aside.lastChild.setAttribute('aria-live', 'polite');
    if (c.noMinimo) aside.append(el('p', { className: 'muted small', style: 'margin:4px 0 0', textContent: 'Valor mínimo de repasse aplicado.' }));
    const dl = el('dl', { className: 'sum' });
    dl.append(row('Arrecadação', brl(c.arrecadacao)), row('Despesas', `− ${brl(c.despesas)}`), row('Reserva (20%)', `− ${brl(c.reserva)}`), row('Saldo', brl(c.saldo), '', true));
    aside.append(dl);
    if (church || ref) {
      const ctx = el('div', { className: 'ctx' });
      if (church) ctx.append(el('div', { textContent: church.name }));
      if (ref) ctx.append(el('div', { textContent: ref.name }));
      aside.append(ctx);
    }
    if (aside.closest('#step-0')) {
      aside.append(el('button', { id: 'to-checkout', className: 'btn btn-primary btn-block', style: 'margin-top:20px', textContent: 'Ir para o pagamento →' }));
      aside.lastChild.setAttribute('data-enter-submit', '');
      aside.append(el('button', { id: 'gen-link', className: 'btn btn-block', textContent: 'Gerar link para o tesoureiro' }));
      if (state.link) aside.append(linkBox());
    }
  });
}

function linkBox() {
  const { url, expires, church, ref } = state.link;
  const msg = `Repasse ${ref} - ${church}. Pague por este link (sem login): ${url}`;
  const box = el('div', { className: 'linkbox' });
  box.append(
    el('div', { className: 'small', style: 'font-weight:600', textContent: 'Link de pagamento pronto' }),
    el('div', { className: 'muted small', textContent: `Vale até ${new Date(expires).toLocaleDateString('pt-BR')}. Qualquer pessoa com o link paga, sem login.` }),
  );
  const input = el('input', { className: 'input', readOnly: true, value: url, id: 'link-url' });
  input.setAttribute('aria-label', 'Link de pagamento');
  input.addEventListener('focus', () => input.select());
  box.append(input, el('div', { className: 'row' },
    el('button', { id: 'copy-link', className: 'btn btn-primary', textContent: 'Copiar link' }),
    el('a', { className: 'btn', target: '_blank', rel: 'noopener', textContent: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(msg)}` }),
  ));
  return box;
}

function renderCheckout() {
  const card = state.method === 'card';
  $('card-fields').hidden = !(card && MP_PUBLIC_KEY);
  $('card-warn').hidden = !(card && !MP_PUBLIC_KEY);
  $('pay').disabled = card && !MP_PUBLIC_KEY;
  $('pay').textContent = card ? `Pagar ${brl(estimated())}` : 'Gerar Pix';
}

function validate() {
  const c = calcular(values);
  const errs = { church: !getChurch(), ref: !refSel?.value };
  $('err-church').hidden = !(state.touched && errs.church);
  $('err-ref').hidden = !(state.touched && errs.ref);
  return !Object.values(errs).some(Boolean);
}

/* ───── link para o tesoureiro ───── */
function payload() {
  return {
    churchId: Number(getChurch().id), reference: Number(refSel.value.id), arrecadacao: num(values.arrecadacao),
    ...Object.fromEntries(COSTS.map(([k]) => [k, num(values[k])])),
  };
}

async function generateLink() {
  state.touched = true;
  if (!validate()) return;
  const btn = $('gen-link'); btn.disabled = true; btn.textContent = 'Gerando…';
  try {
    const res = await fetchApi('/api/calculadora/link', { method: 'POST', body: JSON.stringify(payload()) });
    const url = new URL('pagar.html', location.href);
    url.searchParams.set('t', res.token);
    state.link = { url: url.href, expires: res.expiresAt, church: getChurch().name, ref: refSel.value.name };
    renderSummary();
  } catch (err) {
    toast(err.message || 'Erro ao gerar o link', 'error');
    btn.disabled = false; btn.textContent = 'Gerar link para o tesoureiro';
  }
}

async function copyLink() {
  try { await navigator.clipboard.writeText(state.link.url); toast('Link copiado'); }
  catch { $('link-url')?.select(); toast('Selecione e copie o link manualmente', 'error'); }
}

/* ───── pagamento ───── */
async function pay() {
  const email = $('email').value.trim();
  if (location.hostname !== 'localhost' && !/^\S+@\S+\.\S+$/.test(email)) return toast('Informe um e-mail válido para o pagador', 'error');
  const btn = $('pay'), label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Processando…';
  try {
    const cardData = state.method === 'card' ? await buildCardPayload() : {};
    const res = await fetchApi('/api/calculadora/repasse', {
      method: 'POST',
      body: JSON.stringify({ ...payload(), method: state.method, payerEmail: email, ...cardData }),
    });
    state.result = res;
    if (res.repassId) { state.confirmedId = res.repassId; showDone(); }
    else showAwaiting();
  } catch (err) {
    toast(err.message || 'Erro ao criar o pagamento', 'error');
  } finally {
    btn.disabled = false; btn.textContent = label; renderCheckout();
  }
}

function showAwaiting() {
  const r = state.result;
  $('checkout-form').hidden = true; $('awaiting').hidden = false;
  const pix = !!r.pixQrCodeBase64;
  $('await-pix').hidden = !pix; $('await-card').hidden = pix;
  if (pix) {
    $('pix-amount').textContent = brl(r.valorCobrado);
    $('pix-qr').src = `data:image/png;base64,${r.pixQrCodeBase64}`;
    $('copy-pix').hidden = !r.pixQrCode;
  }
  startWaiting();
}

/* O Pix (ou cartão em análise) é confirmado por webhook: consulta se o repasse já foi registrado. */
async function checkRepass() {
  try {
    const s = await fetchApi(`/api/calculadora/status?churchId=${getChurch().id}&reference=${refSel.value.id}`);
    if (s.paid) { state.confirmedId = s.repassId; showDone(); return true; }
  } catch { /* tenta no próximo ciclo */ }
  return false;
}

function startWaiting() {
  state.stopPolling?.();
  $('await-spin').hidden = false;
  $('await-text').textContent = 'Aguardando confirmação do pagamento…';
  state.stopPolling = startPolling(checkRepass, () => {
    $('await-spin').hidden = true;
    $('await-text').textContent = 'Ainda não recebemos a confirmação. O repasse será registrado automaticamente assim que o pagamento for aprovado.';
    $('recheck').hidden = false;
  });
}

function showDone() {
  state.stopPolling?.();
  const dl = $('done-sum'); dl.replaceChildren();
  const r = state.result, c = calcular(values);
  dl.append(
    row('Igreja', getChurch().name), row('Referência', refSel.value.name),
    row('Valor do repasse', brl(r?.valorCobrado ?? estimated()), 'strong'),
  );
  if (state.confirmedId) dl.append(row('Repasse nº', String(state.confirmedId), '', true));
  goTo(2);
}

function reset() {
  state.stopPolling?.();
  Object.keys(values).forEach((k) => { values[k] = ''; const i = $(k); if (i) i.value = ''; });
  churchSel?.reset(); refSel.reset(); refSel.setDisabled(scope !== 0);
  ['cc-number', 'cc-name', 'cc-exp', 'cc-cvv', 'cc-cpf'].forEach((id) => ($(id).value = ''));
  Object.assign(state, { touched: false, result: null, confirmedId: null, link: null });
  $('checkout-form').hidden = false; $('awaiting').hidden = true; $('recheck').hidden = true;
  validate(); goTo(0);
}

if (getToken()) startApp(); else $('view-login').hidden = false;
