import {
  extractBrowserFrames,
} from "./browserVideoService.js";

import {
  detectBrowserScenes,
} from "./browserSceneService.js";

import {
  extractBrowserAudio,
} from "./browserNarrativeService.js";

import {
  integrateBrowserScenes,
  generateBrowserScreenplay,
  validateBrowserScreenplay,
  formatBrowserScreenplay,
} from "./browserScreenplayService.js";


const MAX_ANALYZED_SCENES = 3;

const MAX_RESULT_BYTES = 1024 * 1024;


// =========================================
// Cancellation
// =========================================

function verifyNotCancelled(signal) {

  if (signal?.aborted) {

    throw new DOMException(
      "Processing cancelled.",
      "AbortError"
    );

  }
}


// =========================================
// Execute browser web worker
// =========================================

function runWorker(
  worker,
  payload,
  signal,
  onUpdate,
  transfer = []
) {

  return new Promise((resolve, reject) => {

    let finished = false;

    function finish(error, value) {

      if (finished) return;

      finished = true;

      signal?.removeEventListener(
        "abort",
        cancel
      );

      worker.terminate();

      if (error) {

        reject(error);

      } else {

        resolve(value);

      }
    }

    function cancel() {

      finish(
        new DOMException(
          "Processing cancelled.",
          "AbortError"
        )
      );

    }

    worker.onmessage = ({ data }) => {

      if (data.type === "complete") {

        finish(null, data.data);

      } else if (data.type === "error") {

        finish(
          new Error(
            data.message || "AI worker failed."
          )
        );

      } else {

        onUpdate?.(data);

      }
    };

    worker.onerror = (event) => {

      finish(
        new Error(
          event.message || "AI worker failed."
        )
      );

    };

    worker.onmessageerror = () => {

      finish(
        new Error(
          "AI worker returned an invalid message."
        )
      );

    };

    if (signal?.aborted) {

      return cancel();

    }

    signal?.addEventListener(
      "abort",
      cancel,
      { once: true }
    );

    try {

      worker.postMessage(
        payload,
        transfer
      );

    } catch (error) {

      finish(error);

    }

  });
}


// =========================================
// Vision processing worker
// =========================================

function vision(
  payload,
  signal,
  onUpdate
) {

  verifyNotCancelled(signal);

  return runWorker(

    new Worker(
      new URL(
        "../workers/browserVision.worker.js",
        import.meta.url
      ),
      { type: "module" }
    ),

    payload,

    signal,

    onUpdate

  );
}


// =========================================
// Audio and screenplay worker
// =========================================

function narrative(
  payload,
  signal,
  onUpdate
) {

  verifyNotCancelled(signal);

  return runWorker(

    new Worker(
      new URL(
        "../workers/browserNarrative.worker.js",
        import.meta.url
      ),
      { type: "module" }
    ),

    payload,

    signal,

    onUpdate,

    payload.audio
      ? [payload.audio.buffer]
      : []

  );
}


// =========================================
// Retrieve authenticated video
// =========================================

export async function getBrowserVideoFile(
  videoUrl,
  video,
  signal
) {

  if (!videoUrl?.startsWith("blob:")) {

    throw new Error(
      "The authenticated video preview must finish loading."
    );

  }

  const response = await fetch(
    videoUrl,
    { signal }
  );

  if (!response.ok) {

    throw new Error(
      "Unable to read the video preview."
    );

  }

  const blob = await response.blob();

  verifyNotCancelled(signal);

  if (
    !blob.size ||
    blob.size !== video.file_size_bytes
  ) {

    throw new Error(
      "Video data does not match the project."
    );

  }

  return new File(
    [blob],
    video.original_filename,
    {
      type: "video/mp4",
    }
  );

}


// =========================================
// Frame metadata
// =========================================

function frameMetadata(frame) {

  return {

    frame_id: frame.frame_id,

    frame_number: frame.frame_number,

    timestamp: frame.timestamp,

    timestamp_formatted:
      frame.timestamp_formatted,

    width: frame.width,

    height: frame.height,

  };
}


// =========================================
// Result size validation
// =========================================

export function assertBrowserResultSize(result) {

  const bytes = new TextEncoder()
    .encode(JSON.stringify(result))
    .length;

  if (bytes > MAX_RESULT_BYTES) {

    throw new Error(
      "Result exceeds the 1 MiB save limit. " +
      "Download the local JSON instead."
    );

  }

}


// =========================================
// Representative scene frames
// =========================================

function representativeFrames(
  sceneResult,
  frames
) {

  const byId = new Map(
    frames.map(
      (frame) => [
        frame.frame_id,
        frame
      ]
    )
  );

  return sceneResult.scenes
    .slice(0, MAX_ANALYZED_SCENES)
    .map((scene) => {

      const frame = byId.get(
        scene.representative_frame_id
      );

      if (!frame) {

        throw new Error(
          "The representative frame is missing."
        );

      }

      return {

        frame_id: frame.frame_id,

        scene_id: scene.scene_id,

        scene_number: scene.scene_number,

        timestamp: frame.timestamp,

        blob: frame.blob,

      };

    });

}


// =========================================
// Browser audio transcription
// =========================================

async function transcribe(
  file,
  video,
  options,
  signal,
  onUpdate
) {

  if (
    video.has_audio === false ||
    options.visualOnly
  ) {

    return {

      success: true,

      status:
        video.has_audio === false
          ? "skipped_no_audio"
          : "skipped_by_user",

      model: null,

      transcript: "",

      segments: [],

      speaker_identification:
        "unavailable",

    };

  }

  const extracted =
    await extractBrowserAudio(file);

  verifyNotCancelled(signal);

  const duration = Math.min(
    extracted.duration_seconds,
    video.duration_seconds
  );

  const output = await narrative(
    {

      type: "transcribe",

      audio: extracted.audio,

      language:
        options.language || "auto",

    },
    signal,
    onUpdate
  );

  const boundTime = (time) =>
    Number.isFinite(time)
      ? Math.max(
          0,
          Math.min(duration, time)
        )
      : null;

  const segments = (
    output.chunks || []
  )
    .map((chunk, index) => ({

      segment_id: index + 1,

      start_seconds:
        boundTime(chunk.timestamp?.[0]),

      end_seconds:
        boundTime(chunk.timestamp?.[1]),

      text: String(
        chunk.text || ""
      ).trim(),

    }))
    .filter(
      (segment) => segment.text
    );

  return {

    success: true,

    status: "completed",

    model: output.model,

    duration_seconds:
      extracted.duration_seconds,

    sample_rate:
      extracted.sample_rate,

    transcript: String(
      output.text || ""
    ).trim(),

    segments,

    speaker_identification:
      "unavailable",

  };

}


// =========================================
// Complete browser AI workflow
// =========================================

export async function runBrowserWorkflow({

  file,

  video,

  signal,

  options,

  onStage = () => {},

  onFrames = () => {},

  onMessage = () => {},

}) {

  const warnings = [

    "Only the first three representative scenes receive object predictions and image captions.",

    "Image captions, object detections and speech recognition may be incorrect.",

    "Speaker identity and factual accuracy have not been verified.",

  ];


  function stageStart(
    stage,
    message
  ) {

    verifyNotCancelled(signal);

    onStage({

      stage,

      status: "running",

      message,

    });

  }


  function stageDone(
    stage,
    data
  ) {

    verifyNotCancelled(signal);

    onStage({

      stage,

      status: "completed",

      data,

      message: "Stage completed",

    });

  }


  function workerUpdate(message) {

    if (signal?.aborted) return;

    if (message.type === "status") {

      onMessage(message.message);

    }

    if (message.type === "model_progress") {

      const data = message.data;

      if (
        data?.status === "progress" &&
        Number.isFinite(data.progress)
      ) {

        onMessage(
          `Downloading ${data.file || "model"}: ` +
          `${Math.round(data.progress)}%`
        );

      }

    }

    if (message.type === "analysis_progress") {

      onMessage(
        "Analyzing representative frames..."
      );

    }

    if (message.type === "token") {

      onMessage(
        "Refining screenplay action descriptions..."
      );

    }

  }


  // ---------------------------------------
  // Stage 5 - Frame extraction
  // ---------------------------------------

  stageStart(
    5,
    "Extracting video frames..."
  );

  const extraction = await extractBrowserFrames(
    file,
    {

      intervalSeconds: 0.5,

      maxWidth: 640,

      maxHeight: 640,

      onProgress: () =>
        verifyNotCancelled(signal),

    }
  );

  verifyNotCancelled(signal);

  const metadata = extraction.metadata;

  if (
    Math.abs(
      metadata.duration_seconds -
      video.duration_seconds
    ) > 0.5
  ) {

    throw new Error(
      "Decoded video duration does not match the uploaded video."
    );

  }

  const frames = extraction.frames;

  const frameExtraction = {

    extracted_frames: frames.length,

    interval_seconds:
      extraction.interval_seconds,

    frames: frames.map(frameMetadata),

  };

  onFrames(
    frames.slice(0, 24)
  );

  stageDone(
    5,
    frameExtraction
  );


  // ---------------------------------------
  // Stage 6 - Scene detection
  // ---------------------------------------

  stageStart(
    6,
    "Detecting approximate scene boundaries..."
  );

  const sceneResult = await detectBrowserScenes(

    frames,

    metadata.duration_seconds,

    {

      threshold: 0.18,

      minSceneSeconds: 1,

      onProgress: () =>
        verifyNotCancelled(signal),

    }

  );

  const reps = representativeFrames(
    sceneResult,
    frames
  );

  stageDone(
    6,
    sceneResult
  );


  // ---------------------------------------
  // Stage 7 - Object and person detection
  // ---------------------------------------

  stageStart(
    7,
    "Detecting objects and people..."
  );

  const objectResult = await vision(
    {

      type: "detect_objects",

      frames: reps,

      device: "wasm",

      confidence: 0.45,

    },
    signal,
    workerUpdate
  );

  stageDone(
    7,
    objectResult
  );


  // ---------------------------------------
  // Stage 8 - Visual understanding
  // ---------------------------------------

  stageStart(
    8,
    "Generating sampled-frame descriptions..."
  );

  const understandingResult = await vision(
    {

      type: "understand_scenes",

      frames: reps,

      device: "wasm",

    },
    signal,
    workerUpdate
  );

  stageDone(
    8,
    understandingResult
  );

  const analysis = {

    processing_mode: "browser",

    video_metadata: metadata,

    frame_extraction: frameExtraction,

    scene_detection: sceneResult,

    object_detection: objectResult,

    visual_understanding:
      understandingResult,

  };


  // ---------------------------------------
  // Stage 9 - Audio transcription
  // ---------------------------------------

  stageStart(
    9,
    "Transcribing audio in the browser..."
  );

  const transcription = await transcribe(

    file,

    video,

    options,

    signal,

    workerUpdate

  );

  if (transcription.status !== "completed") {

    warnings.push(

      transcription.status === "skipped_no_audio"
        ? "Video metadata reports no audio track."
        : "Audio transcription was explicitly skipped by the user."

    );

  }

  stageDone(
    9,
    transcription
  );


  // ---------------------------------------
  // Stage 10 - Scene integration
  // ---------------------------------------

  stageStart(
    10,
    "Integrating scene information..."
  );

  const integration = integrateBrowserScenes(
    analysis,
    transcription
  );

  stageDone(
    10,
    integration
  );


  // ---------------------------------------
  // Stage 11 - Screenplay generation
  // ---------------------------------------

  stageStart(
    11,
    "Generating the evidence-based screenplay..."
  );

  const screenplay = generateBrowserScreenplay(

    integration,

    video.title || file.name

  );

  if (options.refine) {

    const samples = integration.scenes

      .filter(
        (scene) => scene.visual_description
      )

      .slice(
        0,
        MAX_ANALYZED_SCENES
      );

    if (samples.length) {

      try {

        const output = await narrative(
          {

            type: "refine_screenplay",

            scenes: samples,

          },
          signal,
          workerUpdate
        );

        for (const item of output.results) {

          const target = screenplay.scenes.find(
            (scene) =>
              scene.scene_id === item.scene_id
          );

          if (target && item.suggestion) {

            target.ai_action_suggestion =
              item.suggestion;

          }

        }

        screenplay.ai_refinement_model =
          output.model;

      } catch (error) {

        verifyNotCancelled(signal);

        warnings.push(
          "Optional AI refinement did not finish. " +
          "The evidence-based draft was preserved."
        );

      }

    } else {

      warnings.push(
        "No visual descriptions were available for optional AI refinement."
      );

    }

  }

  const screenplayText =
    formatBrowserScreenplay(screenplay);

  stageDone(
    11,
    {

      screenplay,

      screenplay_text: screenplayText,

    }
  );


  // ---------------------------------------
  // Stage 12 - Screenplay validation
  // ---------------------------------------

  stageStart(
    12,
    "Validating screenplay structure..."
  );

  const validation = validateBrowserScreenplay(
    screenplay,
    integration
  );

  if (!validation.valid) {

    throw new Error(

      (validation.errors || []).join("; ") ||

      "Structural validation failed."

    );

  }

  const result = {

    schema_version: 1,

    ...analysis,

    audio_transcription: transcription,

    integrated_scenes: integration,

    screenplay,

    screenplay_text: screenplayText,

    validation,

    warnings,

  };

  stageDone(
    12,
    validation
  );

  return result;

}


// =========================================
// Retrieve stage evidence
// =========================================

export function browserStageEvidence(
  result,
  stage
) {

  if (!result) return null;

  switch (stage) {

    case 5:
      return result.frame_extraction;

    case 6:
      return result.scene_detection;

    case 7:
      return result.object_detection;

    case 8:
      return result.visual_understanding;

    case 9:
      return result.audio_transcription;

    case 10:
      return result.integrated_scenes;

    case 11:

      return {

        screenplay: result.screenplay,

        screenplay_text:
          result.screenplay_text,

      };

    case 12:
      return result.validation;

    default:
      return null;

  }

}


// =========================================
// Restore frame previews
// =========================================

export async function restoreBrowserFrames(
  file,
  result,
  signal
) {

  const extraction = await extractBrowserFrames(

    file,

    {

      intervalSeconds:
        result.frame_extraction.interval_seconds,

      maxWidth: 640,

      maxHeight: 640,

      onProgress: () =>
        verifyNotCancelled(signal),

    }

  );

  verifyNotCancelled(signal);

  return extraction.frames.slice(
    0,
    24
  );

}