// Página pública do link: o token (?t=) assinado pela API é a credencial; não há login.
const $ = (id) => document.getElementById(id);
const token = new URLSearchParams(location.search).get('t');
const LINK = token ? `/api/calculadora/link/${encodeURIComponent(token)}` : null;

let info = null, method = 'pix', result = null, stopPolling = null;

function row(label, value, cls = '', muted = false) {
  const div = document.createElement('div');
  if (cls) div.className = cls;
  const dt = document.createElement('dt'); dt.textContent = label; if (muted) dt.className = 'muted';
  const dd = document.createElement('dd'); dd.textContent = value;
  div.append(dt, dd);
  return div;
}

function show(which) {
  ['state-msg', 'state-pay', 'state-done'].forEach((id) => ($(id).hidden = id !== which));
}

function fail(text) {
  show('state-msg');
  $('state-text').textContent = text;
}

function showDone(repassId, already) {
  stopPolling?.();
  $('done-title').textContent = already ? 'Este repasse já foi pago' : 'Repasse registrado';
  if (already) $('done-sub').textContent = 'O repasse desta referência já consta no sistema. Não é preciso pagar novamente.';
  const dl = $('done-sum'); dl.replaceChildren();
  dl.append(row('Igreja', info.churchName), row('Referência', info.referenceName), row('Valor do repasse', brl(result?.valorCobrado ?? bruto(info.valorRepasse, FEE_PERCENT[method])), 'strong'));
  if (repassId) dl.append(row('Repasse nº', String(repassId), '', true));
  show('state-done');
}

function renderPay() {
  $('p-church').textContent = info.churchName;
  $('p-ref').textContent = info.referenceName;
  const total = bruto(info.valorRepasse, FEE_PERCENT[method]); // a taxa já vai embutida no valor
  $('p-value').textContent = brl(total);
  const dl = $('p-sum'); dl.replaceChildren();
  dl.append(
    row('Arrecadação', brl(info.arrecadacao)),
    row('Despesas', `− ${brl(COSTS.reduce((s, [k]) => s + (info[k] || 0), 0))}`),
    row('Reserva (20%)', `− ${brl(info.reserva)}`),
  );
  const card = method === 'card';
  $('card-fields').hidden = !(card && MP_PUBLIC_KEY);
  $('card-warn').hidden = !(card && !MP_PUBLIC_KEY);
  $('pay').disabled = card && !MP_PUBLIC_KEY;
  $('pay').textContent = card ? `Pagar ${brl(total)}` : 'Gerar Pix';
}

async function pay() {
  const email = $('email').value.trim();
  if (location.hostname !== 'localhost' && !/^\S+@\S+\.\S+$/.test(email)) return toast('Informe um e-mail válido', 'error');
  const btn = $('pay'), label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Processando…';
  try {
    const cardData = method === 'card' ? await buildCardPayload() : {};
    result = await fetchApi(`${LINK}/pagar`, { method: 'POST', body: JSON.stringify({ method, payerEmail: email, ...cardData }) });
    if (result.repassId) return showDone(result.repassId, false);
    $('checkout-form').hidden = true; $('awaiting').hidden = false;
    const pix = !!result.pixQrCodeBase64;
    $('await-pix').hidden = !pix; $('await-card').hidden = pix;
    if (pix) {
      $('pix-amount').textContent = brl(result.valorCobrado);
      $('pix-qr').src = `data:image/png;base64,${result.pixQrCodeBase64}`;
      $('copy-pix').hidden = !result.pixQrCode;
    }
    wait();
  } catch (err) {
    toast(err.message || 'Erro ao criar o pagamento', 'error');
  } finally {
    btn.disabled = false; renderPay();
  }
}

async function check() {
  try {
    const s = await fetchApi(`${LINK}/status`);
    if (s.paid) { showDone(s.repassId, false); return true; }
  } catch { /* tenta de novo */ }
  return false;
}

function wait() {
  stopPolling?.();
  $('await-spin').hidden = false;
  $('await-text').textContent = 'Aguardando confirmação do pagamento…';
  stopPolling = startPolling(check, () => {
    $('await-spin').hidden = true;
    $('await-text').textContent = 'Ainda não recebemos a confirmação. O repasse será registrado automaticamente assim que o pagamento for aprovado.';
    $('recheck').hidden = false;
  });
}

async function init() {
  if (!token) return fail('Link inválido. Peça um novo link à federação.');
  try {
    info = await fetchApi(LINK);
  } catch (err) {
    return fail(err.message || 'Não foi possível abrir este link.');
  }
  if (info.paid) return showDone(null, true);

  document.querySelectorAll('.method').forEach((b) => b.addEventListener('click', () => {
    method = b.dataset.method;
    document.querySelectorAll('.method').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    renderPay();
  }));
  bindCardMasks();
  $('pay').addEventListener('click', pay);
  $('copy-pix').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(result.pixQrCode); toast('Código Pix copiado'); }
    catch { toast('Não foi possível copiar o código', 'error'); }
  });
  $('recheck').addEventListener('click', () => { $('recheck').hidden = true; wait(); });
  renderPay();
  show('state-pay');
}

init();
