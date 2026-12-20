import {
  useEffect,
  useState,
} from "react";

import {
  getObjectDetectionStatus,
  getObjectDetectionResult,
  startObjectDetection,
} from "../services/objectDetectionService";

const ACTIVE_STATUSES = [
  "pending",
  "running",
];

const formatTimestamp = (seconds = 0) => {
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

const formatConfidence = (confidence) => {
  return (
    Math.round(confidence * 100)
    + "%"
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
    || "Object detection request failed."
  );
};

function CharacterCard({
  character,
  onSeek,
}) {
  return (
    <div
      className="
        rounded-xl
        border border-white/10
        bg-white/5
        p-4
      "
    >
      <div className="flex items-center justify-between gap-3">

        <div>
          <p className="font-semibold text-white">
            {character.character_id}
          </p>

          <p className="text-xs text-slate-400">
            Anonymous person track
          </p>
        </div>

        <span
          className="
            rounded-full
            bg-violet-500/15
            px-3 py-1
            text-xs
            text-violet-300
          "
        >
          {formatConfidence(
            character.confidence
          )}
        </span>

      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">

        <div>
          <p className="text-slate-400">
            First seen
          </p>

          <button
            type="button"
            onClick={() =>
              onSeek?.(
                character.first_seen
              )
            }
            className="mt-1 text-violet-300 hover:underline"
          >
            {formatTimestamp(
              character.first_seen
            )}
          </button>
        </div>

        <div>
          <p className="text-slate-400">
            Last seen
          </p>

          <p className="mt-1 text-white">
            {formatTimestamp(
              character.last_seen
            )}
          </p>
        </div>

        <div>
          <p className="text-slate-400">
            Track ID
          </p>

          <p className="mt-1 text-white">
            {character.track_id}
          </p>
        </div>

        <div>
          <p className="text-slate-400">
            Frames seen
          </p>

          <p className="mt-1 text-white">
            {character.frames_seen}
          </p>
        </div>

      </div>
    </div>
  );
}

function SceneObservation({
  scene,
  onSeek,
}) {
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
          <h4 className="text-lg font-semibold text-white">
            Scene {scene.scene_number}
          </h4>

          <p className="mt-1 text-sm text-slate-400">

            {formatTimestamp(scene.start_time)}

            {" — "}

            {formatTimestamp(scene.end_time)}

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

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">

        <div className="rounded-lg bg-white/5 p-3">

          <p className="text-xs text-slate-400">
            Character tracks
          </p>

          <p className="mt-1 text-xl font-semibold text-white">
            {scene.characters.length}
          </p>

        </div>

        <div className="rounded-lg bg-white/5 p-3">

          <p className="text-xs text-slate-400">
            Object categories
          </p>

          <p className="mt-1 text-xl font-semibold text-white">
            {scene.objects.length}
          </p>

        </div>

        <div className="rounded-lg bg-white/5 p-3">

          <p className="text-xs text-slate-400">
            Peak people detected
          </p>

          <p className="mt-1 text-xl font-semibold text-white">
            {scene.peak_people}
          </p>

        </div>

      </div>

      <h5 className="mb-3 mt-6 font-medium text-white">
        Detected characters
      </h5>

      {scene.characters.length === 0 ? (

        <p className="text-sm text-slate-400">
          No person tracks were recorded.
        </p>

      ) : (

        <div className="grid gap-3 md:grid-cols-2">

          {scene.characters.map(
            (character) => (
              <CharacterCard
                key={character.character_id}
                character={character}
                onSeek={onSeek}
              />
            )
          )}

        </div>

      )}

      <h5 className="mb-3 mt-6 font-medium text-white">
        Detected objects
      </h5>

      {scene.objects.length === 0 ? (

        <p className="text-sm text-slate-400">
          No object observations were recorded.
        </p>

      ) : (

        <div className="overflow-x-auto">

          <table
            className="
              w-full
              min-w-[580px]
              text-left
              text-sm
            "
          >

            <thead className="text-slate-400">

              <tr>
                <th className="p-3">
                  Object
                </th>

                <th className="p-3">
                  Confidence
                </th>

                <th className="p-3">
                  Peak count
                </th>

                <th className="p-3">
                  First seen
                </th>

                <th className="p-3">
                  Last seen
                </th>
              </tr>

            </thead>

            <tbody>

              {scene.objects.map(
                (object) => (

                  <tr
                    key={object.label}
                    className="border-t border-white/10"
                  >

                    <td className="p-3 capitalize text-white">
                      {object.label}
                    </td>

                    <td className="p-3 text-emerald-400">
                      {formatConfidence(
                        object.confidence
                      )}
                    </td>

                    <td className="p-3 text-white">
                      {object.peak_count}
                    </td>

                    <td className="p-3">

                      <button
                        type="button"
                        onClick={() =>
                          onSeek?.(
                            object.first_seen
                          )
                        }
                        className="text-violet-300 hover:underline"
                      >
                        {formatTimestamp(
                          object.first_seen
                        )}
                      </button>

                    </td>

                    <td className="p-3 text-slate-300">
                      {formatTimestamp(
                        object.last_seen
                      )}
                    </td>

                  </tr>

                )
              )}

            </tbody>

          </table>

        </div>

      )}

      {scene.warnings?.length > 0 && (

        <ul
          className="
            mt-4 list-disc
            space-y-1
            rounded-lg
            bg-amber-500/10
            p-4 pl-8
            text-xs text-amber-300
          "
        >

          {scene.warnings.map(
            (warning) => (
              <li key={warning}>
                {warning}
              </li>
            )
          )}

        </ul>

      )}

    </div>
  );
}

export default function ObjectDetectionPanel({
  videoId,
  sceneStatus,
  onSeek,
  onStatusChange,
}) {

  const [detectionStatus, setDetectionStatus] =
    useState(null);

  const [result, setResult] =
    useState(null);

  const [confidence, setConfidence] =
    useState(0.25);

  const [error, setError] =
    useState("");

  const [starting, setStarting] =
    useState(false);

  const [refreshKey, setRefreshKey] =
    useState(0);

  const status = (
    detectionStatus?.status || "idle"
  );
useEffect(() => {

  onStatusChange?.(status);

}, [
  status,
  onStatusChange,
]);
  const isProcessing = (
    ACTIVE_STATUSES.includes(status)
  );

  const canStart = (
    sceneStatus === "completed"
    && detectionStatus !== null
    && !isProcessing
    && status !== "completed"
    && !starting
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

        const data = await getObjectDetectionStatus(
          videoId,
          controller.signal
        );

        if (!active) {
          return;
        }

        setDetectionStatus(data);

        setError("");

        if (data.status === "completed") {

          const detectionResult =
            await getObjectDetectionResult(
              videoId,
              controller.signal
            );

          if (active) {

            setResult(
              detectionResult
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
    sceneStatus,
    refreshKey,
  ]);

  const handleStartDetection = async () => {

    if (!canStart) {
      return;
    }

    setStarting(true);

    setError("");

    setResult(null);

    try {

      const data = await startObjectDetection(
        videoId,
        confidence
      );

      setDetectionStatus(data);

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

  const progress = Math.max(
    0,
    Math.min(
      100,
      detectionStatus?.progress || 0
    )
  );

  return (

    <section
      className="
        mt-6
        rounded-2xl
        border border-white/10
        bg-[#13131c]
        p-5
        sm:p-6
      "
    >

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="text-xl font-semibold text-white">
            Object & Character Detection
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            YOLO11 and ByteTrack
          </p>

        </div>

        <span
          className={`
            rounded-full
            border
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

      {!detectionStatus && !error && (

        <p className="mt-4 text-sm text-slate-400">
          Loading detection status...
        </p>

      )}

      {sceneStatus !== "completed" &&
        status === "idle" && (

          <div
            className="
              mt-4 rounded-xl
              border border-amber-500/20
              bg-amber-500/10
              p-4 text-sm text-amber-300
            "
          >
            Complete Stage 6 scene detection first.
          </div>

        )}

      {status !== "completed" && (

        <div className="mt-5">

          <label
            htmlFor={`confidence-${videoId}`}
            className="text-sm text-slate-300"
          >
            Detection confidence
          </label>

          <select
            id={`confidence-${videoId}`}
            value={confidence}
            disabled={isProcessing || starting}
            onChange={(event) =>
              setConfidence(
                Number(event.target.value)
              )
            }
            className="
              mt-2 w-full
              rounded-xl
              border border-white/10
              bg-[#1d1d29]
              p-3 text-white
              disabled:opacity-50
            "
          >

            <option value={0.15}>
              15% — More detections
            </option>

            <option value={0.25}>
              25% — Recommended
            </option>

            <option value={0.40}>
              40% — Higher confidence
            </option>

            <option value={0.60}>
              60% — Strict detection
            </option>

          </select>

          <button
            type="button"
            disabled={!canStart}
            onClick={handleStartDetection}
            className="
              mt-4 w-full
              rounded-xl
              bg-violet-600
              py-3
              font-semibold
              text-white
              transition-colors
              hover:bg-violet-500
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
          >

            {starting

              ? "Starting..."

              : isProcessing

              ? "Processing video..."

              : status === "failed"

              ? "Retry Object Detection"

              : "Start Object Detection"

            }

          </button>

        </div>

      )}

      {status !== "idle" && (

        <div className="mt-5">

          <div className="mb-2 flex justify-between gap-3 text-sm">

            <span className="text-slate-300">
              {detectionStatus?.message
                || "Processing"}
            </span>

            <span className="text-violet-300">
              {progress}%
            </span>

          </div>

          <div
            role="progressbar"
            aria-label="Object detection progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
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
        || detectionStatus?.error_message) && (

        <div
          className="
            mt-4 rounded-xl
            border border-red-500/20
            bg-red-500/10
            p-4 text-sm text-red-300
          "
        >

          {error
            || detectionStatus.error_message}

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

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

            {[
              {
                label: "Scenes analyzed",
                value: result.summary.scene_count,
              },

              {
                label: "Frames analyzed",
                value: result.summary.analyzed_frames,
              },

              {
                label: "Character tracks",
                value: result.summary.total_character_tracks,
              },

              {
                label: "Object categories",
                value: result.summary.unique_object_labels.length,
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

          <p className="text-xs text-slate-400">
            Character track counts do not represent
            unique people across different scenes.
          </p>

          {result.summary.unique_object_labels.length > 0 && (

            <div>

              <h3 className="mb-3 font-medium text-white">
                All detected object categories
              </h3>

              <div className="flex flex-wrap gap-2">

                {result.summary.unique_object_labels.map(
                  (label) => (

                    <span
                      key={label}
                      className="
                        rounded-full
                        border border-violet-500/20
                        bg-violet-500/10
                        px-3 py-1
                        text-sm capitalize
                        text-violet-300
                      "
                    >
                      {label}
                    </span>

                  )
                )}

              </div>

            </div>

          )}

          <h3 className="text-lg font-semibold text-white">
            Scene-wise detections
          </h3>

          {result.items.map(
            (scene) => (

              <SceneObservation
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