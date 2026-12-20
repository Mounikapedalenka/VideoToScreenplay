import {
  useEffect,
  useState,
} from "react";

import {
  startAudioProcessing,
  getAudioProcessingStatus,
  getAudioProcessingResult,
} from "../services/audioProcessingService";

const ACTIVE_STATUSES = [
  "pending",
  "running",
];

const LANGUAGES = [
  { value: "auto", label: "Auto detect" },
  { value: "en", label: "English" },
  { value: "te", label: "Telugu" },
  { value: "hi", label: "Hindi" },
  { value: "kn", label: "Kannada" },
  { value: "ta", label: "Tamil" },
  { value: "ml", label: "Malayalam" },
  { value: "mr", label: "Marathi" },
  { value: "bn", label: "Bengali" },
  { value: "gu", label: "Gujarati" },
  { value: "ur", label: "Urdu" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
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

const getLanguageName = (code) => {

  if (!code) {
    return "Unavailable";
  }

  return (
    LANGUAGES.find(
      (language) => language.value === code
    )?.label
    || code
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
    || "Audio processing request failed."
  );
};

function TranscriptCard({
  segment,
  sceneNumbers,
  onSeek,
}) {

  return (

    <article
      className="
        rounded-2xl
        border border-white/10
        bg-[#191922]
        p-4 sm:p-5
      "
    >

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <p className="font-medium text-white">
            Unknown speaker
          </p>

          <p className="mt-1 text-xs text-slate-500">
            {segment.segment_id}
          </p>

        </div>

        <button
          type="button"
          onClick={() =>
            onSeek?.(segment.start_time)
          }
          className="
            rounded-lg
            bg-violet-500/10
            px-3 py-2
            text-xs text-violet-300
            hover:bg-violet-500/20
          "
        >

          {formatTime(segment.start_time)}

          {" — "}

          {formatTime(segment.end_time)}

        </button>

      </div>

      <p className="mt-4 whitespace-pre-wrap break-words text-base leading-7 text-slate-200">

        {segment.text}

      </p>

      <div className="mt-4 flex flex-wrap gap-2">

        {sceneNumbers.map(
          (sceneNumber) => (

            <span
              key={sceneNumber}
              className="
                rounded-full
                bg-violet-500/10
                px-3 py-1
                text-xs text-violet-300
              "
            >

              Scene {sceneNumber}

            </span>

          )
        )}

        <span
          className="
            rounded-full
            bg-amber-500/10
            px-3 py-1
            text-xs text-amber-300
          "
        >
          Review required
        </span>

      </div>

      {segment.words.length > 0 && (

        <details
          className="
            mt-4 rounded-xl
            border border-white/10
            bg-white/5 p-4
          "
        >

          <summary className="cursor-pointer text-sm text-slate-300">
            Word timestamps ({segment.words.length})
          </summary>

          <div className="mt-3 flex flex-wrap gap-2">

            {segment.words.map(
              (word, index) => (

                <button
                  key={`${word.start_time}-${index}`}
                  type="button"
                  title={
                    `${formatTime(word.start_time)} – `
                    + formatTime(word.end_time)
                  }
                  onClick={() =>
                    onSeek?.(word.start_time)
                  }
                  className="
                    rounded-md
                    border border-white/10
                    bg-[#242430]
                    px-3 py-2
                    text-sm text-white
                    hover:border-violet-500/40
                  "
                >

                  {word.text}

                </button>

              )
            )}

          </div>

        </details>

      )}

      {segment.warnings?.length > 0 && (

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

          {segment.warnings.map(
            (warning) => (

              <li key={warning}>
                {warning}
              </li>

            )
          )}

        </ul>

      )}

    </article>

  );
}

function SceneDialogueCard({
  scene,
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

      <div className="flex flex-wrap items-center justify-between gap-2">

        <h4 className="font-medium text-white">

          Scene {scene.scene_number}

        </h4>

        <button
          type="button"
          onClick={() =>
            onSeek?.(scene.start_time)
          }
          className="text-xs text-violet-300 hover:underline"
        >

          {formatTime(scene.start_time)}

          {" — "}

          {formatTime(scene.end_time)}

        </button>

      </div>

      {scene.segment_refs.length === 0 ? (

        <p className="mt-3 text-sm text-slate-400">
          No transcript segments linked.
        </p>

      ) : (

        <div className="mt-3 space-y-2">

          {scene.segment_refs.map(
            (reference) => (

              <button
                key={reference.segment_id}
                type="button"
                onClick={() =>
                  onSeek?.(
                    reference.overlap_start
                  )
                }
                className="
                  flex w-full
                  flex-wrap items-center
                  justify-between gap-2
                  rounded-lg
                  bg-[#242430]
                  p-3
                  text-left
                  hover:bg-violet-500/10
                "
              >

                <span className="text-sm text-white">

                  {reference.segment_id}

                </span>

                <span className="text-xs text-slate-400">

                  {formatTime(
                    reference.overlap_start
                  )}

                  {" — "}

                  {formatTime(
                    reference.overlap_end
                  )}

                </span>

              </button>

            )
          )}

        </div>

      )}

    </div>

  );
}

export default function AudioProcessingPanel({
  videoId,
  sceneStatus,
  onSeek,
  onStatusChange,
}) {

  const [processingStatus, setProcessingStatus] =
    useState(null);

  const [result, setResult] =
    useState(null);

  const [language, setLanguage] =
    useState("auto");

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
    sceneStatus === "completed"
    && processingStatus !== null
    && !starting
    && !isProcessing
    && status !== "completed"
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
          await getAudioProcessingStatus(
            videoId,
            controller.signal
          );

        if (!active) {
          return;
        }

        setProcessingStatus(data);

        setError("");

        if (data.status === "completed") {

          const transcript =
            await getAudioProcessingResult(
              videoId,
              controller.signal
            );

          if (active) {

            setResult(transcript);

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

  const handleStart = async () => {

    if (!canStart) {
      return;
    }

    setStarting(true);

    setError("");

    setResult(null);

    try {

      const data =
        await startAudioProcessing(
          videoId,
          language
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

  const segmentScenes = new Map();

  for (const scene of result?.items || []) {

    for (const reference of scene.segment_refs) {

      const current = (
        segmentScenes.get(
          reference.segment_id
        ) || []
      );

      current.push(
        scene.scene_number
      );

      segmentScenes.set(
        reference.segment_id,
        current
      );

    }

  }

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
            Audio & Dialogue Extraction
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            FFmpeg and OpenAI Whisper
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
          Loading audio processing status...
        </p>

      )}

      {sceneStatus !== "completed"
        && status === "idle" && (

          <div
            className="
              mt-4 rounded-xl
              border border-amber-500/20
              bg-amber-500/10
              p-4
              text-sm text-amber-300
            "
          >

            Complete Stage 6 scene detection
            before extracting dialogue.

          </div>

        )}

      {status !== "completed" && (

        <div className="mt-5">

          <label
            htmlFor={`audio-language-${videoId}`}
            className="text-sm text-slate-300"
          >

            Audio language

          </label>

          <select
            id={`audio-language-${videoId}`}
            value={language}
            disabled={starting || isProcessing}
            onChange={(event) =>
              setLanguage(event.target.value)
            }
            className="
              mt-2 w-full
              rounded-xl
              border border-white/10
              bg-[#1d1d29]
              p-3 text-white
            "
          >

            {LANGUAGES.map(
              (option) => (

                <option
                  key={option.value}
                  value={option.value}
                >

                  {option.label}

                </option>

              )
            )}

          </select>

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

              ? "Processing audio..."

              : status === "failed"

              ? "Retry Audio Processing"

              : "Start Audio Processing"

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
            aria-label="Audio processing progress"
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
        className="mt-4 text-sm text-violet-300 hover:underline"
      >

        Refresh status

      </button>

      {result && (

        <div className="mt-6 space-y-5">

          <div className="flex flex-wrap gap-2">

            <span
              className="
                rounded-full
                bg-violet-500/10
                px-3 py-1
                text-xs text-violet-300
              "
            >

              Whisper {result.model_name}

            </span>

            <span
              className="
                rounded-full
                bg-emerald-500/10
                px-3 py-1
                text-xs text-emerald-300
              "
            >

              {result.language_source === "requested"
                ? "Selected language: "
                : "Language: "}

              {getLanguageName(
                result.language
              )}

            </span>

          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

            {[
              {
                label: "Audio duration",
                value: formatTime(
                  result.audio_duration_seconds
                ),
              },

              {
                label: "Transcript segments",
                value: result.summary.segment_count,
              },

              {
                label: "Timestamped words",
                value: result.summary.word_count,
              },

              {
                label: "Scenes with dialogue",
                value: result.summary.scenes_with_dialogue,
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

                  <p className="mt-2 text-xl font-semibold text-white">

                    {item.value}

                  </p>

                </div>

              )
            )}

          </div>

          {result.audio_status === "no_audio" && (

            <div
              className="
                rounded-xl
                border border-white/10
                bg-white/5
                p-4
                text-sm text-slate-300
              "
            >

              This video does not contain an audio track.

            </div>

          )}

          {result.audio_status === "no_speech_detected" && (

            <div
              className="
                rounded-xl
                border border-amber-500/20
                bg-amber-500/10
                p-4
                text-sm text-amber-300
              "
            >

              No speech segments were retained.
              Speech may be absent, too quiet, or
              difficult to recognize.

            </div>

          )}

          {result.segments.length > 0 && (

            <>

              <h3 className="text-lg font-semibold text-white">

                Transcript

              </h3>

              {result.segments.map(
                (segment) => (

                  <TranscriptCard
                    key={segment.segment_id}
                    segment={segment}
                    sceneNumbers={
                      segmentScenes.get(
                        segment.segment_id
                      ) || []
                    }
                    onSeek={onSeek}
                  />

                )
              )}

            </>

          )}

          <h3 className="text-lg font-semibold text-white">

            Scene-wise dialogue references

          </h3>

          <p className="text-xs text-slate-400">

            A transcript segment can overlap multiple
            scenes. Its original text is stored once.

          </p>

          {result.items.map(
            (scene) => (

              <SceneDialogueCard
                key={scene.scene_number}
                scene={scene}
                onSeek={onSeek}
              />

            )
          )}

          {result.warnings?.length > 0 && (

            <ul
              className="
                list-disc space-y-1
                rounded-xl
                border border-amber-500/20
                bg-amber-500/10
                p-4 pl-8
                text-xs text-amber-300
              "
            >

              {result.warnings.map(
                (warning) => (

                  <li key={warning}>

                    {warning}

                  </li>

                )
              )}

            </ul>

          )}

        </div>

      )}

    </section>

  );
}