import api from "./api";

export const uploadVideo = async ({
  title,
  file,
  onProgress,
  signal,
}) => {
  const formData = new FormData();

  formData.append("title", title);

  formData.append("file", file);

  const response = await api.post(
    "/videos/upload",
    formData,
    {
      timeout: 300000,

      signal,

      onUploadProgress: (event) => {
        if (event.total) {
          const progress = Math.min(
            100,
            Math.round(
              (event.loaded * 100) /
                event.total
            )
          );

          onProgress?.(progress);
        }
      },
    }
  );

  return response.data.data;
};

export const createVideo = async (payload) => {
  const response = await api.post(
    "/videos",
    payload
  );

  return response.data.data;
};

export const getVideos = async ({
  page = 1,
  limit = 10,
  status,
} = {}) => {
  const response = await api.get(
    "/videos",
    {
      params: {
        page,
        limit,
        status,
      },
    }
  );

  return response.data.data;
};

export const getVideo = async (videoId) => {
  const response = await api.get(
    `/videos/${videoId}`
  );

  return response.data.data;
};

export const updateVideo = async (
  videoId,
  payload
) => {
  const response = await api.patch(
    `/videos/${videoId}`,
    payload
  );

  return response.data.data;
};

export const deleteVideo = async (videoId) => {
  const response = await api.delete(
    `/videos/${videoId}`
  );

  return response.data.data;
};

const getBaseURL = () =>
  (
    api.defaults.baseURL ||
    "http://127.0.0.1:8000/api"
  ).replace(/\/+$/, "");

export const getVideoStreamURL = (videoId) =>
  `${getBaseURL()}/videos/${encodeURIComponent(
    videoId
  )}/stream`;

export const getVideoDownloadURL = (videoId) =>
  `${getBaseURL()}/videos/${encodeURIComponent(
    videoId
  )}/download`;