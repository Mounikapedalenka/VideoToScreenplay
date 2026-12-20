import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Film,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  startVideoProcessing,
  getProcessingStatus,
  getExtractedFrames,
  getFrameImageURL,
  getProcessingState,
  isProcessingActive,
} from "../services/processingService.js";

import {
  getErrorMessage,
} from "../utils/formatters.js";


const PAGE_SIZE = 24;


export default function VideoProcessingPanel({

  videoId,

  onSeek,

  onStatusChange,

  disabled = false,

}) {

  const [job, setJob] = useState(null);

  const [loading, setLoading] =
    useState(true);

  const [starting, setStarting] =
    useState(false);

  const [error, setError] =
    useState("");

  const [frameError, setFrameError] =
    useState("");

  const [revision, setRevision] =
    useState(0);

  const [pagination, setPagination] =
    useState({
      jobId: null,
      page: 0,
    });

  const [frameResult, setFrameResult] =
    useState(null);

  const startController = useRef(null);


  const status = loading

    ? "checking"

    : error && !job

      ? "unavailable"

      : getProcessingState(job);


  const active =
    isProcessingActive(status);

  const jobId =
    job?.job_id;

  const page = (
    pagination.jobId === jobId
  )
    ? pagination.page
    : 0;

  const frameKey =
    `${jobId}:${page}:${revision}`;


  // =========================================
  // Poll the processing status
  // =========================================

  useEffect(() => {

    let mounted = true;

    let busy = false;

    let controller = null;


    async function loadStatus() {

      if (busy) {

        return;
      }

      busy = true;

      controller = new AbortController();

      try {

        const result =
          await getProcessingStatus(

            videoId,

            controller.signal
          );

        if (mounted) {

          setJob(result);

          setError("");

          onStatusChange?.(
            getProcessingState(result)
          );
        }

      } catch (error) {

        if (
          mounted
          && !controller.signal.aborted
        ) {

          setError(
            getErrorMessage(error)
          );

          onStatusChange?.(
            "unavailable"
          );
        }

      } finally {

        busy = false;

        if (mounted) {

          setLoading(false);
        }
      }
    }


    loadStatus();

    const timer = window.setInterval(

      loadStatus,

      5000
    );


    return () => {

      mounted = false;

      controller?.abort();

      window.clearInterval(timer);

    };

  }, [

    videoId,

    revision,

    onStatusChange,

  ]);


  useEffect(() => {

    return () => {

      startController.current?.abort();

    };

  }, []);


  // =========================================
  // Retrieve extracted frames
  // =========================================

  useEffect(() => {

    if (
      status !== "completed"
      || !jobId
    ) {

      return;
    }

    const controller =
      new AbortController();

    let mounted = true;


    async function loadFrames() {

      try {

        const result =
          await getExtractedFrames(

            videoId,

            {
              jobId,

              skip: page * PAGE_SIZE,

              limit: PAGE_SIZE,

              signal: controller.signal,
            }
          );

        if (mounted) {

          setFrameResult({

            key: frameKey,

            ...result,

          });

          setFrameError("");
        }

      } catch (error) {

        if (
          mounted
          && !controller.signal.aborted
        ) {

          setFrameError(
            getErrorMessage(error)
          );
        }
      }
    }


    loadFrames();


    return () => {

      mounted = false;

      controller.abort();

    };

  }, [

    videoId,

    status,

    jobId,

    page,

    frameKey,

  ]);


  // =========================================
  // Start frame extraction
  // =========================================

  async function handleStart() {

    if (
      starting
      || active
      || disabled
    ) {

      return;
    }

    const controller =
      new AbortController();

    startController.current =
      controller;

    try {

      setStarting(true);

      setError("");

      setFrameError("");

      const result =
        await startVideoProcessing(

          videoId,

          {},

          controller.signal
        );

      if (controller.signal.aborted) {

        return;
      }

      setJob(result);

      onStatusChange?.(
        getProcessingState(result)
      );

      setPagination({

        jobId: result?.job_id,

        page: 0,

      });

      setRevision(
        (value) => value + 1
      );

    } catch (error) {

      if (!controller.signal.aborted) {

        setError(
          getErrorMessage(error)
        );
      }

    } finally {

      if (!controller.signal.aborted) {

        setStarting(false);
      }

      startController.current = null;
    }
  }


  const currentFrames = (

    frameResult?.key === frameKey

      ? frameResult

      : null
  );

  const progress =

    job?.progress_percent

    ?? job?.progress

    ?? null;

  const validProgress = (

    Number.isFinite(progress)

    && progress >= 0

    && progress <= 100

  );

  const metadata =
    job?.metadata ?? {};

  const canStart =

    !disabled

    && !starting

    && !active

    && [

      "idle",

      "completed",

      "failed",

      "cancelled",

    ].includes(status);


  return (

    <section
      className="
        space-y-5 rounded-2xl
        border border-white/10
        bg-[#181821] p-5
      "
    >

      <div
        className="
          flex flex-wrap items-start
          justify-between gap-3
        "
      >

        <div>

          <div className="flex items-center gap-2">

            <Film
              size={22}
              className="text-violet-400"
            />

            <h2 className="text-xl font-semibold">

              Video Processing

            </h2>

          </div>

          <p className="mt-2 text-sm text-zinc-400">

            Extract timestamped frames using OpenCV.

          </p>

        </div>

        <span
          className={`
            rounded-lg px-3 py-1
            text-xs font-medium capitalize

            ${status === "completed"
              ? "bg-emerald-500/10 text-emerald-400"
              : status === "failed"
                ? "bg-red-500/10 text-red-400"
                : "bg-violet-500/10 text-violet-300"
            }
          `}
        >

          {status}

        </span>

      </div>


      <div className="flex flex-wrap gap-3">

        <button

          type="button"

          disabled={!canStart}

          onClick={handleStart}

          className="
            sv-button sv-button-primary
          "
        >

          {starting || active

            ? "Extracting frames..."

            : status === "completed"

              ? "Extract frames again"

              : "Extract Video Frames"
          }

        </button>

        <button

          type="button"

          onClick={() =>

            setRevision(
              (value) => value + 1
            )
          }

          className="
            sv-button sv-button-secondary
          "
        >

          <RefreshCw size={16} />

          Refresh status

        </button>

      </div>


      {active && (

        <div>

          <p className="mb-2 text-sm text-zinc-400">

            {validProgress

              ? `Processing: ${progress}%`

              : "Reading video and extracting frames..."
            }

          </p>

          <progress

            max={100}

            value={
              validProgress
                ? progress
                : undefined
            }

            className="
              h-3 w-full
              accent-violet-600
            "

          />

        </div>

      )}


      {(error || job?.error_message) && (

        <div
          role="alert"
          className="
            rounded-xl border
            border-red-500/20
            bg-red-500/10
            p-4 text-sm text-red-300
          "
        >

          {error || job.error_message}

        </div>

      )}


      {status === "completed" && (

        <div className="space-y-5">

          <div
            className="
              grid grid-cols-2
              gap-3
              sm:grid-cols-3
            "
          >

            <div className="sv-stat-card">

              <p>Extracted frames</p>

              <strong className="sv-stat-value">

                {currentFrames?.total ?? "—"}

              </strong>

            </div>

            <div className="sv-stat-card">

              <p>Frame rate</p>

              <strong className="sv-stat-value">

                {metadata.fps ?? "—"}

              </strong>

            </div>

            <div className="sv-stat-card">

              <p>Resolution</p>

              <p className="mt-4 text-white">

                {metadata.width
                  && metadata.height

                  ? (
                      `${metadata.width}`
                      + ` × ${metadata.height}`
                    )

                  : "—"
                }

              </p>

            </div>

          </div>


          <div>

            <h3 className="text-lg font-semibold">

              Extracted frame gallery

            </h3>

            <p className="mt-1 text-sm text-zinc-400">

              Click a frame to seek to its timestamp.

            </p>

          </div>


          {frameError ? (

            <p
              role="alert"
              className="text-sm text-red-400"
            >

              {frameError}

            </p>

          ) : !currentFrames ? (

            <p className="text-sm text-zinc-400">

              Loading extracted frames...

            </p>

          ) : currentFrames.items.length === 0 ? (

            <p className="text-sm text-zinc-400">

              No extracted frames were returned.

            </p>

          ) : (

            <div
              className="
                grid grid-cols-2 gap-3
                md:grid-cols-3
              "
            >

              {currentFrames.items.map((frame) => (

                <button

                  key={frame.frame_id}

                  type="button"

                  onClick={() =>

                    onSeek?.(
                      frame.timestamp
                    )
                  }

                  className="
                    overflow-hidden rounded-xl
                    border border-white/10
                    bg-[#111118] text-left
                    hover:border-violet-500
                  "
                >

                  <img

                    src={getFrameImageURL(

                      frame.thumbnail_url
                      || frame.image_url
                    )}

                    alt={
                      `Extracted frame ${frame.frame_number}`
                    }

                    loading="lazy"

                    className="
                      aspect-video w-full
                      object-contain
                    "

                  />

                  <div className="p-3">

                    <p className="text-xs font-medium">

                      Frame {frame.frame_number}

                    </p>

                    <p className="mt-1 text-xs text-violet-300">

                      {frame.timestamp_formatted

                        ?? `${frame.timestamp}s`
                      }

                    </p>

                  </div>

                </button>

              ))}

            </div>

          )}


          {currentFrames && (

            <div className="sv-pagination">

              <button

                type="button"

                disabled={page === 0}

                onClick={() =>

                  setPagination({

                    jobId,

                    page: page - 1,

                  })
                }

                className="
                  sv-button sv-button-secondary
                "
              >

                <ChevronLeft size={17} />

                Previous

              </button>

              <span>

                Page {page + 1}

                {" of "}

                {Math.max(

                  1,

                  Math.ceil(
                    currentFrames.total
                    / PAGE_SIZE
                  )
                )}

              </span>

              <button

                type="button"

                disabled={

                  (page + 1) * PAGE_SIZE

                  >= currentFrames.total

                }

                onClick={() =>

                  setPagination({

                    jobId,

                    page: page + 1,

                  })
                }

                className="
                  sv-button sv-button-secondary
                "
              >

                Next

                <ChevronRight size={17} />

              </button>

            </div>

          )}

        </div>

      )}

    </section>
  );
}