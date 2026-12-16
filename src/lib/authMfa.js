const apiBase = () => {
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";
  return import.meta.env.VITE_LOCAL_API_URL || `${protocol}//${host}:3001`;
};

async function post(path, body) {
  const response = await fetch(`${apiBase()}/api/auth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Authentication request failed.");
  return result;
}

export async function getSetupStatus() {
  const response = await fetch(`${apiBase()}/api/auth/setup-status`, {
    credentials: "include"
  });
  if (!response.ok) throw new Error("Unable to check installation setup.");
  return response.json();
}

export function createInitialAdmin(fullName, email, password) {
  return post("setup", {
    full_name: fullName,
    email,
    password
  });
}

export async function registerAccount(fullName, username, email, password) {
  return post("register", {
    full_name: fullName,
    username,
    email,
    password
  });
}

export async function getAuthUsers() {
  const response = await fetch(`${apiBase()}/api/auth/users`, {
    credentials: "include"
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Unable to load accounts.");
  return result;
}

export async function approveAuthUser(userId, employeeId) {
  const response = await fetch(`${apiBase()}/api/auth/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "active", employee_id: employeeId })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Unable to approve account.");
  return result;
}

export async function loginWithMfa(identifier, password) {
  const result = await post("login", { identifier, password });
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem("aasu_authenticated_tab", "active");
  }
  return result;
}

export function changePassword(currentPassword, newPassword) {
  return post("change-password", {
    current_password: currentPassword,
    new_password: newPassword
  });
}
