// Серверные секреты. Читаются лениво, чтобы `next build` проходил без переменных,
// а отсутствие ключа всплывало ошибкой в конкретном роуте, а не молчаливым undefined.
export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}
