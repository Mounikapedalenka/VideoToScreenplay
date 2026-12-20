import api from "./api";


export const buildSceneIntegration = async (
  videoId
) => {

  const response = await api.post(
    `/integration/${videoId}/build`
  );

  return response.data.data;
};


export const getSceneIntegrationStatus = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/integration/${videoId}/status`,
    {
      signal,
    }
  );

  return response.data.data;
};


export const getSceneIntegrationResult = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/integration/${videoId}`,
    {
      signal,
    }
  );

  return response.data.data;
};