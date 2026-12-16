
export const MAX_FILE_MB = 10;

const SIGNATURES = {
  pdf: [0x25, 0x50, 0x44, 0x46],
  docx: [0x50, 0x4b, 0x03, 0x04],
  doc: [0xd0, 0xcf, 0x11, 0xe0],
  png: [0x89, 0x50, 0x4e, 0x47],
  jpg: [0xff, 0xd8, 0xff],
};

async function firstBytes(file, length = 4) {
  const buffer = await file.slice(0, length).arrayBuffer();
  return Array.from(new Uint8Array(buffer));
}

function matches(bytes, signature) {
  return signature.every((byte, index) => bytes[index] === byte);
}

export async function inspectFile(file, allowed = ["pdf", "docx", "doc"]) {
  if (!file) return { ok: false, error: "No file selected." };
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return { ok: false, error: `${file.name} is larger than ${MAX_FILE_MB} MB.` };
  }
  const bytes = await firstBytes(file);
  const detected = Object.keys(SIGNATURES).find((key) => matches(bytes, SIGNATURES[key]));
  if (!detected || !allowed.includes(detected)) {
    return {
      ok: false,
      error: `${file.name} is not a valid ${allowed.join(", ").toUpperCase()} file. The content did not match the file type.`,
    };
  }
  const mime =
    detected === "pdf" ? "application/pdf" : detected === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/msword";
  return { ok: true, detected, mime };
}

export async function hashFile(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function uploadPrivate(file) {
  const form = new FormData();
  form.append("file", file);

  const response = await fetch("/api/files", {
    method: "POST",
    body: form,
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || "Local file upload failed.");
  }

  return result.file_uri;
}

export async function openPrivateFile(fileUri) {
  if (!fileUri || !fileUri.startsWith("local://")) {
    throw new Error("This is not a locally stored file.");
  }

  const id = fileUri.slice("local://".length);

  if (!id) {
    throw new Error("Invalid local file reference.");
  }

  window.open(
    `/api/files/${encodeURIComponent(id)}`,
    "_blank",
    "noopener,noreferrer"
  );
}
