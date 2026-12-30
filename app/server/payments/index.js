import * as havale from './havale.js';

// Arayüz: configured(), start(subscription), verify(req).
// Eklenen yöntemler buraya eklenir; anahtarı olmayan yöntem configured() = false döner.
export const payments = { havale };
