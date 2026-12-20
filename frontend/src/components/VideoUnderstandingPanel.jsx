import {
  useEffect,
  useState,
} from "react";

import {
  startVideoUnderstanding,
  getVideoUnderstandingStatus,
  getVideoUnderstandingResult,
} from "../services/videoUnderstandingService";

const ACTIVE_STATUSES = [
  "pending",
  "running",
];

const formatTime = (seconds = 0) => {

  const value = Math.max(
    0,
    Number(seconds) || 0
  );

  const minutes = Math.floor(
    value / 60
  );

  const remaining = (
    value % 60
  ).toFixed(2);

  return (
    String(minutes).padStart(2, "0")
    + ":"
    + remaining.padStart(5, "0")
  );
};

const getErrorMessage = (error) => {

  const data = error?.response?.data;

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  return (
    data?.message
    || error?.message
    || "Video understanding request failed."
  );
};

function SceneUnderstandingCard({
  scene,
  onSeek,
}) {

  const evidenceMap = new Map(

    scene.sampled_frames.map(
      (frame) => [
        frame.frame_id,
        frame,
      ]
    )

  );

  return (

    <div
      className="
        rounded-2xl
        border border-white/10
        bg-[#191922]
        p-5
      "
    >

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h3 className="text-lg font-semibold text-white">
            Scene {scene.scene_number}
          </h3>

          <p className="mt-1 text-sm text-slate-400">

            {formatTime(scene.start_time)}

            {" — "}

            {formatTime(scene.end_time)}

          </p>

        </div>

        <button
          type="button"
          onClick={() =>
            onSeek?.(
              scene.start_time
            )
          }
          className="
            rounded-lg
            border border-violet-500/30
            bg-violet-500/10
            px-4 py-2
            text-sm text-violet-300
            hover:bg-violet-500/20
          "
        >
          Play scene
        </button>

      </div>

      <div className="mt-4 flex flex-wrap gap-2">

        <span
          className="
            rounded-full
            bg-violet-500/10
            px-3 py-1
            text-xs capitalize
            text-violet-300
          "
        >
          {scene.setting_type}
        </span>

        <span
          className="
            rounded-full
            bg-amber-500/10
            px-3 py-1
            text-xs
            text-amber-300
          "
        >
          Review required
        </span>

        <span
          className="
            rounded-full
            bg-white/5
            px-3 py-1
            text-xs
            text-slate-300
          "
        >

          {scene.sampled_frames.length} frames

        </span>

      </div>

      <div className="mt-5">

        <h4 className="mb-2 font-medium text-white">
          Possible location
        </h4>

        <p className="text-sm text-slate-300">
          {scene.location_hint || "Uncertain"}
        </p>

      </div>

      <div
        className="
          mt-5 rounded-xl
          border border-white/10
          bg-white/5
          p-4
        "
      >

        <h4 className="mb-2 font-medium text-white">
          AI scene description
        </h4>

        <p className="whitespace-pre-wrap text-sm leading-7 text-slate-300">

          {scene.scene_description
            || "No validated structured description available."}

        </p>

      </div>

      <div className="mt-5">

        <h4 className="mb-3 font-medium text-white">
          Visible action candidates
        </h4>

        {scene.visible_actions.length === 0 ? (

          <p className="text-sm text-slate-400">
            No structured action candidates available.
          </p>

        ) : (

          <div className="space-y-3">

            {scene.visible_actions.map(
              (action, index) => (

                <div
                  key={index}
                  className="
                    rounded-xl
                    border border-white/10
                    bg-white/5
                    p-4
                  "
                >

                  <p className="text-sm leading-6 text-white">
                    {action.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">

                    <span className="text-xs text-slate-400">
                      Referenced frames:
                    </span>

                    {action.evidence_frame_ids.map(
                      (frameId, evidenceIndex) => {

                        const frame =
                          evidenceMap.get(frameId);

                        if (!frame) {
                          return null;
                        }

                        return (

                          <button
                            key={`${frameId}-${evidenceIndex}`}
                            type="button"
                            onClick={() =>
                              onSeek?.(
                                frame.timestamp_seconds
                              )
                            }
                            className="
                              rounded-md
                              bg-violet-500/15
                              px-2 py-1
                              text-xs
                              text-violet-300
                              hover:bg-violet-500/25
                            "
                          >

                            {frameId}

                            {" · "}

                            {formatTime(
                              frame.timestamp_seconds
                            )}

                          </button>

                        );
                      }
                    )}

                  </div>

                </div>

              )
            )}

          </div>

        )}

      </div>

      <div className="mt-5">

        <h4 className="mb-3 font-medium text-white">
          Sampled evidence frames
        </h4>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

          {scene.sampled_frames.map(
            (frame) => (

              <button
                key={frame.frame_id}
                type="button"
                onClick={() =>
                  onSeek?.(
                    frame.timestamp_seconds
                  )
                }
                className="
                  rounded-lg
                  border border-white/10
                  bg-white/5
                  p-3
                  text-left
                  hover:border-violet-500/50
                "
              >

                <div className="text-sm font-medium text-white">
                  {frame.frame_id}
                </div>

                <div className="mt-1 text-xs text-violet-300">
                  {formatTime(
                    frame.timestamp_seconds
                  )}
                </div>

                <div className="mt-1 text-xs text-slate-500">

                  Frame {frame.frame_index}

                </div>

              </button>

            )
          )}

        </div>

      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">

        <div>

          <h4 className="mb-2 text-sm font-medium text-white">
            Stage 7 object categories
          </h4>

          <div className="flex flex-wrap gap-2">

            {scene.stage7_object_labels.length === 0 && (

              <p className="text-xs text-slate-400">
                No objects recorded.
              </p>

            )}

            {scene.stage7_object_labels.map(
              (label) => (

                <span
                  key={label}
                  className="
                    rounded-full
                    bg-emerald-500/10
                    px-3 py-1
                    text-xs capitalize
                    text-emerald-300
                  "
                >
                  {label}
                </span>

              )
            )}

          </div>

        </div>

        <div>

          <h4 className="mb-2 text-sm font-medium text-white">
            Stage 7 character tracks
          </h4>

          <div className="flex flex-wrap gap-2">

            {scene.stage7_character_ids.length === 0 && (

              <p className="text-xs text-slate-400">
                No character tracks recorded.
              </p>

            )}

            {scene.stage7_character_ids.map(
              (id) => (

                <span
                  key={id}
                  className="
                    rounded-full
                    bg-violet-500/10
                    px-3 py-1
                    text-xs
                    text-violet-300
                  "
                >
                  {id}
                </span>

              )
            )}

          </div>

        </div>

      </div>

      <p className="mt-3 text-xs text-slate-500">
        Character tracks are scene-level reference data
        and have not been assigned to individual actions.
      </p>

      {scene.parse_status === "unparsed" && (

        <div
          className="
            mt-4 rounded-xl
            border border-amber-500/20
            bg-amber-500/10
            p-4
          "
        >

          <p className="text-sm text-amber-300">
            The model response could not be validated
            as structured observations.
          </p>

          {scene.unstructured_draft && (

            <details className="mt-3">

              <summary className="cursor-pointer text-xs text-amber-300">
                View unverified model response
              </summary>

              <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-300">

                {scene.unstructured_draft}

              </p>

            </details>

          )}

        </div>

      )}

    </div>

  );
}

export default function VideoUnderstandingPanel({
  videoId,
  objectStatus,
  onSeek,
}) {

  const [processingStatus, setProcessingStatus] =
    useState(null);

  const [result, setResult] =
    useState(null);

  const [framesPerScene, setFramesPerScene] =
    useState(4);

  const [starting, setStarting] =
    useState(false);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  const status = (
    processingStatus?.status || "idle"
  );

  const isProcessing = (
    ACTIVE_STATUSES.includes(status)
  );

  const canStart = (
    objectStatus === "completed"
    && processingStatus !== null
    && !starting
    && !isProcessing
    && status !== "completed"
  );

  useEffect(() => {

    if (!videoId) {
      return undefined;
    }

    let active = true;

    let timer;

    const controller = new AbortController();

    const loadStatus = async () => {

      try {

        const data =
          await getVideoUnderstandingStatus(
            videoId,
            controller.signal
          );

        if (!active) {
          return;
        }

        setProcessingStatus(data);

        setError("");

        if (data.status === "completed") {

          const understandingResult =
            await getVideoUnderstandingResult(
              videoId,
              controller.signal
            );

          if (active) {

            setResult(
              understandingResult
            );

          }

          return;
        }

        if (
          ACTIVE_STATUSES.includes(
            data.status
          )
        ) {

          timer = setTimeout(
            loadStatus,
            2000
          );

        }

      } catch (err) {

        if (
          !active
          || controller.signal.aborted
        ) {
          return;
        }

        setError(
          getErrorMessage(err)
        );

      }

    };

    loadStatus();

    return () => {

      active = false;

      clearTimeout(timer);

      controller.abort();

    };

  }, [
    videoId,
    objectStatus,
    refreshKey,
  ]);

  const handleStart = async () => {

    if (!canStart) {
      return;
    }

    setStarting(true);

    setError("");

    setResult(null);

    try {

      const data =
        await startVideoUnderstanding(
          videoId,
          framesPerScene
        );

      setProcessingStatus(data);

      setRefreshKey(
        (previous) => previous + 1
      );

    } catch (err) {

      setError(
        getErrorMessage(err)
      );

    } finally {

      setStarting(false);

    }

  };

  const progress = Math.min(
    100,
    Math.max(
      0,
      processingStatus?.progress || 0
    )
  );

  return (

    <section
      className="
        mt-6 rounded-2xl
        border border-white/10
        bg-[#13131c]
        p-5 sm:p-6
      "
    >

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="text-xl font-semibold text-white">
            AI Video Understanding
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            Vision-language scene analysis
          </p>

        </div>

        <span
          className={`
            rounded-full border
            px-3 py-1
            text-sm capitalize

            ${
              status === "completed"
                ? "border-emerald-500/30 text-emerald-400"
                : status === "failed"
                ? "border-red-500/30 text-red-400"
                : "border-violet-500/30 text-violet-300"
            }
          `}
        >
          {status}
        </span>

      </div>

      {!processingStatus && !error && (

        <p className="mt-4 text-sm text-slate-400">
          Loading processing status...
        </p>

      )}

      {objectStatus !== "completed"
        && status === "idle" && (

          <div
            className="
              mt-4 rounded-xl
              border border-amber-500/20
              bg-amber-500/10
              p-4 text-sm text-amber-300
            "
          >
            Complete Stage 7 object detection first.
          </div>

        )}

      {status !== "completed" && (

        <div className="mt-5">

          <label
            htmlFor={`vlm-frames-${videoId}`}
            className="text-sm text-slate-300"
          >
            Frames analyzed per scene
          </label>

          <select
            id={`vlm-frames-${videoId}`}
            value={framesPerScene}
            disabled={starting || isProcessing}
            onChange={(event) =>
              setFramesPerScene(
                Number(event.target.value)
              )
            }
            className="
              mt-2 w-full rounded-xl
              border border-white/10
              bg-[#1d1d29]
              p-3 text-white
              disabled:opacity-50
            "
          >

            <option value={2}>
              2 frames — Faster processing
            </option>

            <option value={4}>
              4 frames — Recommended
            </option>

            <option value={6}>
              6 frames — More visual evidence
            </option>

            <option value={8}>
              8 frames — Slower processing
            </option>

          </select>

          <button
            type="button"
            disabled={!canStart}
            onClick={handleStart}
            className="
              mt-4 w-full rounded-xl
              bg-violet-600
              py-3 font-semibold
              text-white
              hover:bg-violet-500
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
          >

            {starting

              ? "Starting..."

              : isProcessing

              ? "Analyzing video..."

              : status === "failed"

              ? "Retry Video Understanding"

              : "Start Video Understanding"

            }

          </button>

        </div>

      )}

      {status !== "idle" && (

        <div className="mt-5">

          <div className="mb-2 flex justify-between gap-3 text-sm">

            <span className="text-slate-300">

              {processingStatus?.message
                || "Processing"}

            </span>

            <span className="text-violet-300">
              {progress}%
            </span>

          </div>

          <div
            role="progressbar"
            aria-label="Video understanding progress"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-white/10"
          >

            <div
              style={{
                width: `${progress}%`,
              }}
              className={`
                h-full rounded-full
                transition-all duration-500

                ${
                  status === "completed"
                    ? "bg-emerald-500"
                    : status === "failed"
                    ? "bg-red-500"
                    : "bg-violet-500"
                }
              `}
            />

          </div>

        </div>

      )}

      {(error
        || processingStatus?.error_message) && (

        <div
          className="
            mt-4 rounded-xl
            border border-red-500/20
            bg-red-500/10
            p-4 text-sm text-red-300
          "
        >

          {error
            || processingStatus.error_message}

        </div>

      )}

      <button
        type="button"
        onClick={() =>
          setRefreshKey(
            (previous) => previous + 1
          )
        }
        className="mt-4 text-sm text-violet-300 hover:underline"
      >
        Refresh status
      </button>

      {result && (

        <div className="mt-6 space-y-5">

          <p className="break-all text-xs text-slate-400">

            Model: {result.model_name}

          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

            {[
              {
                label: "Scenes analyzed",
                value: result.summary.scene_count,
              },

              {
                label: "Evidence frames",
                value: result.summary.sampled_frame_count,
              },

              {
                label: "Structured scenes",
                value: result.summary.parsed_scene_count,
              },

              {
                label: "Action candidates",
                value: result.summary.action_candidate_count,
              },
            ].map(
              (item) => (

                <div
                  key={item.label}
                  className="
                    rounded-xl
                    border border-white/10
                    bg-white/5
                    p-4
                  "
                >

                  <p className="text-xs text-slate-400">
                    {item.label}
                  </p>

                  <p className="mt-2 text-2xl font-semibold text-white">
                    {item.value}
                  </p>

                </div>

              )
            )}

          </div>

          <div
            className="
              rounded-xl
              border border-amber-500/20
              bg-amber-500/10
              p-4 text-sm text-amber-300
            "
          >

            AI-generated descriptions require review.
            Evidence references alone do not establish
            factual accuracy. No audio was analyzed.

          </div>

          {result.summary.unparsed_scene_count > 0 && (

            <p className="text-sm text-amber-300">

              {result.summary.unparsed_scene_count}

              {" scene(s) need structured-output review."}

            </p>

          )}

          <h3 className="text-lg font-semibold text-white">
            Scene understanding results
          </h3>

          {result.items.map(
            (scene) => (

              <SceneUnderstandingCard
                key={scene.scene_number}
                scene={scene}
                onSeek={onSeek}
              />

            )
          )}

        </div>

      )}

    </section>

  );
}