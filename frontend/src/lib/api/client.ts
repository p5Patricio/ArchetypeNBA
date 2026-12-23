const RAW_API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export const API_ORIGIN = RAW_API_BASE.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
export const API_BASE = `${API_ORIGIN}/api/v1`;

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    let errMessage = `Error ${res.status}: ${res.statusText}`;
    try {
      const errObj = await res.json();
      if (errObj && errObj.detail) errMessage = errObj.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMessage);
  }
  return res.json() as Promise<T>;
}

export async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let errMessage = `Error ${res.status}: ${res.statusText}`;
    try {
      const errObj = await res.json();
      if (errObj && errObj.detail) errMessage = errObj.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMessage);
  }
  return res.json() as Promise<T>;
}
