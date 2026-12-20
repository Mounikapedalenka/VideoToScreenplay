import api from "./api";

export const checkDatabaseHealth = async () => {
  const response = await api.get(
    "/database/health"
  );

  return response.data.data;
};