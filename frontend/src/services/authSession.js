import api from "./api";

let accessToken = null;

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
  notify();
}

export async function login(accessKey) {
  const response = await api.post("/auth/login", {
    access_key: accessKey,
  });

  const token = response.data?.data?.access_token;

  if (!token) {
    throw new Error("Authentication token is missing");
  }

  accessToken = token;

  notify();
}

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

api.interceptors.response.use(
  (response) => response,

  (error) => {
    if (
      error.response?.status === 401 &&
      accessToken
    ) {
      logout();
    }

    return Promise.reject(error);
  }
);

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