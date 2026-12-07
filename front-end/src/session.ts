import axios from "axios";

// Login session token issued by /api/login. Kept in sessionStorage like the
// other login state, so it lasts for the browser tab.
const TOKEN_KEY = "sessionToken";

export const getSessionToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setSessionToken = (token: string) => sessionStorage.setItem(TOKEN_KEY, token);
export const clearSessionToken = () => sessionStorage.removeItem(TOKEN_KEY);

// Send the token with every API request.
axios.interceptors.request.use((config) => {
  const token = getSessionToken();
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

// Headers for requests made without axios (e.g. fetch with keepalive).
export const authHeaders = (): Record<string, string> => {
  const token = getSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Called when any API request is rejected because the session no longer exists.
let sessionEndedHandler: (() => void) | null = null;
export const setSessionEndedHandler = (handler: (() => void) | null) => {
  sessionEndedHandler = handler;
};

// A 401 from any endpoint except login (where it means a wrong password)
// means the session is gone: log out straight away.
axios.interceptors.response.use(undefined, (err) => {
  if (
    axios.isAxiosError(err) &&
    err.response?.status === 401 &&
    !String(err.config?.url || "").endsWith("/api/login")
  ) {
    sessionEndedHandler?.();
  }
  return Promise.reject(err);
});

const API = process.env.REACT_APP_API_BASE_URL;

// How often an open app checks in. The server treats a session seen within the
// last 2 minutes as a live user.
export const HEARTBEAT_INTERVAL_MS = 30 * 1000;

// Returns false when the server says the session no longer exists (ended by an
// admin or expired). Network or server errors return true so a brief outage
// does not log the user out.
export const sendHeartbeat = async (): Promise<boolean> => {
  try {
    await axios.post(`${API}/api/session/heartbeat`);
    return true;
  } catch (err) {
    return !(axios.isAxiosError(err) && err.response?.status === 401);
  }
};

// Reads the token now and sends it explicitly: the caller clears it straight
// after, before the (asynchronous) request interceptor would run.
export const endOwnSession = () => {
  const token = getSessionToken();
  if (!token) return;
  axios
    .post(`${API}/api/logout`, null, { headers: { Authorization: `Bearer ${token}` } })
    .catch(() => {});
};
