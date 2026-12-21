import api from "./api";

const STORAGE_KEY = "scriptvision_guest_session";

function readGuestSession() {
  try {
    const stored = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) || "null"
    );

    if (
      stored?.token &&
      stored?.expiresAt > Date.now()
    ) {
      return stored.token;
    }

    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Browser storage may be unavailable.
  }

  return null;
}

let accessToken = readGuestSession();

let guestPromise = null;

const listeners = new Set();

function notify() {
  listeners.forEach((listener) => listener());
}

export function getAccessToken() {
  return accessToken;
}

export function subscribeAuth(listener) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function logout() {
  accessToken = null;

  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }

  notify();
}

// Automatic guest authentication.

export async function initializeGuestSession() {
  if (accessToken) {
    return accessToken;
  }

  if (guestPromise) {
    return guestPromise;
  }

  guestPromise = (async () => {
    const response = await api.post(
      "/auth/guest"
    );

    const data = response.data?.data;

    if (!data?.access_token) {
      throw new Error(
        "Guest authentication token is missing"
      );
    }

    accessToken = data.access_token;

    try {
      sessionStorage.setItem(
        STORAGE_KEY,

        JSON.stringify({
          token: accessToken,

          expiresAt:
            Date.now() +
            Number(data.expires_in) * 1000,
        })
      );
    } catch {
      // Continue using the in-memory token.
    }

    notify();

    return accessToken;
  })();

  try {
    return await guestPromise;
  } finally {
    guestPromise = null;
  }
}

// Existing owner login, retained for compatibility.

export async function login(accessKey) {
  const response = await api.post(
    "/auth/login",

    {
      access_key: accessKey,
    }
  );

  const token = response.data?.data?.access_token;

  if (!token) {
    throw new Error(
      "Authentication token is missing"
    );
  }

  logout();

  accessToken = token;

  notify();
}

// Attach the token to API requests.

api.interceptors.request.use((config) => {
  if (accessToken) {
    const base = new URL(
      api.defaults.baseURL,

      window.location.origin
    );

    const target = new URL(
      config.url || "",

      base
    );

    if (target.origin === base.origin) {
      config.headers = config.headers || {};

      config.headers.Authorization =
        `Bearer ${accessToken}`;
    }
  }

  return config;
});

// Handle expired or invalid sessions.

api.interceptors.response.use(
  (response) => response,

  (error) => {
    const requestToken =
      error.config?.headers?.Authorization;

    if (
      error.response?.status === 401 &&
      accessToken &&
      requestToken === `Bearer ${accessToken}`
    ) {
      logout();
    }

    return Promise.reject(error);
  }
);

// Authenticated video and frame loading.

export async function getAuthenticatedBlob(
  url,
  signal
) {
  const response = await api.get(url, {
    responseType: "blob",
    signal,
  });

  return URL.createObjectURL(response.data);
}