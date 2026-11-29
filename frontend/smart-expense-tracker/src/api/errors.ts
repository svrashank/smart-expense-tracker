import axios from "axios";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// Turns anything thrown by an API call into a sentence for the UI. Backend errors
// are `{ code, detail: "text" }`; FastAPI's own 422 validation errors send
// `detail` as a list, which falls through to the generic message.
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Can't reach the server. Check your connection and try again.";
    const detail = error.response.data?.detail;
    if (typeof detail === "string") return detail;
    return `Request failed (${error.response.status}).`;
  }
  return "Something went wrong. Please try again.";
}

// Seconds until a 429 block ends, read from the `Retry-After` header (the backend
// exposes it through CORS). The header may be seconds or an HTTP date. Returns
// null when the error isn't a 429 or the header is missing or unreadable.
export function retryAfterSeconds(error: unknown): number | null {
  if (!axios.isAxiosError(error) || error.response?.status !== 429) return null;
  const raw = error.response.headers?.["retry-after"];
  if (raw == null) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(String(raw));
  return Number.isNaN(date) ? null : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}
