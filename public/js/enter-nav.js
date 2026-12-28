// Enter vai para o próximo campo; no último, envia (form ou botão [data-enter-submit]).
(() => {
const FIELDS = 'input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=file]), select, textarea, button[aria-haspopup]';
const BOUNDARY = 'form, [role=dialog], .fixed.inset-0, main';
const usable = (el) => !el.disabled && !el.readOnly && el.tabIndex >= 0 && el.getClientRects().length > 0;

window.nextField = function nextField(from) {
  const scope = from.closest(BOUNDARY) ?? document.body;
  const fields = [...scope.querySelectorAll(FIELDS)].filter((el) => el === from || usable(el));
  return fields[fields.indexOf(from) + 1] ?? null;
};

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  const el = e.target;
  // textarea mantém Enter = nova linha; botões mantêm o clique nativo
  if (!el.matches(FIELDS) || el.matches('textarea, button')) return;
  e.preventDefault();
  if (e.repeat) return; // segurar Enter não pode atravessar o formulário e enviar
  const next = window.nextField(el);
  if (next) return next.focus();
  const form = el.closest('form');
  if (form) return form.requestSubmit();
  const scope = el.closest(BOUNDARY) ?? document.body;
  [...scope.querySelectorAll('[data-enter-submit]')].find(usable)?.click();
});
})();
