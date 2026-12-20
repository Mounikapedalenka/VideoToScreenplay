import api from "./api";

const path = (videoId) =>
  `/scenes/${encodeURIComponent(videoId)}`;


export async function startSceneDetection(
  videoId,
  threshold,
  minSceneSeconds
) {
  const response = await api.post(
    `${path(videoId)}/detect`,
    {
      threshold: Number(threshold),

      min_scene_seconds: Number(
        minSceneSeconds
      ),
    }
  );

  return response.data.data;
}


export async function getSceneStatus(
  videoId,
  signal
) {
  const response = await api.get(
    `${path(videoId)}/status`,
    {
      signal,
    }
  );

  return response.data.data;
}


export async function getSceneTimeline(
  videoId,
  signal
) {
  const response = await api.get(
    path(videoId),
    {
      signal,
    }
  );

  return response.data.data;
}