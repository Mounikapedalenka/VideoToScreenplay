import {
  useEffect,
  useState,
} from "react";

import {
  getSceneStatus,
  getSceneTimeline,
  startSceneDetection,
} from "../services/sceneDetectionService";


const ACTIVE = new Set([
  "pending",
  "running",
]);


const READY = new Set([
  "uploaded",
  "preprocessed",
  "processed",
  "completed",
  "frames_extracted",
]);


const COLORS = [
  "bg-violet-500",
  "bg-indigo-500",
  "bg-sky-500",
  "bg-teal-500",
  "bg-amber-500",
];


export default function SceneDetectionPanel({
  video,
  onSeek,
  onStatusChange,
}) {
  return (
    <DetectionPanel
      key={video.id}
      video={video}
      onSeek={onSeek}
      onStatusChange={onStatusChange}
    />
  );
}


function DetectionPanel({
  video,
  onSeek,
  onStatusChange,
}) {
  const [state, setState] = useState(null);

  const [threshold, setThreshold] =
    useState("27");

  const [minimum, setMinimum] =
    useState("0.5");

  const [refresh, setRefresh] =
    useState(0);

  const [starting, setStarting] =
    useState(false);

  const [error, setError] =
    useState("");

  const [startError, setStartError] =
    useState("");


  // Poll backend processing status.

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    let timer;

    async function poll() {
      let delay = 0;

      try {
        const data = await getSceneStatus(
          video.id,
          controller.signal
        );

        if (!active) return;

        setState(data);

        onStatusChange?.(data.status);

        setError("");

        if (ACTIVE.has(data.status)) {
          delay = 1500;
        }

      } catch (err) {
        if (!active) return;

        setError(
          err.message ||
          "Could not retrieve scene status"
        );

        delay = 4000;

      } finally {
        if (active && delay) {
          timer = setTimeout(
            poll,
            delay
          );
        }
      }
    }

    poll();

    return () => {
      active = false;

      clearTimeout(timer);

      controller.abort();
    };

  }, [
    video.id,
    refresh,
    onStatusChange,
  ]);


  const busy =

    starting ||

    ACTIVE.has(state?.status);


  const completed =
    state?.status === "completed";


  const canStart =

    video.metadata_verified &&

    READY.has(video.status) &&

    [
      "idle",
      "failed",
    ].includes(state?.status);


  const progress = Math.min(
    100,
    Math.max(
      0,
      state?.progress ?? 0
    )
  );


  // Start scene detection.

  async function handleStart() {
    if (!canStart || busy) {
      return;
    }

    setStarting(true);

    setStartError("");

    try {
      const next =
        await startSceneDetection(
          video.id,
          threshold,
          minimum
        );

      setState(next);

      onStatusChange?.(next.status);

    } catch (err) {
      setStartError(
        err.message ||
        "Could not start scene detection"
      );

    } finally {
      setStarting(false);

      setRefresh(
        (previous) => previous + 1
      );
    }
  }


  return (
    <section className="space-y-6 rounded-2xl
                        border border-white/10
                        bg-[#12121b] p-5 md:p-6">

      {/* Header */}

      <div className="flex flex-wrap
                      items-start
                      justify-between gap-3">

        <div>

          <h2 className="text-xl font-semibold">
            Scene Detection
          </h2>

          <p className="mt-2 text-sm
                        leading-relaxed
                        text-zinc-400">
            Detect visual shot changes
            and generate a timestamped
            timeline from the original video.
          </p>

        </div>

        {state && (
          <span
            className={`rounded-full border
                        px-3 py-1 text-xs
                        capitalize
                        ${
                          completed

                            ? "border-emerald-500/30 text-emerald-400"

                            : state.status === "failed"

                            ? "border-red-500/30 text-red-400"

                            : "border-violet-500/30 text-violet-300"
                        }`}
          >
            {state.status}
          </span>
        )}

      </div>


      {/* Video validation */}

      {!video.metadata_verified && (

        <p className="rounded-xl
                      bg-amber-500/10 p-4
                      text-sm text-amber-300">

          Upload an actual MP4 video first.

        </p>
      )}

      {video.metadata_verified &&

        !READY.has(video.status) &&

        !completed && (

          <p className="text-sm
                        text-amber-300">

            Finish video preprocessing
            and refresh the project before
            detecting scenes.

          </p>
      )}


      {/* Error messages */}

      {(error || startError) && (

        <div
          role="alert"

          className="rounded-xl
                     border border-red-500/20
                     bg-red-500/10 p-4
                     text-sm text-red-300"
        >

          {startError || error}

          <button

            type="button"

            className="ml-3 underline"

            onClick={() => {
              setStartError("");

              setRefresh(
                (previous) => previous + 1
              );
            }}
          >

            Refresh

          </button>

        </div>
      )}


      {/* Initial loading */}

      {!state && !error && (

        <p className="text-sm
                      text-zinc-400">

          Checking scene detection status...

        </p>
      )}


      {/* Scene detection configuration */}

      {!completed &&

        video.metadata_verified && (

          <>

            <div className="grid gap-4
                            sm:grid-cols-2">

              <label className="block text-sm">

                <span className="mb-2 block
                                 font-medium">

                  Detection Threshold

                </span>

                <select

                  value={threshold}

                  onChange={(event) =>
                    setThreshold(
                      event.target.value
                    )
                  }

                  disabled={
                    busy || !canStart
                  }

                  className="w-full rounded-xl
                             border border-white/10
                             bg-[#191925] p-3
                             text-sm
                             disabled:opacity-50"
                >

                  <option value="18">
                    18 — More sensitive
                  </option>

                  <option value="27">
                    27 — Balanced
                  </option>

                  <option value="40">
                    40 — Less sensitive
                  </option>

                </select>

              </label>


              <label className="block text-sm">

                <span className="mb-2 block
                                 font-medium">

                  Minimum Cut Spacing

                </span>

                <select

                  value={minimum}

                  onChange={(event) =>
                    setMinimum(
                      event.target.value
                    )
                  }

                  disabled={
                    busy || !canStart
                  }

                  className="w-full rounded-xl
                             border border-white/10
                             bg-[#191925] p-3
                             text-sm
                             disabled:opacity-50"
                >

                  <option value="0.25">
                    0.25 seconds
                  </option>

                  <option value="0.5">
                    0.5 seconds
                  </option>

                  <option value="1">
                    1 second
                  </option>

                  <option value="2">
                    2 seconds
                  </option>

                </select>

              </label>

            </div>


            <button

              type="button"

              disabled={

                busy ||

                !canStart ||

                Boolean(error)
              }

              onClick={handleStart}

              className="w-full rounded-xl
                         bg-violet-600 px-4 py-3
                         font-semibold
                         hover:bg-violet-500
                         disabled:cursor-not-allowed
                         disabled:opacity-40"
            >

              {starting

                ? "Starting..."

                : busy

                ? "Detecting scenes..."

                : state?.status === "failed"

                ? "Retry Scene Detection"

                : "Detect Scenes"
              }

            </button>

          </>
      )}


      {/* Processing progress */}

      {state && state.status !== "idle" && (

        <div className="space-y-3">

          <div className="flex items-center
                          justify-between gap-3">

            <p
              role="status"
              className="text-sm font-medium"
            >

              {state.message}

            </p>

            <span className="text-sm
                             text-violet-400">

              {progress}%

            </span>

          </div>

          <progress

            value={progress}

            max={100}

            aria-label="Scene detection progress"

            className="h-2 w-full
                       overflow-hidden rounded-full
                       accent-violet-500"
          />

          {busy && (

            <p className="text-xs
                          text-zinc-400">

              Video analysis is running in the
              background. Progress represents
              processing phases.

            </p>
          )}

          {state.threshold != null && (

            <p className="text-xs
                          text-zinc-500">

              Threshold: {state.threshold}

              {" · "}

              Minimum spacing:
              {" "}
              {state.min_scene_seconds}s

            </p>
          )}

        </div>
      )}


      {/* Completed scene timeline */}

      {completed && (

        <SceneTimeline

          key={state.run_id}

          videoId={video.id}

          onSeek={onSeek}
        />
      )}

    </section>
  );
}


// Format seconds into MM:SS.mmm.

function timecode(seconds) {
  const milliseconds = Math.max(
    0,
    Math.round(seconds * 1000)
  );

  const minutes = Math.floor(
    milliseconds / 60000
  );

  const remainingSeconds =

    Math.floor(
      milliseconds / 1000
    ) % 60;

  const remainingMilliseconds =

    milliseconds % 1000;

  return (

    `${String(minutes).padStart(2, "0")}:` +

    `${String(remainingSeconds).padStart(2, "0")}.` +

    `${String(remainingMilliseconds).padStart(3, "0")}`
  );
}


// Interactive scene timeline component.

function SceneTimeline({
  videoId,
  onSeek,
}) {
  const [timeline, setTimeline] =
    useState(null);

  const [error, setError] =
    useState("");

  const [retry, setRetry] =
    useState(0);

  const [selected, setSelected] =
    useState(null);


  useEffect(() => {

    const controller =
      new AbortController();

    let active = true;

    getSceneTimeline(
      videoId,
      controller.signal
    )

      .then((data) => {

        if (active) {

          setTimeline(data);

          setError("");
        }
      })

      .catch((err) => {

        if (active) {

          setError(

            err.message ||

            "Could not load scenes"
          );
        }
      });

    return () => {

      active = false;

      controller.abort();
    };

  }, [
    videoId,
    retry,
  ]);


  if (error) {

    return (

      <div
        role="alert"
        className="rounded-lg
                   bg-red-500/10 p-4
                   text-sm text-red-300"
      >

        {error}

        <button
          type="button"

          className="ml-3 underline"

          onClick={() => {

            setError("");

            setRetry(
              (previous) => previous + 1
            );
          }}
        >

          Retry

        </button>

      </div>
    );
  }


  if (!timeline) {

    return (

      <p className="text-sm
                    text-zinc-400">

        Loading detected scenes...

      </p>
    );
  }


  const result = timeline.result;

  const total =
    result.analyzed_duration_seconds;


  function seek(scene) {

    setSelected(
      scene.scene_number
    );

    onSeek?.(
      scene.start_time
    );
  }


  const statistics = [

    {
      label: "Detected Scenes",

      value: result.scene_count,
    },

    {
      label: "Transitions",

      value: result.cut_count,
    },

    {
      label: "Analyzed Duration",

      value: timecode(total),
    },
  ];


  return (

    <div className="space-y-5">

      {/* Summary cards */}

      <div className="grid grid-cols-2
                      gap-3 sm:grid-cols-3">

        {statistics.map((item) => (

          <div

            key={item.label}

            className="rounded-xl border
                       border-white/10
                       bg-white/5 p-3"
          >

            <p className="text-xs
                          text-zinc-400">

              {item.label}

            </p>

            <p className="mt-2 text-base
                          font-semibold">

              {item.value}

            </p>

          </div>

        ))}

      </div>


      {/* Warnings */}

      {result.warnings.map((warning) => (

        <p

          key={warning}

          className="rounded-lg
                     bg-amber-500/10 p-3
                     text-sm text-amber-300"
        >

          {warning}

        </p>

      ))}


      {/* Visual timeline */}

      <div className="space-y-2">

        <h3 className="text-lg
                       font-semibold">

          Scene Timeline

        </h3>

        <div

          aria-label="Detected scene timeline"

          className="flex h-10
                     overflow-hidden
                     rounded-lg bg-black/40"
        >

          {timeline.items.map(
            (scene, index) => (

              <button

                key={scene.scene_number}

                type="button"

                onClick={() =>
                  seek(scene)
                }

                aria-label={
                  `Scene ${scene.scene_number}`
                  + `, ${timecode(scene.start_time)}`
                  + ` to ${timecode(scene.end_time)}`
                }

                title={
                  `Scene ${scene.scene_number}`
                  + `: ${timecode(scene.start_time)}`
                }

                style={{
                  flex: `0 1 ${
                    (
                      scene.duration_seconds
                      / total
                    ) * 100
                  }%`,
                }}

                className={`min-w-0
                            overflow-hidden
                            border-r border-black/40
                            hover:brightness-125

                            ${
                              COLORS[
                                index % COLORS.length
                              ]
                            }

                            ${
                              selected ===
                              scene.scene_number

                                ? "ring-2 ring-inset ring-white"

                                : ""
                            }`}
              />

            )
          )}

        </div>


        <div className="flex
                        justify-between
                        text-xs tabular-nums
                        text-zinc-400">

          <span>00:00.000</span>

          <span>
            {timecode(total)}
          </span>

        </div>

      </div>


      {/* Scene list */}

      <div className="max-h-[450px]
                      space-y-3 overflow-y-auto">

        {timeline.items.map((scene) => (

          <button

            key={scene.scene_number}

            type="button"

            onClick={() =>
              seek(scene)
            }

            className={`flex w-full
                        items-center
                        justify-between gap-3
                        rounded-xl border p-4
                        text-left
                        transition-all
                        hover:border-violet-400

                        ${
                          selected ===
                          scene.scene_number

                            ? "border-violet-400 bg-violet-500/10"

                            : "border-white/10 bg-white/5"
                        }`}
          >

            <div className="flex
                            items-center gap-4">

              <div className="flex h-10 w-10
                              shrink-0 items-center
                              justify-center
                              rounded-xl
                              bg-violet-500/15
                              font-semibold
                              text-violet-300">

                {scene.scene_number}

              </div>


              <div>

                <p className="font-semibold">

                  Scene {scene.scene_number}

                </p>

                <p className="mt-1
                              text-xs
                              tabular-nums
                              text-zinc-400">

                  {timecode(
                    scene.start_time
                  )}

                  {" — "}

                  {timecode(
                    scene.end_time
                  )}

                </p>

                <p className="mt-1
                              text-xs text-zinc-500">

                  Frames {scene.start_frame}

                  {" — "}

                  {scene.end_frame - 1}

                </p>

              </div>

            </div>


            <span className="text-sm
                             tabular-nums
                             text-violet-300">

              {scene.duration_seconds.toFixed(
                2
              )}s

            </span>

          </button>

        ))}

      </div>


      <p className="text-xs
                    leading-relaxed
                    text-zinc-500">

        {onSeek
          ? "Select a scene to seek the video. "
          : ""}

        Detected segments are visual shots,
        not semantic screenplay scenes.
        Timestamps use frame-rate-based
        timecodes.

      </p>

    </div>
  );
}