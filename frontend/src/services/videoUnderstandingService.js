import api from "./api";

export const startVideoUnderstanding = async (
  videoId,
  framesPerScene = 4
) => {

  const response = await api.post(
    `/understanding/${videoId}/start`,
    {
      frames_per_scene: framesPerScene,
    }
  );

  return response.data.data;
};

export const getVideoUnderstandingStatus = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/understanding/${videoId}/status`,
    {
      signal,
    }
  );

  return response.data.data;
};

export const getVideoUnderstandingResult = async (
  videoId,
  signal
) => {

  const response = await api.get(
    `/understanding/${videoId}`,
    {
      signal,
    }
  );

  return response.data.data;
};