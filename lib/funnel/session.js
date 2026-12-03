// sessionStorage во встроенном браузере Instagram и в приватном режиме может
// бросать исключения — воронка от этого ломаться не должна.
export function readSession(key) {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeSession(key, value) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function removeSession(key) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {}
}
