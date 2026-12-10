// after() в тестах копит задачи и запускает их только в flushAfter() — как Vercel после ответа.
const pending = [];

export const NextResponse = {
  json: (body, init = {}) => new Response(JSON.stringify(body), { status: init.status ?? 200 }),
};

export function after(task) {
  pending.push(task);
}

export async function flushAfter() {
  while (pending.length) {
    const task = pending.shift();
    await (typeof task === 'function' ? task() : task);
  }
}
