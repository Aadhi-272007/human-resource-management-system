const API = "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Local database error (${response.status})`);
  return result;
}

function entityClient(name) {
  const base = `/entities/${encodeURIComponent(name)}`;
  return {
    list: (sort, limit) => request(`${base}?${new URLSearchParams({
      ...(sort ? { sort } : {}),
      ...(limit ? { limit: String(limit) } : {}),
    })}`),
    filter: (criteria = {}, options = {}) =>
      request(`${base}/filter`, {
        method: "POST",
        body: JSON.stringify({ criteria, options }),
      }),
    get: (id) => request(`${base}/${encodeURIComponent(id)}`),
    create: (data) => request(base, { method: "POST", body: JSON.stringify(data) }),
    update: (id, data) => request(`${base}/${encodeURIComponent(id)}`, {
      method: "PUT", body: JSON.stringify(data),
    }),
    delete: (id) => request(`${base}/${encodeURIComponent(id)}`, { method: "DELETE" }),
    bulkCreate: (rows) => request(`${base}/bulk`, {
      method: "POST", body: JSON.stringify({ operation: "create", rows }),
    }),
    bulkUpdate: (rows) => request(`${base}/bulk`, {
      method: "POST", body: JSON.stringify({ operation: "update", rows }),
    }),
  };
}

export const db = {
  entities: new Proxy({}, {
    get: (_, name) => entityClient(String(name)),
  }),
  auth: {
    me: async () => ({ id: "local-admin", full_name: "Local Admin", email: "admin@aasu.local", role: "admin" }),
    isAuthenticated: async () => true,
  },
};

export default db;
