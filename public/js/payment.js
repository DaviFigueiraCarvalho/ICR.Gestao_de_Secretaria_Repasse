// Código de pagamento compartilhado entre o app (com login) e a página pública do link.
const MP_PUBLIC_KEY = (window.ICR_CONFIG && window.ICR_CONFIG.mpPublicKey) || '';
const POLL_INTERVAL_MS = 5000;
const POLL_MAX_MS = 10 * 60 * 1000;

function toast(text, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), 5000);
}

function loadMercadoPagoSdk() {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://sdk.mercadopago.com/js/v2'; s.async = true;
    s.onload = resolve; s.onerror = () => reject(new Error('Não foi possível carregar o Mercado Pago'));
    document.head.append(s);
  });
}

/** Lê os campos #cc-* e devolve { cardToken, paymentMethodId } gerados pelo MercadoPago.js. */
async function buildCardPayload() {
  await loadMercadoPagoSdk();
  const mp = new window.MercadoPago(MP_PUBLIC_KEY, { locale: 'pt-BR' });
  const val = (id) => document.getElementById(id).value;
  const digits = val('cc-number').replace(/\D/g, '');
  const [mm, yy] = val('cc-exp').split('/');
  const cvv = val('cc-cvv'), holder = val('cc-name').trim(), cpf = val('cc-cpf').replace(/\D/g, '');
  if (digits.length < 13 || !mm || !yy || cvv.length < 3 || !holder || cpf.length !== 11) throw new Error('Confira os dados do cartão.');
  const methods = await mp.getPaymentMethods({ bin: digits.slice(0, 8) });
  const paymentMethodId = methods?.results?.[0]?.id;
  if (!paymentMethodId) throw new Error('Bandeira do cartão não reconhecida.');
  const tk = await mp.createCardToken({
    cardNumber: digits, cardholderName: holder, cardExpirationMonth: mm.padStart(2, '0'),
    cardExpirationYear: yy.length === 2 ? `20${yy}` : yy, securityCode: cvv,
    identificationType: 'CPF', identificationNumber: cpf,
  }).catch((e) => { throw new Error(typeof e === "string" ? e : e?.message || e?.[0]?.description || "Não foi possível validar o cartão."); });
  if (!tk?.id) throw new Error('Não foi possível validar o cartão.');
  // O SDK v2 gera o Device ID sozinho em window.MP_DEVICE_SESSION_ID
  return { cardToken: tk.id, paymentMethodId, deviceId: window.MP_DEVICE_SESSION_ID };
}

function bindCardMasks() {
  const on = (id, fn) => document.getElementById(id).addEventListener('input', (e) => (e.target.value = fn(e.target.value)));
  on('cc-number', (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '));
  on('cc-exp', (v) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; });
  on('cc-cvv', (v) => v.replace(/\D/g, '').slice(0, 4));
  on('cc-cpf', (v) => v.replace(/\D/g, '').slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'));
}

/** Chama check() a cada 5 s até devolver true; ao estourar 10 min chama onTimeout(). Devolve a função que para. */
function startPolling(check, onTimeout) {
  const started = Date.now();
  const stop = () => { clearInterval(timer); stopEvents(); };
  const timer = setInterval(async () => {
    if (await check()) { stop(); return; }
    if (Date.now() - started > POLL_MAX_MS) { stop(); onTimeout(); }
  }, POLL_INTERVAL_MS);
  // Com login, a API avisa na hora (SSE) quando o repasse é registrado; o intervalo vira só reserva
  const stopEvents = subscribeEvents(async (r) => {
    if (['repasses', 'calculadora', '*'].includes(r) && await check()) stop();
  });
  return stop;
}
