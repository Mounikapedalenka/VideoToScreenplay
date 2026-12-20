import api from "./api.js";


export async function startVideoProcessing(

  videoId,

  options = {},

  signal

) {

  const response = await api.post(

    `/processing/${encodeURIComponent(videoId)}/start`,

    options,

    {
      signal,
      timeout: 30000,
    }
  );

  return response.data.data;
}


export async function getProcessingStatus(

  videoId,

  signal

) {

  const response = await api.get(

    `/processing/${encodeURIComponent(videoId)}/status`,

    {
      signal,
    }
  );

  // A null job means processing has not started.

  return response.data.data ?? null;
}


export async function getProcessingMetadata(

  videoId,

  signal

) {

  const response = await api.get(

    `/processing/${encodeURIComponent(videoId)}/metadata`,

    {
      signal,
    }
  );

  return response.data.data;
}


export async function getExtractedFrames(

  videoId,

  {
    jobId,
    skip = 0,
    limit = 24,
    signal,
  } = {}

) {

  const params = {

    skip,

    limit,

  };

  if (jobId) {

    params.job_id = jobId;
  }


  const response = await api.get(

    `/processing/${encodeURIComponent(videoId)}/frames`,

    {
      params,

      signal,
    }
  );

  const body = response.data;

  if (!Array.isArray(body.data)) {

    throw new Error(
      "Invalid extracted frame response."
    );
  }

  return {

    items: body.data,

    total: body.total ?? body.data.length,

    skip: body.skip ?? skip,

    limit: body.limit ?? limit,

  };
}


export function getFrameImageURL(path) {

  if (!path) {

    return "";
  }

  const baseURL = new URL(

    api.defaults.baseURL
      || "http://127.0.0.1:8000/api",

    window.location.origin
  );

  return new URL(

    path,

    baseURL.origin

  ).href;
}


export function getProcessingState(job) {

  if (!job) {

    return "idle";
  }

  return String(

    job.status ?? "unknown"

  ).toLowerCase();
}


export function isProcessingActive(state) {

  return [

    "pending",

    "queued",

    "running",

    "processing",

    "in_progress",

  ].includes(state);
}