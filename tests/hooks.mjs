import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STUBS = new URL('./stubs/', import.meta.url);
const STUBBED = {
  'next/server': 'next-server.mjs',
  '@/lib/server/supabaseAdmin': 'supabaseAdmin.mjs',
  '@/lib/server/paddle': 'paddle.mjs',
  '@/lib/server/resend': 'resend.mjs',
};

export async function resolve(specifier, context, next) {
  if (STUBBED[specifier]) return { url: new URL(STUBBED[specifier], STUBS).href, shortCircuit: true, format: 'module' };
  if (specifier.startsWith('@/')) {
    const path = `${ROOT}${specifier.slice(2)}${specifier.endsWith('.js') ? '' : '.js'}`;
    return { url: pathToFileURL(path).href, shortCircuit: true, format: 'module' };
  }
  // Next резолвит относительные импорты без расширения (./env) — Node так не умеет.
  if (specifier.startsWith('.') && !/\.\w+$/.test(specifier) && context.parentURL?.startsWith(pathToFileURL(ROOT).href)) {
    return next(`${specifier}.js`, context);
  }
  return next(specifier, context);
}

// package.json без "type": "module" — исходники Next всё равно ESM.
export async function load(url, context, next) {
  if (url.startsWith(pathToFileURL(ROOT).href) && url.endsWith('.js')) return next(url, { ...context, format: 'module' });
  return next(url, context);
}
