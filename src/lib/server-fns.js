async function localAIRequest(path, data, method = "POST") {
  const response = await fetch(path, {
    method,
    ...(method === "POST"
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data || {}),
        }
      : {}),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || `Local AI request failed (${response.status})`);
    error.unavailable = response.status === 503;
    throw error;
  }
  return result;
}

export function askAasu({ data } = {}) {
  return localAIRequest("/api/ai/ask", data);
}

export function analyzeResume({ data } = {}) {
  return localAIRequest("/api/ai/analyze-resume", data);
}

export function getOrgSnapshot() {
  return localAIRequest("/api/ai/org-snapshot", undefined, "GET");
}
