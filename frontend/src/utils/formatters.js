export function getVideoId(video) {

  const id =
    video?.id
    ?? video?._id?.$oid
    ?? video?._id;

  return typeof id === "string"
    ? id
    : "";
}


export function formatDuration(seconds) {

  if (
    !Number.isFinite(seconds)
    || seconds < 0
  ) {

    return "—";
  }

  const totalSeconds = Math.round(seconds);

  const hours = Math.floor(
    totalSeconds / 3600
  );

  const minutes = Math.floor(
    (totalSeconds % 3600) / 60
  );

  const remainingSeconds =
    totalSeconds % 60;

  const formattedMinutes =
    String(minutes).padStart(2, "0");

  const formattedSeconds =
    String(remainingSeconds).padStart(2, "0");

  if (hours > 0) {

    return (
      `${hours}:`
      + `${formattedMinutes}:`
      + formattedSeconds
    );
  }

  return (
    `${formattedMinutes}:`
    + formattedSeconds
  );
}


export function formatFileSize(bytes) {

  if (
    !Number.isFinite(bytes)
    || bytes < 0
  ) {

    return "—";
  }

  if (bytes >= 1024 ** 3) {

    return (
      (bytes / 1024 ** 3).toFixed(2)
      + " GB"
    );
  }

  if (bytes >= 1024 ** 2) {

    return (
      (bytes / 1024 ** 2).toFixed(2)
      + " MB"
    );
  }

  if (bytes >= 1024) {

    return (
      (bytes / 1024).toFixed(2)
      + " KB"
    );
  }

  return `${bytes} B`;
}


export function formatDate(value) {

  if (!value) {

    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {

    return "—";
  }

  return new Intl.DateTimeFormat(

    "en-IN",

    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }

  ).format(date);
}


export function formatStatus(value) {

  if (!value) {

    return "Unknown";
  }

  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}


export function getErrorMessage(error) {

  const data = error?.response?.data;

  if (typeof data?.message === "string") {

    return data.message;
  }

  if (typeof data?.detail === "string") {

    return data.detail;
  }

  if (Array.isArray(data?.detail)) {

    return data.detail
      .map((item) =>
        item.msg || "Invalid request"
      )
      .join(", ");
  }

  if (error?.code === "ECONNABORTED") {

    return "The request timed out. Please try again.";
  }

  if (!error?.response && error?.request) {

    return (
      "Unable to connect to the backend. "
      + "Make sure FastAPI is running."
    );
  }

  return (
    error?.message
    || "An unexpected error occurred."
  );
}