import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Play,
  Square,
} from "lucide-react";

import api from "../services/api.js";

import {
  PIPELINE_STAGES,
} from "../services/workspaceService.js";

import {
  isProcessingActive,
  startVideoProcessing,
} from "../services/processingService.js";

import {
  getErrorMessage,
} from "../utils/formatters.js";


const ACTIONS = {

  5: "start",

  6: "detect",

  7: "detect",

  8: "start",

  9: "start",

  10: "build",

  11: "start",

  12: "validate",

};


const PAYLOADS = {

  6: {},

  7: {},

  8: {},

  9: {},

  10: {},

  11: {
    title_override: null,
  },

  12: {},

};


function checkCancelled(signal) {

  if (signal.aborted) {

    throw new DOMException(
      "Processing stopped",
      "AbortError"
    );
  }
}


function wait(milliseconds, signal) {

  return new Promise(
    (resolve, reject) => {

      if (signal.aborted) {

        reject(
          new DOMException(
            "Processing stopped",
            "AbortError"
          )
        );

        return;
      }


      function handleAbort() {

        window.clearTimeout(timer);

        signal.removeEventListener(
          "abort",
          handleAbort
        );

        reject(
          new DOMException(
            "Processing stopped",
            "AbortError"
          )
        );
      }


      const timer = window.setTimeout(() => {

        signal.removeEventListener(
          "abort",
          handleAbort
        );

        resolve();

      }, milliseconds);


      signal.addEventListener(

        "abort",

        handleAbort,

        {
          once: true,
        }
      );

    }
  );
}


async function readStatus(

  stage,

  videoId,

  signal

) {

  const response = await api.get(

    `/${stage.path}/${encodeURIComponent(videoId)}/status`,

    {
      signal,
      timeout: 15000,
    }
  );

  const data =
    response.data?.data ?? null;

  return {

    data,

    status: data

      ? String(

          data.status
          ?? data.processing_status
          ?? "unknown"

        ).toLowerCase()

      : "idle",

  };
}


export default function ProjectPipelineRunner({

  videoId,

  onRunningChange,

  onStageChange,

}) {

  const controllerRef = useRef(null);

  const mountedRef = useRef(true);

  const [running, setRunning] =
    useState(false);

  const [currentStage, setCurrentStage] =
    useState(null);

  const [completed, setCompleted] =
    useState(0);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");


  useEffect(() => {

    mountedRef.current = true;

    return () => {

      mountedRef.current = false;

      controllerRef.current?.abort();

    };

  }, []);


  async function runPipeline() {

    if (controllerRef.current) {

      return;
    }

    const controller =
      new AbortController();

    controllerRef.current =
      controller;

    const signal =
      controller.signal;

    setRunning(true);

    onRunningChange?.(true);

    setCompleted(0);

    setError("");

    setMessage("Preparing processing workflow...");

    let current = null;


    try {

      for (const stage of PIPELINE_STAGES) {

        checkCancelled(signal);

        current = stage;

        setCurrentStage(stage);

        let result = await readStatus(

          stage,

          videoId,

          signal
        );

        onStageChange?.(
          stage.number,
          result.status
        );


        // Start the stage only when required.

        if (result.status !== "completed") {

          if (!isProcessingActive(result.status)) {

            if (result.status === "blocked") {

              throw new Error(

                result.data?.message

                || `${stage.title} is blocked.`
              );
            }

            if (![

              "idle",

              "ready",

              "failed",

              "outdated",

              "cancelled",

            ].includes(result.status)) {

              throw new Error(

                `Cannot start ${stage.title}: `

                + `unexpected status ${result.status}.`
              );
            }


            setMessage(

              `Starting Stage ${stage.number}: `

              + stage.title

            );

            onStageChange?.(
              stage.number,
              "pending"
            );


            try {

              if (stage.number === 5) {

                await startVideoProcessing(

                  videoId,

                  {},

                  signal
                );

              } else {

                await api.post(

                  `/${stage.path}/${encodeURIComponent(videoId)}/${ACTIONS[stage.number]}`,

                  PAYLOADS[stage.number] ?? {},

                  {
                    signal,
                    timeout: 180000,
                  }
                );

              }

            } catch (error) {

              if (error.response?.status !== 409) {

                throw error;
              }

              // Another request may have started
              // the same stage. Verify its status.

              const latest = await readStatus(

                stage,

                videoId,

                signal
              );

              if (

                !isProcessingActive(latest.status)

                && latest.status !== "completed"

              ) {

                throw error;
              }
            }
          }


          // Wait until the current stage finishes.

          const startedAt = Date.now();

          const deadline =
            startedAt + 60 * 60 * 1000;

          while (true) {

            checkCancelled(signal);

            result = await readStatus(

              stage,

              videoId,

              signal
            );

            onStageChange?.(

              stage.number,

              result.status
            );

            if (result.status === "completed") {

              break;
            }

            if ([

              "failed",

              "error",

              "cancelled",

              "blocked",

              "outdated",

            ].includes(result.status)) {

              throw new Error(

                result.data?.error_message

                || result.data?.message

                || `${stage.title} failed.`
              );
            }

            if (

              !isProcessingActive(result.status)

              && Date.now() - startedAt > 30000

            ) {

              throw new Error(

                `${stage.title} did not enter `
                + "an active processing state."
              );
            }

            if (Date.now() >= deadline) {

              throw new Error(

                `${stage.title} exceeded `
                + "the waiting limit."
              );
            }

            setMessage(

              `Stage ${stage.number}: `

              + `${stage.title} — ${result.status}`

            );

            await wait(5000, signal);
          }
        }


        // Successful execution is not the same
        // as successful screenplay validation.

        if (

          stage.number === 12

          && result.data?.outcome
            !== "passed_with_review"

        ) {

          throw new Error(

            "Screenplay validation did not pass. "

            + "Open the validation report "
            + "to review the issues."
          );
        }

        setCompleted(

          (previous) => previous + 1

        );

        setMessage(

          `Stage ${stage.number} completed.`

        );
      }


      setMessage(

        "Screenplay generated successfully. "

        + "Open the Screenplay editor "

        + "to review and download the result."
      );

    } catch (error) {

      if (mountedRef.current) {

        if (signal.aborted) {

          setMessage(

            "Automatic workflow stopped. "

            + "An active backend job may "

            + "continue processing."
          );

        } else {

          const prefix = current

            ? `Stage ${current.number}: `

            : "";

          const hint = error.response?.status === 422

            ? " Check the request fields in Swagger UI."

            : "";

          setError(

            prefix

            + getErrorMessage(error)

            + hint
          );
        }
      }

    } finally {

      controllerRef.current = null;

      if (mountedRef.current) {

        setRunning(false);

        onRunningChange?.(false);
      }
    }
  }


  const percentage = Math.round(

    completed
    / PIPELINE_STAGES.length
    * 100

  );


  return (

    <section
      className="
        space-y-4 rounded-2xl
        border border-violet-500/20
        bg-violet-500/5 p-5
      "
    >

      <h2 className="text-xl font-semibold">

        Automatic screenplay workflow

      </h2>

      <p className="text-sm text-zinc-400">

        Extract frames, detect scenes, analyze
        objects and actions, transcribe speech,
        and generate a validated screenplay.

      </p>


      <div className="flex flex-wrap gap-3">

        <button

          type="button"

          disabled={running}

          onClick={runPipeline}

          className="
            sv-button sv-button-primary
          "
        >

          <Play size={18} />

          {running

            ? "Processing video..."

            : "Process Video & Generate Screenplay"
          }

        </button>


        {running && (

          <button

            type="button"

            onClick={() =>

              controllerRef.current?.abort()
            }

            className="
              sv-button sv-button-secondary
            "
          >

            <Square size={16} />

            Stop automatic workflow

          </button>

        )}

      </div>


      {(running || completed > 0) && (

        <div>

          <div className="mb-2 flex justify-between text-sm">

            <span>

              {completed} of 8 stages completed

            </span>

            <strong>{percentage}%</strong>

          </div>

          <progress

            max={100}

            value={percentage}

            className="
              h-3 w-full
              accent-violet-600
            "

          />

          {currentStage && running && (

            <p className="mt-2 text-xs text-zinc-400">

              Current stage:{" "}

              {currentStage.title}

            </p>

          )}

        </div>

      )}


      {message && (

        <p

          role="status"

          className="
            text-sm text-violet-300
          "
        >

          {message}

        </p>

      )}


      {error && (

        <div

          role="alert"

          className="
            rounded-xl border
            border-red-500/20
            bg-red-500/10
            p-4 text-sm text-red-300
          "
        >

          {error}

        </div>

      )}

    </section>
  );
}