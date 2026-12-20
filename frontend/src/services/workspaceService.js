import api from "./api";

import {
  getErrorMessage,
} from "../utils/formatters";

export const PIPELINE_STAGES = [
  {
    number: 5,
    title: "Video processing",
    path: "processing",
  },
  {
    number: 6,
    title: "Scene detection",
    path: "scenes",
  },
  {
    number: 7,
    title: "Object and character detection",
    path: "objects",
  },
  {
    number: 8,
    title: "Video understanding",
    path: "understanding",
  },
  {
    number: 9,
    title: "Audio transcription",
    path: "audio",
  },
  {
    number: 10,
    title: "Scene integration",
    path: "integration",
  },
  {
    number: 11,
    title: "Screenplay generation",
    path: "screenplay-generation",
  },
  {
    number: 12,
    title: "Screenplay validation",
    path: "screenplay-validation",
  },
];

function unwrap(response) {

  const body = response.data;

  if (body?.success === false) {

    throw new Error(
      body.message || "Request failed"
    );
  }

  if (

    body

    && typeof body === "object"

    && "data" in body

  ) {

    return body.data;
  }

  return body;
}

export async function uploadWorkspaceVideo({
  title,
  file,
  signal,
  onProgress,
}) {

  const formData = new FormData();

  formData.append("title", title);

  formData.append("file", file);

  const response = await api.post(
    "/videos/upload",

    formData,

    {
      signal,

      timeout: 180000,

      headers: {
        "Content-Type": undefined,
      },

      onUploadProgress: (event) => {

        if (!event.total) {

          onProgress?.(null);

          return;
        }

        const percentage = Math.min(
          100,
          Math.round(
            (event.loaded / event.total) * 100
          )
        );

        onProgress?.(percentage);
      },
    }
  );

  return unwrap(response);
}

async function safeGet(path, signal) {

  try {

    const response = await api.get(
      path,
      {
        signal,
        timeout: 15000,
      }
    );

    return {
      ok: true,
      data: unwrap(response),
      error: "",
    };

  } catch (error) {

    return {
      ok: false,
      data: null,
      error: getErrorMessage(error),
      httpStatus: error.response?.status,
    };
  }
}
export function getStageState(result) {

  if (!result?.ok) {

    return "unavailable";
  }

  if (result.data == null) {

    return "idle";
  }

  const state = String(

    result.data?.status

    ?? result.data?.processing_status

    ?? "unknown"

  ).toLowerCase();

  if (

    state === "completed"

    && result.data?.outcome === "failed"

  ) {

    return "failed";
  }

  return state;
}
export async function fetchWorkspace(
  videoId,
  signal,
) {

  const id = encodeURIComponent(videoId);

  const statusResults = await Promise.all(

    PIPELINE_STAGES.map(async (stage) => {

      const result = await safeGet(
        `/${stage.path}/${id}/status`,
        signal
      );

      return [
        stage.number,
        result,
      ];
    })
  );

  const statuses = Object.fromEntries(
    statusResults
  );

  function isCompleted(number) {

    return (
      getStageState(statuses[number])
      === "completed"
    );
  }

  const skipped = {
    ok: false,
    data: null,
    error: "",
    skipped: true,
  };

  // Retrieve results only after the relevant
  // processing stage reports completion.

  const [
    detectedScenes,
    integration,
    screenplay,
  ] = await Promise.all([

    isCompleted(6)

      ? safeGet(
          `/scenes/${id}`,
          signal
        )

      : skipped,

    isCompleted(10)

      ? safeGet(
          `/integration/${id}`,
          signal
        )

      : skipped,

    isCompleted(11)

      ? safeGet(
          `/screenplay-generation/${id}`,
          signal
        )

      : skipped,
  ]);

  return {
    statuses,
    detectedScenes,
    integration,
    screenplay,
  };
}