import api from "./api";

export const startScreenplayGeneration = async (
  videoId,
  titleOverride = null
) => {

  const response = await api.post(
    `/screenplay-generation/${videoId}/start`,
    {
      title_override: titleOverride,
    }
  );

  return response.data.data;
};

export const getScreenplayGenerationStatus = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/screenplay-generation/${videoId}/status`,
    {
      signal,
    }
  );

  return response.data.data;
};

export const getGeneratedScreenplay = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/screenplay-generation/${videoId}`,
    {
      signal,
    }
  );

  return response.data.data;
};