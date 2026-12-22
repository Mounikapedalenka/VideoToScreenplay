import {

  extractBrowserFrames,

  formatFileSize,

} from "./services/browserVideoService.js";


// =========================================
// DOM ELEMENTS
// =========================================

const videoInput =
  document.getElementById("videoFile");

const intervalInput =
  document.getElementById("interval");

const extractButton =
  document.getElementById("extract");

const statusText =
  document.getElementById("status");

const progressBar =
  document.getElementById("progress");

const metadataContainer =
  document.getElementById("metadata");

const gallery =
  document.getElementById("gallery");

const frameCount =
  document.getElementById("frameCount");

let imageUrls = [];


// =========================================
// CLEAR PREVIOUS RESULTS
// =========================================

function clearResults() {

  imageUrls.forEach((url) => {

    URL.revokeObjectURL(url);

  });

  imageUrls = [];

  metadataContainer.replaceChildren();

  gallery.replaceChildren();

  frameCount.textContent =
    "No frames extracted";

}


// =========================================
// CREATE INFORMATION CARD
// =========================================

function addMetric(label, value) {

  const card =
    document.createElement("div");

  card.className = "metric";

  const title =
    document.createElement("span");

  title.textContent = label;

  const content =
    document.createElement("strong");

  content.textContent = value;

  card.append(title, content);

  metadataContainer.appendChild(card);

}


// =========================================
// DISPLAY VIDEO METADATA
// =========================================

function renderMetadata(result) {

  const metadata = result.metadata;

  addMetric(

    "Filename",

    metadata.original_filename

  );

  addMetric(

    "Duration",

    `${metadata.duration_seconds.toFixed(2)} sec`

  );

  addMetric(

    "File size",

    formatFileSize(
      metadata.file_size_bytes
    )

  );

  addMetric(

    "Resolution",

    `${metadata.width} × ${metadata.height}`

  );

  addMetric(

    "Frame interval",

    `${result.interval_seconds} sec`

  );

  addMetric(

    "Extracted frames",

    result.extracted_frames

  );

}


// =========================================
// DISPLAY EXTRACTED FRAMES
// =========================================

function renderFrames(frames) {

  frameCount.textContent =
    `${frames.length} frames extracted`;

  frames.forEach((frame) => {

    const imageUrl =
      URL.createObjectURL(frame.blob);

    imageUrls.push(imageUrl);

    const card =
      document.createElement("div");

    card.className = "frame";

    const image =
      document.createElement("img");

    image.src = imageUrl;

    image.alt =
      `Frame ${frame.frame_number}`;

    image.loading = "lazy";

    const number =
      document.createElement("p");

    number.textContent =
      `Frame ${frame.frame_number}`;

    const timestamp =
      document.createElement("p");

    timestamp.textContent =
      frame.timestamp_formatted;

    card.append(

      image,

      number,

      timestamp

    );

    gallery.appendChild(card);

  });

}


// =========================================
// START EXTRACTION
// =========================================

extractButton.addEventListener(

  "click",

  async () => {

    const file =
      videoInput.files?.[0];

    if (!file) {

      statusText.textContent =
        "Please select an MP4 video.";

      statusText.style.color =
        "#f87171";

      return;

    }

    extractButton.disabled = true;

    videoInput.disabled = true;

    intervalInput.disabled = true;

    clearResults();

    progressBar.value = 0;

    statusText.textContent =
      "Initializing video processing...";

    statusText.style.color =
      "#a1a1aa";

    const startTime =
      performance.now();

    try {

      const result =
        await extractBrowserFrames(

          file,

          {

            intervalSeconds:
              Number(intervalInput.value),

            maxWidth: 640,

            maxHeight: 640,

            jpegQuality: 0.85,

            onProgress: (event) => {

              progressBar.value =
                event.progress;

              statusText.textContent =
                event.message;

            },

          }

        );

      renderMetadata(result);

      renderFrames(result.frames);

      const elapsedSeconds = (
        (performance.now() - startTime) /
        1000
      ).toFixed(2);

      progressBar.value = 100;

      statusText.textContent =
        `Frame extraction completed in ${
          elapsedSeconds
        } seconds.`;

      statusText.style.color =
        "#34d399";

      console.log(

        "Extraction summary:",

        {

          metadata: result.metadata,

          extractedFrames:
            result.extracted_frames,

          elapsedSeconds,

        }

      );

    } catch (error) {

      console.error(
        "Frame extraction failed:",
        error
      );

      statusText.textContent =
        error.message ||
        "Unable to extract video frames.";

      statusText.style.color =
        "#f87171";

    } finally {

      extractButton.disabled = false;

      videoInput.disabled = false;

      intervalInput.disabled = false;

    }

  }

);


// =========================================
// RELEASE IMAGE MEMORY ON PAGE EXIT
// =========================================

window.addEventListener(
  "pagehide",
  clearResults
);