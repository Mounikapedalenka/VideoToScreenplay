import {
  formatTimestamp,
} from "./browserVideoService.js";


// ================================================
// CONFIGURATION
// ================================================

const ANALYSIS_SIZE = 64;

const DEFAULT_THRESHOLD = 0.18;

const DEFAULT_MIN_SCENE_SECONDS = 1;


// ================================================
// READ IMAGE PIXELS
// ================================================

async function readFramePixels(blob) {

  const bitmap =
    await createImageBitmap(blob);

  try {

    const canvas =
      document.createElement("canvas");

    canvas.width = ANALYSIS_SIZE;

    canvas.height = ANALYSIS_SIZE;

    const context = canvas.getContext(
      "2d",
      {
        willReadFrequently: true,
      }
    );

    if (!context) {

      throw new Error(
        "Unable to initialize scene analysis."
      );

    }

    context.drawImage(

      bitmap,

      0,

      0,

      ANALYSIS_SIZE,

      ANALYSIS_SIZE

    );

    return context.getImageData(

      0,

      0,

      ANALYSIS_SIZE,

      ANALYSIS_SIZE

    ).data;

  } finally {

    bitmap.close();

  }

}


// ================================================
// CALCULATE FRAME DIFFERENCE
// ================================================

function calculateFrameDifference(
  previous,
  current
) {

  let totalDifference = 0;

  let comparedChannels = 0;

  for (
    let index = 0;
    index < previous.length;
    index += 4
  ) {

    totalDifference += Math.abs(
      previous[index] -
      current[index]
    );

    totalDifference += Math.abs(
      previous[index + 1] -
      current[index + 1]
    );

    totalDifference += Math.abs(
      previous[index + 2] -
      current[index + 2]
    );

    comparedChannels += 3;

  }

  return (
    totalDifference /
    (comparedChannels * 255)
  );

}


// ================================================
// BUILD SCENE
// ================================================

function createScene(

  sceneNumber,

  sceneFrames,

  startTime,

  endTime

) {

  const representativeIndex =
    Math.floor(
      (sceneFrames.length - 1) / 2
    );

  const representativeFrame =
    sceneFrames[representativeIndex];

  return {

    scene_id:
      crypto.randomUUID(),

    scene_number:
      sceneNumber,

    start_seconds:
      startTime,

    end_seconds:
      endTime,

    duration_seconds:
      endTime - startTime,

    start_timestamp:
      formatTimestamp(startTime),

    end_timestamp:
      formatTimestamp(endTime),

    frame_count:
      sceneFrames.length,

    frame_ids:
      sceneFrames.map(
        (frame) => frame.frame_id
      ),

    representative_frame_id:
      representativeFrame.frame_id,

  };

}


// ================================================
// DETECT VIDEO SCENES
// ================================================

export async function detectBrowserScenes(

  frames,

  durationSeconds,

  {
    threshold = DEFAULT_THRESHOLD,

    minSceneSeconds =
      DEFAULT_MIN_SCENE_SECONDS,

    onProgress = () => {},

  } = {}

) {

  if (
    !Array.isArray(frames) ||
    frames.length === 0
  ) {

    throw new Error(
      "No video frames are available."
    );

  }

  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {

    throw new Error(
      "Invalid video duration."
    );

  }

  if (
    !Number.isFinite(threshold) ||
    threshold <= 0 ||
    threshold > 1
  ) {

    throw new Error(
      "Scene threshold must be between 0 and 1."
    );

  }

  if (
    !Number.isFinite(minSceneSeconds) ||
    minSceneSeconds <= 0
  ) {

    throw new Error(
      "Invalid minimum scene duration."
    );

  }

  const orderedFrames =
    [...frames].sort(

      (first, second) =>
        first.timestamp - second.timestamp

    );

  const scenes = [];

  const boundaries = [];

  const sampledDifferences = [];

  let sceneStartIndex = 0;

  let sceneStartTime = 0;

  let previousPixels =
    await readFramePixels(
      orderedFrames[0].blob
    );

  for (

    let index = 1;

    index < orderedFrames.length;

    index++

  ) {

    const currentFrame =
      orderedFrames[index];

    const currentPixels =
      await readFramePixels(
        currentFrame.blob
      );

    const difference =
      calculateFrameDifference(

        previousPixels,

        currentPixels

      );

    const timestamp =
      currentFrame.timestamp;

    sampledDifferences.push({

      timestamp,

      score:
        Number(difference.toFixed(4)),

    });

    const sceneDuration =
      timestamp - sceneStartTime;

    const remainingDuration =
      durationSeconds - timestamp;

    const isSceneBoundary =

      difference >= threshold &&

      sceneDuration >= minSceneSeconds &&

      remainingDuration >= minSceneSeconds;

    if (isSceneBoundary) {

      const sceneFrames =
        orderedFrames.slice(

          sceneStartIndex,

          index

        );

      scenes.push(

        createScene(

          scenes.length + 1,

          sceneFrames,

          sceneStartTime,

          timestamp

        )

      );

      boundaries.push({

        timestamp,

        score:
          Number(difference.toFixed(4)),

      });

      sceneStartIndex = index;

      sceneStartTime = timestamp;

    }

    previousPixels = currentPixels;

    onProgress({

      progress: Math.round(

        (
          (index + 1) /
          orderedFrames.length
        ) * 100

      ),

      message:
        `Analyzing frame ${index + 1} of ${
          orderedFrames.length
        }`,

    });

  }


  // ==============================================
  // CREATE FINAL SCENE
  // ==============================================

  const finalFrames =
    orderedFrames.slice(
      sceneStartIndex
    );

  if (finalFrames.length) {

    scenes.push(

      createScene(

        scenes.length + 1,

        finalFrames,

        sceneStartTime,

        durationSeconds

      )

    );

  }

  onProgress({

    progress: 100,

    message:
      "Scene detection completed",

  });

  return {

    success: true,

    algorithm:
      "browser_rgb_frame_difference",

    threshold,

    total_scenes:
      scenes.length,

    boundaries,

    sampled_differences:
      sampledDifferences,

    scenes,

  };

}