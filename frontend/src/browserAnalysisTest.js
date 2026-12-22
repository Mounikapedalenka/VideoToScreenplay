import {

  extractBrowserFrames,

} from "./services/browserVideoService.js";

import {

  detectBrowserScenes,

} from "./services/browserSceneService.js";


// ================================================
// DOM ELEMENTS
// ================================================

const videoFile =
  document.getElementById("videoFile");

const thresholdInput =
  document.getElementById("threshold");

const deviceSelect =
  document.getElementById("device");

const detectScenesButton =
  document.getElementById("detectScenes");

const detectObjectsButton =
  document.getElementById("detectObjects");

const understandVideoButton =
  document.getElementById("understandVideo");

const downloadResultsButton =
  document.getElementById("downloadResults");

const statusText =
  document.getElementById("status");

const progressBar =
  document.getElementById("progress");

const sceneSummary =
  document.getElementById("sceneSummary");

const sceneGallery =
  document.getElementById("sceneGallery");

const objectSummary =
  document.getElementById("objectSummary");

const objectResults =
  document.getElementById("objectResults");

const understandingSummary =
  document.getElementById(
    "understandingSummary"
  );

const understandingResults =
  document.getElementById(
    "understandingResults"
  );

const jsonResult =
  document.getElementById("jsonResult");


// ================================================
// ANALYSIS STATE
// ================================================

const MAX_ANALYZED_SCENES = 3;

let extractionResult = null;

let sceneResult = null;

let objectResult = null;

let understandingResult = null;

let representativeFrames = [];

let activeVisionWorker = null;

let imageUrls = [];

let processing = false;


// ================================================
// UPDATE BUTTONS
// ================================================

function updateButtons() {

  detectScenesButton.disabled =
    processing;

  detectObjectsButton.disabled =
    processing ||
    representativeFrames.length === 0;

  understandVideoButton.disabled =
    processing ||
    !objectResult;

  downloadResultsButton.disabled =
    processing ||
    !sceneResult;

  videoFile.disabled =
    processing;

  thresholdInput.disabled =
    processing;

  deviceSelect.disabled =
    processing;

}


// ================================================
// STATUS
// ================================================

function updateStatus(

  message,

  progress = null,

  color = "#a1a1aa"

) {

  statusText.textContent =
    message;

  statusText.style.color =
    color;

  if (typeof progress === "number") {

    progressBar.value =
      Math.max(
        0,
        Math.min(100, progress)
      );

  }

}


// ================================================
// RELEASE IMAGE URLS
// ================================================

function cleanupURLs() {

  imageUrls.forEach((url) => {

    URL.revokeObjectURL(url);

  });

  imageUrls = [];

}


// ================================================
// CLEAR PREVIOUS WORKFLOW
// ================================================

function resetAnalysis() {

  cleanupURLs();

  extractionResult = null;

  sceneResult = null;

  objectResult = null;

  understandingResult = null;

  representativeFrames = [];

  sceneGallery.replaceChildren();

  objectResults.replaceChildren();

  understandingResults.replaceChildren();

  sceneSummary.textContent =
    "No scenes detected";

  objectSummary.textContent =
    "Waiting for scene detection";

  understandingSummary.textContent =
    "Waiting for object detection";

  jsonResult.textContent =
    "No analysis yet.";

}


// ================================================
// CREATE DOM ELEMENT
// ================================================

function createTextElement(
  tag,
  content
) {

  const element =
    document.createElement(tag);

  element.textContent =
    content;

  return element;

}


// ================================================
// CREATE IMAGE ELEMENT
// ================================================

function createFrameImage(frameId) {

  const frame =
    extractionResult.frames.find(

      (item) =>
        item.frame_id === frameId

    );

  if (!frame) {
    return null;
  }

  const url =
    URL.createObjectURL(
      frame.blob
    );

  imageUrls.push(url);

  const image =
    document.createElement("img");

  image.src = url;

  image.alt =
    `Frame at ${frame.timestamp} seconds`;

  image.loading = "lazy";

  return image;

}


// ================================================
// PREPARE REPRESENTATIVE FRAMES
// ================================================

function prepareRepresentativeFrames() {

  const selectedScenes =
    sceneResult.scenes.slice(

      0,

      MAX_ANALYZED_SCENES

    );

  return selectedScenes.map(

    (scene) => {

      const frame =
        extractionResult.frames.find(

          (item) =>

            item.frame_id ===
            scene.representative_frame_id

        );

      if (!frame) {

        throw new Error(
          "Representative frame is missing."
        );

      }

      return {

        frame_id:
          frame.frame_id,

        scene_id:
          scene.scene_id,

        scene_number:
          scene.scene_number,

        timestamp:
          frame.timestamp,

        blob:
          frame.blob,

      };

    }

  );

}


// ================================================
// RENDER DETECTED SCENES
// ================================================

function renderScenes() {

  sceneGallery.replaceChildren();

  sceneSummary.textContent =

    `${sceneResult.total_scenes} scenes detected. ` +

    `${representativeFrames.length} selected for AI analysis.`;

  sceneResult.scenes.forEach(

    (scene) => {

      const card =
        document.createElement("div");

      card.className = "scene";

      const image =
        createFrameImage(
          scene.representative_frame_id
        );

      if (image) {

        card.appendChild(image);

      }

      card.append(

        createTextElement(

          "h3",

          `Scene ${scene.scene_number}`

        ),

        createTextElement(

          "p",

          `${scene.start_timestamp} - ${scene.end_timestamp}`

        ),

        createTextElement(

          "p",

          `Duration: ${
            scene.duration_seconds.toFixed(2)
          } sec`

        ),

        createTextElement(

          "p",

          `Sampled frames: ${scene.frame_count}`

        )

      );

      sceneGallery.appendChild(card);

    }

  );

}


// ================================================
// RENDER OBJECT DETECTION
// ================================================

function renderObjects() {

  objectResults.replaceChildren();

  objectSummary.textContent =

    `${objectResult.results.length} representative frames analyzed`;

  objectResult.results.forEach(

    (result) => {

      const card =
        document.createElement("div");

      card.className = "scene";

      card.append(

        createTextElement(

          "h3",

          `Scene ${result.scene_number}`

        ),

        createTextElement(

          "p",

          `People detected: ${result.person_count}`

        )

      );

      if (!result.detections.length) {

        card.appendChild(

          createTextElement(

            "p",

            "No objects detected above the confidence threshold."

          )

        );

      }

      result.detections.forEach(

        (detection) => {

          const label =
            document.createElement("span");

          label.className =
            "object-label";

          label.textContent =

            `${detection.label} - ${

              (detection.confidence * 100)
                .toFixed(1)

            }%`;

          card.appendChild(label);

        }

      );

      objectResults.appendChild(card);

    }

  );

}


// ================================================
// RENDER VISUAL UNDERSTANDING
// ================================================

function renderUnderstanding() {

  understandingResults.replaceChildren();

  understandingSummary.textContent =

    `${understandingResult.results.length} representative scene descriptions generated`;

  understandingResult.results.forEach(

    (result) => {

      const card =
        document.createElement("div");

      card.className = "scene";

      const image =
        createFrameImage(
          result.frame_id
        );

      if (image) {

        card.appendChild(image);

      }

      card.append(

        createTextElement(

          "h3",

          `Scene ${result.scene_number}`

        ),

        createTextElement(

          "p",

          result.description

        )

      );

      understandingResults.appendChild(
        card
      );

    }

  );

}


// ================================================
// BUILD JSON RESULTS
// ================================================

function buildResults() {

  return {

    processing_mode:
      "browser",

    video_metadata:

      extractionResult?.metadata ||
      null,

    frame_extraction:

      extractionResult

        ? {

            extracted_frames:
              extractionResult.extracted_frames,

            interval_seconds:
              extractionResult.interval_seconds,

          }

        : null,

    scene_detection:
      sceneResult,

    object_detection:
      objectResult,

    visual_understanding:
      understandingResult,

    sampled_scene_count:
      representativeFrames.length,

    warnings: [

      "Scene boundaries are estimated from sampled frames.",

      "Person detection does not identify individuals.",

      "Visual descriptions are AI-generated image captions and require review.",

      "Only selected representative frames are analyzed.",

    ],

  };

}


function updateJSON() {

  jsonResult.textContent =

    JSON.stringify(

      buildResults(),

      null,

      2

    );

}


// ================================================
// RUN AI IN BROWSER WORKER
// ================================================

function runVisionWorker(type) {

  return new Promise(

    (resolve, reject) => {

      const worker = new Worker(

        new URL(

          "./workers/browserVision.worker.js",

          import.meta.url

        ),

        {
          type: "module",
        }

      );

      activeVisionWorker = worker;

      function cleanup() {

        worker.terminate();

        if (
          activeVisionWorker === worker
        ) {

          activeVisionWorker = null;

        }

      }

      worker.addEventListener(

        "message",

        (event) => {

          const data =
            event.data;

          switch (data.type) {

            case "status":

              updateStatus(data.message);

              break;


            case "model_progress":

              if (
                typeof data.progress === "number"
              ) {

                updateStatus(

                  `Loading ${data.file}: ${
                    Math.round(data.progress)
                  }%`,

                  data.progress

                );

              }

              break;


            case "analysis_progress":

              updateStatus(

                data.message,

                data.progress

              );

              break;


            case "complete":

              cleanup();

              resolve(data.data);

              break;


            case "error":

              cleanup();

              reject(
                new Error(data.message)
              );

              break;

          }

        }

      );

      worker.addEventListener(

        "error",

        (event) => {

          cleanup();

          reject(

            new Error(

              event.message ||

              "Browser vision worker failed."

            )

          );

        }

      );

      worker.postMessage({

        type,

        frames:
          representativeFrames,

        device:
          deviceSelect.value,

        confidence:
          0.45,

      });

    }

  );

}


// ================================================
// STAGE 17.3 - DETECT SCENES
// ================================================

detectScenesButton.addEventListener(

  "click",

  async () => {

    const file =
      videoFile.files?.[0];

    if (!file) {

      updateStatus(

        "Please select an MP4 video.",

        0,

        "#f87171"

      );

      return;

    }

    processing = true;

    resetAnalysis();

    updateButtons();

    updateStatus(
      "Extracting video frames...",
      0
    );

    try {

      extractionResult =
        await extractBrowserFrames(

          file,

          {

            intervalSeconds: 0.5,

            maxWidth: 640,

            maxHeight: 640,

            onProgress: (event) => {

              updateStatus(

                event.message,

                event.progress * 0.6

              );

            },

          }

        );

      sceneResult =
        await detectBrowserScenes(

          extractionResult.frames,

          extractionResult.metadata
            .duration_seconds,

          {

            threshold:
              Number(thresholdInput.value),

            minSceneSeconds:
              1,

            onProgress: (event) => {

              updateStatus(

                event.message,

                60 +
                event.progress * 0.4

              );

            },

          }

        );

      representativeFrames =
        prepareRepresentativeFrames();

      renderScenes();

      updateJSON();

      updateStatus(

        "Stage 17.3 completed successfully",

        100,

        "#34d399"

      );

    } catch (error) {

      updateStatus(

        error.message,

        0,

        "#f87171"

      );

      console.error(error);

    } finally {

      processing = false;

      updateButtons();

    }

  }

);


// ================================================
// STAGE 17.4 - OBJECT DETECTION
// ================================================

detectObjectsButton.addEventListener(

  "click",

  async () => {

    processing = true;

    objectResult = null;

    understandingResult = null;

    objectResults.replaceChildren();

    understandingResults.replaceChildren();

    understandingSummary.textContent =
      "Waiting for object detection";

    updateButtons();

    updateJSON();

    updateStatus(

      "Initializing object detection...",

      0

    );

    try {

      objectResult =
        await runVisionWorker(

          "detect_objects"

        );

      renderObjects();

      updateJSON();

      updateStatus(

        "Stage 17.4 completed successfully",

        100,

        "#34d399"

      );

    } catch (error) {

      updateStatus(

        error.message,

        0,

        "#f87171"

      );

      console.error(error);

    } finally {

      processing = false;

      updateButtons();

    }

  }

);


// ================================================
// STAGE 17.5 - VIDEO UNDERSTANDING
// ================================================

understandVideoButton.addEventListener(

  "click",

  async () => {

    processing = true;

    understandingResult = null;

    understandingResults.replaceChildren();

    updateButtons();

    updateJSON();

    updateStatus(

      "Initializing AI scene descriptions...",

      0

    );

    try {

      understandingResult =
        await runVisionWorker(

          "understand_scenes"

        );

      renderUnderstanding();

      updateJSON();

      updateStatus(

        "Stage 17.5 completed successfully",

        100,

        "#34d399"

      );

    } catch (error) {

      updateStatus(

        error.message,

        0,

        "#f87171"

      );

      console.error(error);

    } finally {

      processing = false;

      updateButtons();

    }

  }

);


// ================================================
// DOWNLOAD JSON RESULTS
// ================================================

downloadResultsButton.addEventListener(

  "click",

  () => {

    const content =
      JSON.stringify(

        buildResults(),

        null,

        2

      );

    const blob = new Blob(

      [content],

      {
        type: "application/json",
      }

    );

    const url =
      URL.createObjectURL(blob);

    const link =
      document.createElement("a");

    link.href = url;

    link.download =
      "scriptvision-browser-analysis.json";

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  }

);


// ================================================
// CHECK WEBGPU SUPPORT
// ================================================

async function checkWebGPU() {

  let adapter = null;

  try {

    if (navigator.gpu) {

      adapter =
        await navigator.gpu.requestAdapter();

    }

  } catch (error) {

    console.warn(error);

  }

  if (!adapter) {

    const option =
      deviceSelect.querySelector(
        'option[value="webgpu"]'
      );

    option.disabled = true;

    deviceSelect.value =
      "wasm";

  }

}


window.addEventListener(

  "pagehide",

  () => {

    activeVisionWorker?.terminate();

    cleanupURLs();

  }

);


checkWebGPU();

updateButtons();