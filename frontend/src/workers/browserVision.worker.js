import {

  pipeline,

  env,

} from "@huggingface/transformers";


// ================================================
// CONFIGURATION
// ================================================

env.allowLocalModels = false;

const OBJECT_MODEL =
  "Xenova/yolos-tiny";

const CAPTION_MODEL =
  "Xenova/vit-gpt2-image-captioning";

let processing = false;


// ================================================
// SEND PROGRESS
// ================================================

function sendStatus(message) {

  self.postMessage({

    type: "status",

    message,

  });

}


function modelProgress(event) {

  self.postMessage({

    type: "model_progress",

    file:
      event.file || "",

    progress:
      event.progress ?? null,

  });

}


// ================================================
// DETECT OBJECTS
// ================================================

async function detectObjects(

  detector,

  frame,

  threshold

) {

  const imageUrl =
    URL.createObjectURL(
      frame.blob
    );

  try {

    const detections =
      await detector(

        imageUrl,

        {
          threshold,

          percentage: false,
        }

      );

    return {

      frame_id:
        frame.frame_id,

      scene_id:
        frame.scene_id,

      scene_number:
        frame.scene_number,

      timestamp:
        frame.timestamp,

      detections:
        detections.map(
          (item) => ({

            label:
              item.label,

            confidence:
              item.score,

            box:
              item.box,

          })
        ),

      person_count:
        detections.filter(
          (item) =>
            item.label.toLowerCase() === "person"
        ).length,

    };

  } finally {

    URL.revokeObjectURL(
      imageUrl
    );

  }

}


// ================================================
// GENERATE IMAGE CAPTION
// ================================================

async function describeFrame(

  captioner,

  frame

) {

  const imageUrl =
    URL.createObjectURL(
      frame.blob
    );

  try {

    const output =
      await captioner(

        imageUrl,

        {
          max_new_tokens: 24,

          do_sample: false,
        }

      );

    const caption =
      output[0]?.generated_text || "";

    if (!caption.trim()) {

      throw new Error(
        "The caption model returned no description."
      );

    }

    return {

      frame_id:
        frame.frame_id,

      scene_id:
        frame.scene_id,

      scene_number:
        frame.scene_number,

      timestamp:
        frame.timestamp,

      description:
        caption.trim(),

      source:
        "representative_image_caption",

    };

  } finally {

    URL.revokeObjectURL(
      imageUrl
    );

  }

}


// ================================================
// RUN VISION ANALYSIS
// ================================================

async function runAnalysis({

  type,

  frames,

  device = "wasm",

  confidence = 0.45,

}) {

  if (
    !["wasm", "webgpu"].includes(device)
  ) {

    throw new Error(
      "Unsupported AI processing device."
    );

  }

  if (
    !Array.isArray(frames) ||
    frames.length === 0
  ) {

    throw new Error(
      "No representative video frames available."
    );

  }

  const isObjectDetection =
    type === "detect_objects";

  const results = [];

  let model = null;

  try {

    // --------------------------------------------
    // Load required model
    // --------------------------------------------

    sendStatus(

      isObjectDetection

        ? "Loading object detection model..."

        : "Loading image captioning model..."

    );

    model = await pipeline(

      isObjectDetection

        ? "object-detection"

        : "image-to-text",

      isObjectDetection

        ? OBJECT_MODEL

        : CAPTION_MODEL,

      {

        device,

        dtype: "q8",

        progress_callback:
          modelProgress,

      }

    );

    sendStatus(
      "AI model ready"
    );


    // --------------------------------------------
    // Analyze representative frames
    // --------------------------------------------

    for (

      let index = 0;

      index < frames.length;

      index++

    ) {

      const frame =
        frames[index];

      sendStatus(

        `Analyzing scene ${
          frame.scene_number
        } (${index + 1}/${frames.length})`

      );

      const result =
        isObjectDetection

          ? await detectObjects(

              model,

              frame,

              confidence

            )

          : await describeFrame(

              model,

              frame

            );

      results.push(result);

      self.postMessage({

        type: "analysis_progress",

        progress:
          Math.round(

            (
              (index + 1) /
              frames.length
            ) * 100

          ),

        message:
          `Analyzed ${index + 1} of ${
            frames.length
          } frames`,

      });

    }

    return {

      success: true,

      device,

      model:

        isObjectDetection

          ? OBJECT_MODEL

          : CAPTION_MODEL,

      results,

    };

  } finally {

    // Release the model when finished.

    if (model) {

      try {

        await model.dispose();

      } catch (error) {

        console.warn(
          "Model cleanup warning:",
          error
        );

      }

    }

  }

}


// ================================================
// WORKER MESSAGE HANDLER
// ================================================

self.addEventListener(

  "message",

  async (event) => {

    if (processing) {
      return;
    }

    const request =
      event.data;

    if (

      ![
        "detect_objects",
        "understand_scenes"
      ].includes(request.type)

    ) {

      return;

    }

    processing = true;

    try {

      const result =
        await runAnalysis(request);

      self.postMessage({

        type: "complete",

        data: result,

      });

    } catch (error) {

      self.postMessage({

        type: "error",

        message:

          error.message ||

          "Browser vision analysis failed.",

      });

    } finally {

      processing = false;

    }

  }

);