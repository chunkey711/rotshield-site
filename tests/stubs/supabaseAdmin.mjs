// База в памяти: только те вызовы query builder, что есть в роутах.
export const db = { leads: [], inserts: [] };

export function resetDb() {
  db.leads.length = 0;
  db.inserts.length = 0;
}

function query(rows) {
  let result = rows;
  const api = {
    select: () => api,
    order: () => api,
    limit: () => api,
    eq: (key, value) => {
      result = result.filter((row) => row[key] === value);
      return api;
    },
    maybeSingle: async () => ({ data: result[0] ?? null, error: null }),
    single: async () => ({ data: result[0], error: null }),
    insert: (row) => {
      const full = { id: crypto.randomUUID(), ...row };
      db.inserts.push(full);
      result = [full];
      return api;
    },
    update: (patch) => ({
      eq: async (key, value) => {
        for (const row of rows) if (row[key] === value) Object.assign(row, patch);
        return { error: null };
      },
    }),
  };
  return api;
}

export const supabaseAdmin = () => ({
  from: () => query(db.leads),
  auth: { admin: { createUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
});
