export const MAX_VIDEO_SIZE_MB = 100;

export const MAX_VIDEO_SIZE_BYTES =
  MAX_VIDEO_SIZE_MB * 1024 * 1024;

export const MAX_VIDEO_DURATION = 60;

export const MAX_VIDEO_WIDTH = 1920;

export const MAX_VIDEO_HEIGHT = 1080;

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 Bytes";
  }

  const units = [
    "Bytes",
    "KB",
    "MB",
    "GB",
  ];

  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  const value = bytes / Math.pow(1024, index);

  return `${value.toFixed(
    index === 0 ? 0 : 2
  )} ${units[index]}`;
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) {
    return "--:--";
  }

  const total = Math.max(
    0,
    Math.floor(seconds)
  );

  const minutes = Math.floor(total / 60);

  const remaining = total % 60;

  return `${String(minutes).padStart(
    2,
    "0"
  )}:${String(remaining).padStart(2, "0")}`;
}

export function validateVideoFile(file) {
  if (!file) {
    return "Please select a video.";
  }

  if (!file.name.toLowerCase().endsWith(".mp4")) {
    return "Only MP4 videos are supported.";
  }

  if (file.size === 0) {
    return "The selected video is empty.";
  }

  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    return `Video must not exceed ${MAX_VIDEO_SIZE_MB} MB.`;
  }

  return null;
}

export function validateVideoMetadata(metadata) {
  if (
    !Number.isFinite(metadata.duration) ||
    metadata.duration <= 0
  ) {
    return "Invalid video duration.";
  }

  if (metadata.duration > MAX_VIDEO_DURATION) {
    return `Video must not exceed ${MAX_VIDEO_DURATION} seconds.`;
  }

  const landscapeValid =
    metadata.width <= MAX_VIDEO_WIDTH &&
    metadata.height <= MAX_VIDEO_HEIGHT;

  const portraitValid =
    metadata.width <= MAX_VIDEO_HEIGHT &&
    metadata.height <= MAX_VIDEO_WIDTH;

  if (
    metadata.width <= 0 ||
    metadata.height <= 0 ||
    (!landscapeValid && !portraitValid)
  ) {
    return "Video resolution exceeds 1080p.";
  }

  return null;
}

export function getErrorMessage(error) {
  const data = error?.response?.data;

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  if (typeof data?.message === "string") {
    return data.message;
  }

  if (typeof data?.error?.message === "string") {
    return data.error.message;
  }

  if (Array.isArray(data?.detail)) {
    return data.detail
      .map((item) => item.msg)
      .join(", ");
  }

  return error?.message || "Something went wrong.";
}