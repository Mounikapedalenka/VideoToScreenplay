import api from "./api";

export const startAudioProcessing = async (
  videoId,
  language = "auto"
) => {

  const response = await api.post(
    `/audio/${videoId}/start`,
    {
      language,
    }
  );

  return response.data.data;
};

export const getAudioProcessingStatus = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/audio/${videoId}/status`,
    {
      signal,
    }
  );

  return response.data.data;
};

export const getAudioProcessingResult = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/audio/${videoId}`,
    {
      signal,
    }
  );

  return response.data.data;
};