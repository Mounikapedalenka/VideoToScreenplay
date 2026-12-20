import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  Download,
  Trash2,
  Film,
  Clock,
  HardDrive,
  Monitor,
  AudioLines,
  CheckCircle,
} from "lucide-react";

import {
  getVideo,
  deleteVideo,
  getVideoStreamURL,
  getVideoDownloadURL,
} from "../services/videoService.js";

import {
  formatFileSize,
  formatDuration,
  formatDate,
  getErrorMessage,
} from "../utils/formatters.js";


// Stage 5

import VideoProcessingPanel from
  "../components/VideoProcessingPanel.jsx";


// Automatic pipeline

import ProjectPipelineRunner from
  "../components/ProjectPipelineRunner.jsx";


// Stages 6–12

import SceneDetectionPanel from
  "../components/SceneDetectionPanel";

import ObjectDetectionPanel from
  "../components/ObjectDetectionPanel";

import VideoUnderstandingPanel from
  "../components/VideoUnderstandingPanel";

import AudioProcessingPanel from
  "../components/AudioProcessingPanel";

import SceneIntegrationPanel from
  "../components/SceneIntegrationPanel";

import ScreenplayGenerationPanel from
  "../components/ScreenplayGenerationPanel";

import ScreenplayValidationPanel from
  "../components/ScreenplayValidationPanel";


// Stage 14

import Stage14Workspace from
  "../components/workspace/Stage14Workspace";


const BLOCKED_SCENE_STATUSES = [

  "pending",

  "running",

  "processing",

  "completed",

  "failed",

];


function InfoRow({

  icon: Icon,

  label,

  value,

}) {

  return (

    <div
      className="
        flex items-center gap-3
        border-b border-white/5
        py-3
      "
    >

      <Icon

        size={17}

        className="
          shrink-0 text-violet-400
        "

      />

      <span
        className="
          flex-1 text-sm text-zinc-400
        "
      >

        {label}

      </span>

      <span
        className="
          break-words text-right
          text-sm font-medium
        "
      >

        {value}

      </span>

    </div>
  );
}


export default function VideoDetailsPage() {

  const { videoId } = useParams();

  const navigate = useNavigate();

  const videoRef = useRef(null);


  const [video, setVideo] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [deleting, setDeleting] =
    useState(false);

  const [error, setError] =
    useState("");

  const [playbackError, setPlaybackError] =
    useState("");

  const [processingStatus, setProcessingStatus] =
    useState("checking");

  const [sceneStatus, setSceneStatus] =
    useState("idle");

  const [objectStatus, setObjectStatus] =
    useState("idle");

  const [audioStatus, setAudioStatus] =
    useState("idle");

  const [pipelineRunning, setPipelineRunning] =
    useState(false);


  // =========================================
  // Load video information
  // =========================================

  useEffect(() => {

    let active = true;


    async function loadVideo() {

      setLoading(true);

      setError("");

      setPlaybackError("");

      setVideo(null);

      setProcessingStatus("checking");

      setSceneStatus("idle");

      setObjectStatus("idle");

      setAudioStatus("idle");


      try {

        const data = await getVideo(
          videoId
        );

        if (active) {

          setVideo(data);

          setSceneStatus(

            data?.scene_detection?.status

            || "idle"
          );

          setObjectStatus(

            data?.object_detection?.status

            || "idle"
          );

          setAudioStatus(

            data?.audio_processing?.status

            || "idle"
          );
        }

      } catch (error) {

        if (active) {

          setError(
            getErrorMessage(error)
          );
        }

      } finally {

        if (active) {

          setLoading(false);
        }
      }
    }


    loadVideo();


    return () => {

      active = false;

    };

  }, [videoId]);


  // =========================================
  // Seek original video
  // =========================================

  const handleSeek = useCallback(

    (seconds) => {

      const player =
        videoRef.current;

      const timestamp =
        Number(seconds);


      if (

        !player

        || !Number.isFinite(timestamp)

        || timestamp < 0

      ) {

        return;
      }


      try {

        player.currentTime =

          Number.isFinite(player.duration)

            ? Math.min(
                timestamp,
                player.duration
              )

            : timestamp;


        player.scrollIntoView({

          behavior: "smooth",

          block: "nearest",

        });

        player.play().catch(() => {

          // The user can manually start playback.

        });

      } catch (error) {

        console.error(
          "Unable to seek video:",
          error
        );
      }

    },

    []
  );


  // =========================================
  // Synchronize automatic workflow status
  // =========================================

  const handlePipelineStageChange = useCallback(

    (stageNumber, status) => {

      if (stageNumber === 5) {

        setProcessingStatus(status);

      } else if (stageNumber === 6) {

        setSceneStatus(status);

      } else if (stageNumber === 7) {

        setObjectStatus(status);

      } else if (stageNumber === 9) {

        setAudioStatus(status);
      }

    },

    []
  );


  const hasFile = Boolean(
    video?.metadata_verified
  );


  // Prevent deletion while processing or
  // existing processing dependencies are present.

  const canDelete =

    ["registered", "uploaded"].includes(
      video?.status
    )

    && !pipelineRunning

    && (

      !hasFile

      || processingStatus === "idle"

    )

    && !BLOCKED_SCENE_STATUSES.includes(
      sceneStatus
    )

    && !BLOCKED_SCENE_STATUSES.includes(
      video?.scene_detection?.status
    );


  // =========================================
  // Delete project
  // =========================================

  async function handleDelete() {

    if (
      deleting
      || !canDelete
    ) {

      return;
    }

    const confirmed = window.confirm(

      "Delete this project and its uploaded video?"

    );

    if (!confirmed) {

      return;
    }

    try {

      setDeleting(true);

      setError("");

      await deleteVideo(videoId);

      navigate("/projects");

    } catch (error) {

      setError(

        getErrorMessage(error)

      );

    } finally {

      setDeleting(false);
    }
  }


  // =========================================
  // Loading and missing video states
  // =========================================

  if (loading) {

    return (

      <div className="sv-page-state">

        <p>Loading video project...</p>

      </div>

    );
  }


  if (!video) {

    return (

      <div className="sv-page-state sv-error-state">

        <h3>

          {error || "Video not found"}

        </h3>

        <Link

          to="/projects"

          className="
            sv-button sv-button-secondary
          "
        >

          Back to projects

        </Link>

      </div>
    );
  }


  const currentVideoId =
    video.id || videoId;


  return (

    <section className="sv-page">

      {/* Project header */}

      <div className="sv-page-heading">

        <div className="min-w-0">

          <h1 className="break-words">

            {video.title}

          </h1>

          <p className="break-all">

            {video.original_filename}

          </p>

        </div>

        <span
          className="
            flex items-center gap-2
            rounded-xl bg-violet-500/10
            px-4 py-2 text-sm
            capitalize text-violet-300
          "
        >

          <CheckCircle size={16} />

          {video.status}

        </span>

      </div>


      {/* General errors */}

      {error && (

        <div

          role="alert"

          className="
            rounded-xl border
            border-red-500/20
            bg-red-500/10
            p-4 text-red-300
          "
        >

          {error}

        </div>

      )}


      {/* Video and information layout */}

      <div
        className="
          grid gap-6
          xl:grid-cols-[minmax(0,1fr)_280px]
        "
      >

        <div className="min-w-0 space-y-3">

          <div
            className="
              overflow-hidden rounded-2xl
              border border-white/10
              bg-black
            "
          >

            {hasFile ? (

              <video

                ref={videoRef}

                key={currentVideoId}

                src={getVideoStreamURL(
                  currentVideoId
                )}

                controls

                playsInline

                preload="metadata"

                onError={() =>

                  setPlaybackError(

                    "Video playback is unavailable. "

                    + "The browser may not support "
                    + "this video codec."
                  )
                }

                className="
                  aspect-video w-full
                  object-contain
                "

              />

            ) : (

              <div
                className="
                  flex aspect-video flex-col
                  items-center justify-center
                  gap-3 text-zinc-500
                "
              >

                <Film size={45} />

                Metadata-only project

              </div>

            )}

          </div>


          {playbackError && (

            <div className="sv-warning-banner">

              {playbackError}

            </div>

          )}

        </div>


        {/* Video metadata */}

        <aside className="space-y-4">

          <div
            className="
              rounded-2xl border
              border-white/10
              bg-[#181821] p-5
            "
          >

            <h2 className="mb-3 text-lg font-semibold">

              Video information

            </h2>

            <InfoRow

              icon={Clock}

              label="Duration"

              value={formatDuration(
                video.duration_seconds
              )}

            />

            <InfoRow

              icon={HardDrive}

              label="File size"

              value={formatFileSize(
                video.file_size_bytes
              )}

            />

            <InfoRow

              icon={Monitor}

              label="Resolution"

              value={

                video.width && video.height

                  ? `${video.width} × ${video.height}`

                  : "Unknown"
              }

            />

            <InfoRow

              icon={Film}

              label="Frame rate"

              value={

                Number.isFinite(video.fps)

                  ? `${video.fps.toFixed(2)} FPS`

                  : "Unknown"
              }

            />

            <InfoRow

              icon={Film}

              label="Original frames"

              value={
                video.total_frames ?? "Unknown"
              }

            />

            <InfoRow

              icon={Film}

              label="Video codec"

              value={
                video.video_codec || "Unknown"
              }

            />

            <InfoRow

              icon={AudioLines}

              label="Audio"

              value={

                video.has_audio

                  ? video.audio_codec || "Available"

                  : "Not available"
              }

            />

            <p className="mt-4 text-xs text-zinc-400">

              Created: {formatDate(video.created_at)}

            </p>

          </div>


          <div
            className="
              space-y-3 rounded-xl
              border border-white/10
              bg-[#181821] p-4
            "
          >

            {hasFile && (

              <a

                href={getVideoDownloadURL(
                  currentVideoId
                )}

                className="
                  sv-button
                  sv-button-primary
                  w-full
                "
              >

                <Download size={17} />

                Download original

              </a>

            )}


            <button

              type="button"

              onClick={handleDelete}

              disabled={
                deleting || !canDelete
              }

              className="
                flex w-full items-center
                justify-center gap-2
                rounded-xl border
                border-red-500/20
                bg-red-500/5
                px-4 py-3 text-red-400
                disabled:opacity-40
              "
            >

              <Trash2 size={17} />

              {deleting

                ? "Deleting..."

                : "Delete project"
              }

            </button>


            {!canDelete && (

              <p className="text-xs text-zinc-500">

                Deletion is unavailable while
                processing status is unconfirmed
                or processing dependencies exist.

              </p>

            )}

          </div>

        </aside>

      </div>


      {/* All processing features */}

      {hasFile ? (

        <>

          {/* One-click automatic processing */}

          <ProjectPipelineRunner

            key={`pipeline-${currentVideoId}`}

            videoId={currentVideoId}

            onRunningChange={
              setPipelineRunning
            }

            onStageChange={
              handlePipelineStageChange
            }

          />


          {/* Live results and screenplay editor */}

          <Stage14Workspace

            key={`workspace-${currentVideoId}`}

            videoId={currentVideoId}

            onSeek={handleSeek}

          />


          {/* Manual processing controls */}

          <div className="space-y-5">

            <h2 className="text-xl font-semibold">

              Individual processing stages

            </h2>

            {pipelineRunning && (

              <p className="sv-warning-banner">

                Automatic processing is running.

                Manual processing controls are
                temporarily disabled.

              </p>

            )}


            <fieldset

              disabled={pipelineRunning}

              className="
                min-w-0 space-y-6
                border-0 p-0
              "
            >

              {/* Stage 5 — Frame extraction */}

              <VideoProcessingPanel

                key={`processing-${currentVideoId}`}

                videoId={currentVideoId}

                disabled={pipelineRunning}

                onStatusChange={
                  setProcessingStatus
                }

                onSeek={handleSeek}

              />


              {/* Stage 6 — Scene detection */}

              <SceneDetectionPanel

                key={`scenes-${currentVideoId}`}

                video={video}

                onStatusChange={
                  setSceneStatus
                }

                onSeek={handleSeek}

              />


              {/* Stage 7 — Object detection */}

              <ObjectDetectionPanel

                key={`objects-${currentVideoId}`}

                videoId={currentVideoId}

                sceneStatus={sceneStatus}

                onStatusChange={
                  setObjectStatus
                }

                onSeek={handleSeek}

              />


              {/* Stage 8 — Video understanding */}

              <VideoUnderstandingPanel

                key={`understanding-${currentVideoId}`}

                videoId={currentVideoId}

                objectStatus={objectStatus}

                onSeek={handleSeek}

              />


              {/* Stage 9 — Audio processing */}

              <AudioProcessingPanel

                key={`audio-${currentVideoId}`}

                videoId={currentVideoId}

                sceneStatus={sceneStatus}

                onStatusChange={
                  setAudioStatus
                }

                onSeek={handleSeek}

              />


              <p className="text-xs text-zinc-500">

                Audio processing status: {audioStatus}

              </p>


              {/* Stage 10 — Integration */}

              <SceneIntegrationPanel

                key={`integration-${currentVideoId}`}

                videoId={currentVideoId}

                onSeek={handleSeek}

              />


              {/* Stage 11 — Screenplay */}

              <ScreenplayGenerationPanel

                key={`screenplay-${currentVideoId}`}

                videoId={currentVideoId}

                onSeek={handleSeek}

              />


              {/* Stage 12 — Validation */}

              <ScreenplayValidationPanel

                key={`validation-${currentVideoId}`}

                videoId={currentVideoId}

                onSeek={handleSeek}

              />

            </fieldset>

          </div>

        </>

      ) : (

        <div className="sv-warning-banner">

          This project does not contain a
          verified uploaded video. Upload an MP4
          to use the processing workflow.

        </div>

      )}

    </section>
  );
}