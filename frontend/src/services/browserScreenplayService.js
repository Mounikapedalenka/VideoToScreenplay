export function integrateBrowserScenes(
  analysis,
  transcription
) {

  const scenes =
    analysis.scene_detection?.scenes;

  const duration = Number(
    analysis.video_metadata?.duration_seconds
  );

  if (
    !Array.isArray(scenes) ||
    !scenes.length ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 60.5
  ) {

    throw new Error("Invalid scene analysis results.");

  }

  const objectResults =
    analysis.object_detection?.results || [];

  const visualResults =
    analysis.visual_understanding?.results || [];

  const sceneIds = new Set();

  const integrated = scenes.map(
    (scene, index) => {

      const start = scene.start_seconds;
      const end = scene.end_seconds;

      if (
        !scene.scene_id ||
        sceneIds.has(scene.scene_id) ||
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end <= start ||
        end > duration + 0.1
      ) {

        throw new Error("Invalid scene boundaries.");

      }

      sceneIds.add(scene.scene_id);

      const objectScene = objectResults.find(
        (item) => item.scene_id === scene.scene_id
      );

      const visualScene = visualResults.find(
        (item) => item.scene_id === scene.scene_id
      );

      const objectCounts = {};

      for (
        const detection of objectScene?.detections || []
      ) {

        if (
          typeof detection.label !== "string" ||
          detection.label === "person"
        ) {
          continue;
        }

        const label = detection.label;

        if (
          ["__proto__", "constructor", "prototype"]
            .includes(label)
        ) {
          continue;
        }

        objectCounts[label] =
          (objectCounts[label] || 0) + 1;

      }

      return {
        scene_id: scene.scene_id,

        scene_number: index + 1,

        start_seconds: start,

        end_seconds: end,

        duration_seconds: end - start,

        visual_description:
          visualScene?.description || null,

        people_detected:
          objectScene?.person_count ?? null,

        objects: objectCounts,

        visual_evidence_available:
          Boolean(visualScene || objectScene),

        dialogue: [],
      };

    }
  );

  for (let i = 1; i < integrated.length; i++) {

    if (
      integrated[i].start_seconds <
      integrated[i - 1].end_seconds - 0.01
    ) {

      throw new Error("Overlapping scene boundaries.");

    }

  }

  const unassignedDialogue = [];

  for (const segment of transcription.segments || []) {

    let bestScene = null;

    let largestOverlap = 0;

    if (
      Number.isFinite(segment.start_seconds) &&
      Number.isFinite(segment.end_seconds) &&
      segment.end_seconds > segment.start_seconds
    ) {

      for (const scene of integrated) {

        const overlap = Math.max(
          0,

          Math.min(
            scene.end_seconds,
            segment.end_seconds
          ) -

          Math.max(
            scene.start_seconds,
            segment.start_seconds
          )
        );

        if (overlap > largestOverlap) {

          largestOverlap = overlap;

          bestScene = scene;

        }

      }

    }

    const dialogue = {
      ...segment,
      speaker: "UNKNOWN SPEAKER",
    };

    if (bestScene) {

      bestScene.dialogue.push(dialogue);

    } else {

      unassignedDialogue.push(dialogue);

    }

  }

  return {

    success: true,

    processing_mode: "browser",

    total_scenes: integrated.length,

    scenes: integrated,

    full_transcript: transcription.transcript,

    unassigned_dialogue: unassignedDialogue,

    warnings: [
      "Visual descriptions are based on sampled frames.",
      "Object detections may contain incorrect predictions.",
      "Speaker identities are not established.",
      "Dialogue crossing a scene boundary is assigned to the scene with greatest overlap.",
    ],

  };

}


export function generateBrowserScreenplay(
  integration,
  title
) {

  return {

    title: title || "Untitled Screenplay",

    processing_mode: "browser",

    generated_at: new Date().toISOString(),

    total_scenes: integration.total_scenes,

    scenes: integration.scenes.map((scene) => ({

      scene_id: scene.scene_id,

      scene_number: scene.scene_number,

      start_seconds: scene.start_seconds,

      end_seconds: scene.end_seconds,

      heading: `SCENE ${scene.scene_number}`,

      action:
        scene.visual_description ||
        "Visual description unavailable.",

      ai_action_suggestion: null,

      people_detected: scene.people_detected,

      objects: scene.objects,

      dialogue: scene.dialogue.map(
        (segment) => ({ ...segment })
      ),

    })),

    full_transcript: integration.full_transcript,

    unassigned_dialogue:
      integration.unassigned_dialogue.map(
        (segment) => ({ ...segment })
      ),

  };

}


export function validateBrowserScreenplay(
  screenplay,
  integration
) {

  const errors = [];

  const warnings = [...integration.warnings];

  if (
    screenplay.scenes.length !==
    integration.scenes.length
  ) {

    errors.push("Scene count does not match.");

  }

  const ids = new Set();

  const originalScenes = new Map(
    integration.scenes.map(
      (scene) => [scene.scene_id, scene]
    )
  );

  const originalDialogue = new Map(
    [
      ...integration.scenes.flatMap(
        (scene) => scene.dialogue
      ),
      ...integration.unassigned_dialogue,
    ].map(
      (segment) => [segment.segment_id, segment.text]
    )
  );

  const usedSegments = new Set();

  const outputDialogue = [
    ...screenplay.scenes.flatMap(
      (scene) => scene.dialogue
    ),
    ...screenplay.unassigned_dialogue,
  ];

  for (const scene of screenplay.scenes) {

    const original = originalScenes.get(scene.scene_id);

    if (
      !original ||
      ids.has(scene.scene_id) ||
      scene.start_seconds !== original.start_seconds ||
      scene.end_seconds !== original.end_seconds
    ) {

      errors.push(
        `Invalid source data for scene ${scene.scene_number}.`
      );

    }

    ids.add(scene.scene_id);

    if (
      !Number.isFinite(scene.start_seconds) ||
      !Number.isFinite(scene.end_seconds) ||
      scene.end_seconds <= scene.start_seconds
    ) {

      errors.push(
        `Invalid scene ${scene.scene_number} timestamps.`
      );

    }

    if (scene.ai_action_suggestion) {

      warnings.push(
        `Scene ${scene.scene_number}: AI suggestion requires visual review.`
      );

    }

  }

  for (const segment of outputDialogue) {

    if (
      usedSegments.has(segment.segment_id) ||
      originalDialogue.get(segment.segment_id) !==
        segment.text
    ) {

      errors.push(
        `Changed or duplicated dialogue segment ${segment.segment_id}.`
      );

    }

    usedSegments.add(segment.segment_id);

  }

  if (
    usedSegments.size !== originalDialogue.size
  ) {

    errors.push("Some dialogue segments are missing.");

  }

  if (screenplay.unassigned_dialogue.length) {

    warnings.push(
      "Some dialogue could not be aligned to a scene."
    );

  }

  return {

    valid: errors.length === 0,

    validation_type: "structural",

    factual_accuracy_verified: false,

    total_scenes: screenplay.scenes.length,

    total_dialogue_segments: outputDialogue.length,

    errors,

    warnings,

  };

}


export function formatBrowserScreenplay(screenplay) {

  const lines = [

    screenplay.title.toUpperCase(),

    "=".repeat(45),

  ];

  for (const scene of screenplay.scenes) {

    lines.push(
      "",
      scene.heading,
      `[${scene.start_seconds.toFixed(2)}s - ${scene.end_seconds.toFixed(2)}s]`,
      "",
      scene.action,
      ""
    );

    if (scene.people_detected !== null) {

      lines.push(
        `People detected: ${scene.people_detected}`
      );

    }

    const objects = Object.entries(
      scene.objects
    ).map(
      ([name, count]) => `${name} (${count})`
    );

    if (objects.length) {

      lines.push(
        `Detected objects: ${objects.join(", ")}`
      );

    }

    if (scene.ai_action_suggestion) {

      lines.push(
        "",
        "[AI ACTION SUGGESTION - REVIEW REQUIRED]",
        scene.ai_action_suggestion,
        ""
      );

    }

    for (const dialogue of scene.dialogue) {

      lines.push(
        "",
        dialogue.speaker,
        dialogue.text
      );

    }

    lines.push("", "-".repeat(45));

  }

  if (screenplay.unassigned_dialogue.length) {

    lines.push(
      "",
      "UNASSIGNED DIALOGUE",
      ""
    );

    for (const segment of screenplay.unassigned_dialogue) {

      lines.push(
        segment.speaker,
        segment.text,
        ""
      );

    }

  }

  lines.push(
    "",
    "FULL AUDIO TRANSCRIPT",
    screenplay.full_transcript || "[No speech recognized]"
  );

  return lines.join("\n");

}