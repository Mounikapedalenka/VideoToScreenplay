import axios from "axios";

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:8000/api",

  timeout: 60000,

  headers: {
    Accept: "application/json",
  },
});

api.interceptors.response.use(
  (response) => {
    return response;
  },

  (error) => {
    const response = error.response;

    const normalizedError = new Error(
      response?.data?.message ||
        error.message ||
        "Unable to connect to the backend"
    );

    normalizedError.status =
      response?.status ?? null;

    normalizedError.code =
      response?.data?.error?.code ||
      error.code ||
      "NETWORK_ERROR";

    normalizedError.details =
      response?.data?.error?.details ?? null;

    normalizedError.requestId =
      response?.data?.request_id ||
      response?.headers?.["x-request-id"] ||
      null;

    return Promise.reject(normalizedError);
  }
);

export default api;