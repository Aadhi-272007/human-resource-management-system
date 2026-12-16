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

export async function loginWithMfa(email, password) {
  const result = await post("login", { email, password });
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
