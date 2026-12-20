import api from "./api";

export const getSystemInfo = async () => {
  const response = await api.get("/system/info");

  return response.data.data;
};

export const getStorageInfo = async () => {
  const response = await api.get("/system/storage");

  return response.data.data;
};

export const validateVideoMetadata = async (
  metadata
) => {
  const response = await api.post(
    "/system/validate-video",
    metadata
  );

  return response.data.data;
};