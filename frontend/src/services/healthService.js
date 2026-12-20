import api from "./api";

export const checkBackendHealth = async () => {
  const response = await api.get("/health");

  const payload = response.data;

  return {
    success: payload.success,
    message: payload.message,
    requestId: payload.request_id,
    ...payload.data,
  };
};