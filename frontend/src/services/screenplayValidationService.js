import api from "./api";

export async function validateScreenplay(videoId) {

  const response = await api.post(
    `/screenplay-validation/${videoId}/validate`
  );

  return response.data.data;
}

export async function getScreenplayValidationStatus(
  videoId
) {

  const response = await api.get(
    `/screenplay-validation/${videoId}/status`
  );

  return response.data.data;
}

export async function getScreenplayValidationReport(
  videoId
) {

  const response = await api.get(
    `/screenplay-validation/${videoId}`
  );

  return response.data.data;
}

export async function downloadScreenplayValidationReport(
  videoId
) {

  const response = await api.get(
    `/screenplay-validation/${videoId}/download`,
    {
      responseType: "blob",
    }
  );

  return response.data;
}