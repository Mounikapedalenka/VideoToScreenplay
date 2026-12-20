import {
  useEffect,
  useState,
} from "react";

import {
  startScreenplayGeneration,
  getScreenplayGenerationStatus,
  getGeneratedScreenplay,
} from "../services/screenplayGenerationService";

const ACTIVE_STATUSES = [
  "pending",
  "running",
];

const formatTime = (seconds = 0) => {

  const total = Math.max(
    0,
    Math.round(
      (Number(seconds) || 0) * 100
    )
  );

  const minutes = Math.floor(
    total / 6000
  );

  const secs = Math.floor(
    (total % 6000) / 100
  );

  const hundredths = total % 100;

  return (
    String(minutes).padStart(2, "0")
    + ":"
    + String(secs).padStart(2, "0")
    + "."
    + String(hundredths).padStart(2, "0")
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
    || "Screenplay generation failed."
  );
};

function ScreenplayAction({
  block,
  onSeek,
}) {

  return (

    <div className="mb-5">

      <p className="whitespace-pre-wrap break-words leading-7">

        {block.text}

      </p>

      <details
        className="
          mt-2
          text-xs
          text-slate-500
        "
      >

        <summary className="cursor-pointer">

          Source evidence

        </summary>

        <div className="mt-2 space-y-2">

          <button
            type="button"
            onClick={() =>
              onSeek?.(
                block.anchor_time
              )
            }
            className="text-violet-700 hover:underline"
          >

            Evidence anchor:

            {" "}

            {formatTime(
              block.anchor_time
            )}

          </button>

          <p>

            Source IDs:

            {" "}

            {block.source_ids.join(", ")}

          </p>

          <p>

            Frame references:

            {" "}

            {block.evidence_frame_ids.join(", ")}

          </p>

        </div>

      </details>

    </div>

  );
}

function ScreenplayDialogue({
  block,
  onSeek,
}) {

  return (

    <div className="mb-6">

      <div className="mx-auto max-w-sm">

        <p className="text-center font-semibold uppercase">

          {block.speaker}

        </p>

        <p className="mt-2 whitespace-pre-wrap break-words leading-7">

          {block.text}

        </p>

        <button
          type="button"
          onClick={() =>
            onSeek?.(
              block.start_time
            )
          }
          className="mt-2 text-xs text-slate-500 hover:text-violet-700"
        >

          {formatTime(
            block.start_time
          )}

          {" — "}

          {formatTime(
            block.end_time
          )}

        </button>

        {block.crosses_scene_boundary && (

          <p className="mt-1 text-xs text-slate-500">

            Dialogue continues across a scene transition.

          </p>

        )}

      </div>

    </div>

  );
}

function ScreenplayScene({
  scene,
  onSeek,
}) {

  return (

    <article
      className="
        border-b
        border-slate-200
        py-7
        last:border-b-0
      "
    >

      <div className="mb-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">

        <span>

          SCENE {scene.scene_number}

        </span>

        <button
          type="button"
          onClick={() =>
            onSeek?.(
              scene.start_time
            )
          }
          className="hover:text-violet-700 hover:underline"
        >

          {formatTime(
            scene.start_time
          )}

          {" — "}

          {formatTime(
            scene.end_time
          )}

        </button>

      </div>

      <h3
        className="
          mb-5
          break-words
          font-bold
          uppercase
          text-black
        "
      >

        {scene.heading}

      </h3>

      {scene.missing_visual && (

        <p className="mb-5 text-sm italic text-slate-500">

          [Visual description unavailable;
          review the original video.]

        </p>

      )}

      {scene.blocks.map(
        (block) => (

          block.type === "action"

            ? (

              <ScreenplayAction
                key={block.block_id}
                block={block}
                onSeek={onSeek}
              />

            )

            : (

              <ScreenplayDialogue
                key={block.block_id}
                block={block}
                onSeek={onSeek}
              />

            )

        )
      )}

      {scene.continued_dialogue_ids.length > 0 && (

        <p className="mb-4 text-xs italic text-slate-500">

          [Dialogue continues from an earlier scene:

          {" "}

          {scene.continued_dialogue_ids.join(", ")}

          ]

        </p>

      )}

    </article>

  );
}

function ScreenplayPreview({
  result,
  onSeek,
}) {

  return (

    <div
      className="
        mx-auto
        max-w-4xl
        rounded-sm
        bg-[#fdfcf8]
        p-5
        text-[#171717]
        shadow-xl
        sm:p-12
      "
      style={{
        fontFamily:
          '"Courier New", Courier, monospace',
      }}
    >

      <header className="border-b border-slate-300 pb-8 text-center">

        <h2 className="break-words text-2xl font-bold uppercase sm:text-3xl">

          {result.title}

        </h2>

        <p className="mt-3 text-xs uppercase tracking-wider text-slate-500">

          Screenplay Draft — Review Required

        </p>

      </header>

      {result.scenes.map(
        (scene) => (

          <ScreenplayScene
            key={scene.scene_number}
            scene={scene}
            onSeek={onSeek}
          />

        )
      )}

    </div>

  );
}

export default function ScreenplayGenerationPanel({
  videoId,
  onSeek,
  onStatusChange,
}) {

  const [processingStatus, setProcessingStatus] =
    useState(null);

  const [result, setResult] =
    useState(null);

  const [titleOverride, setTitleOverride] =
    useState("");

  const [starting, setStarting] =
    useState(false);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  const status = (
    processingStatus?.status || "loading"
  );

  const isProcessing = (
    ACTIVE_STATUSES.includes(status)
  );

  const canStart = (
    processingStatus?.can_start
    && !starting
    && !isProcessing
  );

  useEffect(() => {

    onStatusChange?.(status);

  }, [
    status,
    onStatusChange,
  ]);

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
          await getScreenplayGenerationStatus(
            videoId,

            controller.signal
          );

        if (!active) {
          return;
        }

        setProcessingStatus(
          data
        );

        setError("");

        if (data.status === "completed") {

          const screenplay =
            await getGeneratedScreenplay(
              videoId,

              controller.signal
            );

          if (active) {

            setResult(
              screenplay
            );

          }

          return;
        }

        setResult(null);

        if (
          ACTIVE_STATUSES.includes(
            data.status
          )
        ) {

          timer = setTimeout(
            loadStatus,

            2000
          );

        } else if (
          data.status === "blocked"
          || data.status === "ready"
        ) {

          timer = setTimeout(
            loadStatus,

            5000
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
        await startScreenplayGeneration(
          videoId,

          titleOverride.trim() || null
        );

      setProcessingStatus(
        data
      );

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

  const handleDownload = (format) => {

    if (!result) {
      return;
    }

    const isJson = (
      format === "json"
    );

    const content = (

      isJson

        ? JSON.stringify(
          result,
          null,
          2
        )

        : result.screenplay_text

    );

    const blob = new Blob(
      [content],

      {
        type: isJson
          ? "application/json"
          : "text/plain;charset=utf-8",
      }
    );

    const url = URL.createObjectURL(
      blob
    );

    const link = document.createElement(
      "a"
    );

    link.href = url;

    link.download = (
      `scriptvision-${videoId}`
      + `-screenplay-draft.${format}`
    );

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),

      1000
    );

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

            AI Screenplay Generation

          </h2>

          <p className="mt-1 text-sm text-slate-400">

            Generate a screenplay from integrated scene data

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
                : status === "blocked"
                ? "border-amber-500/30 text-amber-300"
                : "border-violet-500/30 text-violet-300"
            }
          `}
        >

          {status}

        </span>

      </div>

      {status === "loading" && !error && (

        <p className="mt-4 text-sm text-slate-400">

          Loading screenplay generation status...

        </p>

      )}

      {status === "blocked" && (

        <div
          className="
            mt-4 rounded-xl
            border border-amber-500/20
            bg-amber-500/10
            p-4
            text-sm text-amber-300
          "
        >

          Complete Stage 10 scene integration
          before generating the screenplay.

        </div>

      )}

      {status !== "completed" && (

        <div className="mt-5">

          <label
            htmlFor={`screenplay-title-${videoId}`}
            className="text-sm text-slate-300"
          >

            Screenplay title (optional)

          </label>

          <input
            id={`screenplay-title-${videoId}`}
            type="text"
            maxLength={80}
            value={titleOverride}
            disabled={isProcessing || starting}
            onChange={(event) =>
              setTitleOverride(
                event.target.value
              )
            }
            placeholder="Leave empty for an AI-generated title"
            className="
              mt-2 w-full
              rounded-xl
              border border-white/10
              bg-[#1d1d29]
              p-3
              text-white
              placeholder:text-slate-500
            "
          />

          <button
            type="button"
            disabled={!canStart}
            onClick={handleStart}
            className="
              mt-4 w-full
              rounded-xl
              bg-violet-600
              py-3
              font-semibold text-white
              hover:bg-violet-500
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
          >

            {starting

              ? "Starting..."

              : isProcessing

              ? "Generating screenplay..."

              : status === "failed"

              ? "Retry Screenplay Generation"

              : status === "outdated"

              ? "Generate New Screenplay"

              : "Generate Screenplay"

            }

          </button>

        </div>

      )}

      {(isProcessing
        || status === "completed"
        || status === "failed") && (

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
              aria-label="Screenplay generation progress"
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
            p-4
            text-sm text-red-300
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
        className="
          mt-4
          text-sm text-violet-300
          hover:underline
        "
      >

        Refresh screenplay status

      </button>

      {result && (

        <div className="mt-6 space-y-5">

          <p className="break-all text-xs text-slate-400">

            Model: {result.model_name}

          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

            {[
              {
                label: "Scenes",
                value: result.summary.scene_count,
              },

              {
                label: "Action paragraphs",
                value: result.summary.action_block_count,
              },

              {
                label: "Dialogue blocks",
                value: result.summary.dialogue_block_count,
              },

              {
                label: "Missing visual descriptions",
                value: result.summary.scenes_missing_visual,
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
              p-4
              text-sm text-amber-300
            "
          >

            Screenplay draft generated.
            Actions, scene headings and dialogue
            still require Stage 12 validation.

          </div>

          <div className="grid gap-3 sm:grid-cols-2">

            <button
              type="button"
              onClick={() =>
                handleDownload("txt")
              }
              className="
                rounded-xl
                bg-violet-600
                px-4 py-3
                font-semibold text-white
                hover:bg-violet-500
              "
            >

              Download Screenplay TXT

            </button>

            <button
              type="button"
              onClick={() =>
                handleDownload("json")
              }
              className="
                rounded-xl
                border border-violet-500/30
                bg-violet-500/10
                px-4 py-3
                font-semibold text-violet-300
                hover:bg-violet-500/20
              "
            >

              Download Screenplay JSON

            </button>

          </div>

          <h3 className="text-lg font-semibold text-white">

            Screenplay preview

          </h3>

          <ScreenplayPreview
            result={result}
            onSeek={onSeek}
          />

          {result.warnings.length > 0 && (

            <details
              className="
                rounded-xl
                border border-amber-500/20
                bg-amber-500/10
                p-4
              "
            >

              <summary className="cursor-pointer text-sm text-amber-300">

                Generation warnings and limitations

              </summary>

              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-300">

                {result.warnings.map(
                  (warning) => (

                    <li key={warning}>

                      {warning}

                    </li>

                  )
                )}

              </ul>

            </details>

          )}

        </div>

      )}

    </section>

  );
}