// =========================================
// BROWSER VIDEO PROCESSING SERVICE
// =========================================

const MAX_VIDEO_SIZE_MB = 100;

const MAX_VIDEO_DURATION = 60;

const MAX_EXTRACTED_FRAMES = 120;

const MEDIA_TIMEOUT = 15000;


// =========================================
// WAIT FOR MEDIA EVENT
// =========================================

function waitForMediaEvent(
  video,
  eventName,
  action = null
) {

  return new Promise((resolve, reject) => {

    let timeout;

    function cleanup() {

      clearTimeout(timeout);

      video.removeEventListener(
        eventName,
        handleSuccess
      );

      video.removeEventListener(
        "error",
        handleError
      );

    }

    function handleSuccess() {

      cleanup();

      resolve();

    }

    function handleError() {

      cleanup();

      reject(
        new Error(
          "The browser could not decode the video."
        )
      );

    }

    video.addEventListener(
      eventName,
      handleSuccess,
      { once: true }
    );

    video.addEventListener(
      "error",
      handleError,
      { once: true }
    );

    timeout = setTimeout(() => {

      cleanup();

      reject(
        new Error(
          `Video operation timed out: ${eventName}`
        )
      );

    }, MEDIA_TIMEOUT);

    try {

      action?.();

    } catch (error) {

      cleanup();

      reject(error);

    }

  });

}


// =========================================
// VALIDATE VIDEO FILE
// =========================================

function validateVideo(file) {

  if (!(file instanceof Blob)) {

    throw new Error(
      "Please select a valid video file."
    );

  }

  if (!file.size) {

    throw new Error(
      "The selected video is empty."
    );

  }

  if (
    file.size >
    MAX_VIDEO_SIZE_MB * 1024 * 1024
  ) {

    throw new Error(
      `Video size must not exceed ${
        MAX_VIDEO_SIZE_MB
      } MB.`
    );

  }

  if (
    file.name &&
    !file.name.toLowerCase().endsWith(".mp4")
  ) {

    throw new Error(
      "Only MP4 videos are supported."
    );

  }

}


// =========================================
// SEEK VIDEO
// =========================================

async function seekVideo(video, timestamp) {

  if (
    Math.abs(video.currentTime - timestamp)
      < 0.001 &&
    video.readyState >= 2
  ) {

    return;

  }

  await waitForMediaEvent(
    video,

    "seeked",

    () => {
      video.currentTime = timestamp;
    }
  );

  if (video.readyState < 2) {

    throw new Error(
      "The requested video frame is unavailable."
    );

  }

}


// =========================================
// FORMAT TIMESTAMP
// =========================================

export function formatTimestamp(seconds) {

  const totalMs = Math.round(
    seconds * 1000
  );

  const hours = Math.floor(
    totalMs / 3600000
  );

  const minutes = Math.floor(
    (totalMs % 3600000) / 60000
  );

  const secs = Math.floor(
    (totalMs % 60000) / 1000
  );

  const milliseconds =
    totalMs % 1000;

  return (
    `${String(hours).padStart(2, "0")}:` +
    `${String(minutes).padStart(2, "0")}:` +
    `${String(secs).padStart(2, "0")}.` +
    `${String(milliseconds).padStart(3, "0")}`
  );

}


// =========================================
// FORMAT FILE SIZE
// =========================================

export function formatFileSize(bytes) {

  return (
    bytes / (1024 * 1024)
  ).toFixed(2) + " MB";

}


// =========================================
// CONVERT CANVAS TO JPEG
// =========================================

function canvasToJPEG(canvas, quality) {

  return new Promise((resolve, reject) => {

    canvas.toBlob(

      (blob) => {

        if (!blob) {

          reject(
            new Error(
              "Unable to encode video frame."
            )
          );

          return;

        }

        resolve(blob);

      },

      "image/jpeg",

      quality

    );

  });

}


// =========================================
// CALCULATE OUTPUT RESOLUTION
// =========================================

function calculateDimensions(
  width,
  height,
  maxWidth,
  maxHeight
) {

  const scale = Math.min(

    maxWidth / width,

    maxHeight / height,

    1

  );

  return {

    width: Math.max(
      1,
      Math.round(width * scale)
    ),

    height: Math.max(
      1,
      Math.round(height * scale)
    ),

  };

}


// =========================================
// EXTRACT VIDEO FRAMES
// =========================================

export async function extractBrowserFrames(
  file,
  {
    intervalSeconds = 1,

    maxWidth = 640,

    maxHeight = 640,

    jpegQuality = 0.85,

    onProgress = () => {},

  } = {}
) {

  validateVideo(file);

  if (
    !Number.isFinite(intervalSeconds) ||
    intervalSeconds < 0.5 ||
    intervalSeconds > 5
  ) {

    throw new Error(
      "Frame interval must be between 0.5 and 5 seconds."
    );

  }

  if (
    !Number.isFinite(maxWidth) ||
    !Number.isFinite(maxHeight) ||
    maxWidth < 1 ||
    maxHeight < 1 ||
    maxWidth > 1920 ||
    maxHeight > 1920
  ) {

    throw new Error(
      "Invalid output frame dimensions."
    );

  }

  if (
    !Number.isFinite(jpegQuality) ||
    jpegQuality < 0.1 ||
    jpegQuality > 1
  ) {

    throw new Error(
      "Invalid JPEG quality."
    );

  }

  const video = document.createElement(
    "video"
  );

  video.preload = "auto";

  video.muted = true;

  video.playsInline = true;

  const videoUrl =
    URL.createObjectURL(file);

  const canvas = document.createElement(
    "canvas"
  );

  const context = canvas.getContext(
    "2d"
  );

  if (!context) {

    URL.revokeObjectURL(videoUrl);

    throw new Error(
      "Canvas processing is unavailable."
    );

  }

  const frames = [];

  try {

    // -------------------------------------
    // Load video and first decoded frame
    // -------------------------------------

    onProgress({
      progress: 0,
      message: "Loading video...",
    });

    await waitForMediaEvent(
      video,

      "loadeddata",

      () => {
        video.src = videoUrl;
        video.load();
      }
    );

    const duration = video.duration;

    if (
      !Number.isFinite(duration) ||
      duration <= 0
    ) {

      throw new Error(
        "Unable to determine video duration."
      );

    }

    if (duration > MAX_VIDEO_DURATION) {

      throw new Error(
        `Video duration cannot exceed ${
          MAX_VIDEO_DURATION
        } seconds.`
      );

    }

    if (
      !video.videoWidth ||
      !video.videoHeight
    ) {

      throw new Error(
        "Video resolution is unavailable."
      );

    }


    // -------------------------------------
    // Read video metadata
    // -------------------------------------

    const metadata = {

      original_filename:
        file.name || "video.mp4",

      file_size_bytes:
        file.size,

      duration_seconds:
        duration,

      width:
        video.videoWidth,

      height:
        video.videoHeight,

      mime_type:
        file.type || "video/mp4",

    };


    // -------------------------------------
    // Calculate extraction schedule
    // -------------------------------------

    const totalFrames = Math.ceil(
      duration / intervalSeconds
    );

    if (
      totalFrames >
      MAX_EXTRACTED_FRAMES
    ) {

      throw new Error(
        "Too many frames requested. Increase the frame interval."
      );

    }

    const dimensions =
      calculateDimensions(

        video.videoWidth,

        video.videoHeight,

        maxWidth,

        maxHeight

      );

    canvas.width = dimensions.width;

    canvas.height = dimensions.height;


    // -------------------------------------
    // Extract frames
    // -------------------------------------

    for (
      let index = 0;
      index < totalFrames;
      index++
    ) {

      const timestamp =
        index * intervalSeconds;

      if (timestamp >= duration) {
        break;
      }

      await seekVideo(
        video,
        timestamp
      );

      context.drawImage(

        video,

        0,

        0,

        canvas.width,

        canvas.height

      );

      const imageBlob =
        await canvasToJPEG(

          canvas,

          jpegQuality

        );

      frames.push({

        frame_id: crypto.randomUUID(),

        frame_number: index + 1,

        timestamp,

        playback_timestamp:
          video.currentTime,

        timestamp_formatted:
          formatTimestamp(timestamp),

        width:
          canvas.width,

        height:
          canvas.height,

        blob:
          imageBlob,

      });

      onProgress({

        progress: Math.round(
          ((index + 1) / totalFrames) * 100
        ),

        message:
          `Extracted ${index + 1} of ${totalFrames} frames`,

        extractedFrames:
          index + 1,

      });

    }


    // -------------------------------------
    // Return complete result
    // -------------------------------------

    return {

      success: true,

      metadata,

      interval_seconds:
        intervalSeconds,

      extracted_frames:
        frames.length,

      frames,

    };

  } finally {

    video.pause();

    video.removeAttribute("src");

    video.load();

    URL.revokeObjectURL(videoUrl);

    canvas.width = 0;

    canvas.height = 0;

  }

}