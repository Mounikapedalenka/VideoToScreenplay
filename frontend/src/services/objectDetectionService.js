import api from "./api";

export const startObjectDetection = async (
  videoId,
  confidence = 0.25
) => {
  const response = await api.post(
    `/objects/${videoId}/detect`,
    {
      confidence,
    }
  );

  return response.data.data;
};

export const getObjectDetectionStatus = async (
  videoId,
  signal
) => {
  const response = await api.get(
    `/objects/${videoId}/status`,
    {
      signal,
    }
  );

  return response.data.data;
};

export const getObjectDetectionResult = async (
  videoId,
  signal
) => {
  const response = await api.get(
    `/objects/${videoId}`,
    {
      signal,
    }
  );

  return response.data.data;
};