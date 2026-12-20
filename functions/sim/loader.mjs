// Sends the Firebase server SDK imports to the in-memory stand-ins in mocks.mjs.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const MOCK = ${JSON.stringify(new URL('./mocks.mjs', import.meta.url).href)};
const NAMES = ['firebase-admin/app', 'firebase-admin/firestore', 'firebase-admin/database', 'firebase-functions',
  'firebase-functions/v2', 'firebase-functions/v2/https', 'firebase-functions/v2/scheduler', 'firebase-functions/v2/firestore'];
export async function resolve(spec, ctx, next) { return NAMES.includes(spec) ? { url: MOCK, shortCircuit: true } : next(spec, ctx); }
`));
