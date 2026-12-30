// Havale/EFT: elle onay. IBAN ve alıcı adı yalnızca ortam değişkeninden gelir; uydurulmaz.
const env = (k) => String(process.env[k] || '').trim();

export const configured = () => Boolean(env('HAVALE_IBAN') && env('HAVALE_ALICI'));
export const iban = () => (configured() ? env('HAVALE_IBAN') : '');
export const alici = () => (configured() ? env('HAVALE_ALICI') : '');

export function start(sub) {
  return {
    status: 'bekliyor',
    reference: sub.reference,
    talimat: configured()
      ? `Havale/EFT açıklamasına ${sub.reference} kodunu yazın. Ödemeniz kontrol edildikten sonra planınız etkinleşir.`
      : 'Ödeme bilgileri için bizimle iletişime geçin.',
  };
}

// Havale onayı yalnızca yönetici ucu üzerinden gelir; verilen karar bir ödeme olayına eşlenir.
export function verify(req) {
  const sub = req?.subscription;
  if (!sub || sub.provider !== 'havale' || !sub.reference) return { ok: false };
  const decision = req?.body?.decision === 'reject' ? 'reject' : 'approve';
  return { ok: true, decision, eventId: `havale:${sub.reference}:${decision}` };
}
