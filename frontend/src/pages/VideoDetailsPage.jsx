// import {
//   useCallback,
//   useEffect,
//   useRef,
//   useState,
// } from "react";

// import {
//   Link,
//   useNavigate,
//   useParams,
// } from "react-router-dom";

// import {
//   Download,
//   Trash2,
//   Film,
//   Clock,
//   HardDrive,
//   Monitor,
//   AudioLines,
//   CheckCircle,
// } from "lucide-react";

// import {
//   getVideo,
//   deleteVideo,
//   getVideoStreamURL,
//   getVideoDownloadURL,
// } from "../services/videoService.js";

// import {
//   formatFileSize,
//   formatDuration,
//   formatDate,
//   getErrorMessage,
// } from "../utils/formatters.js";


// // Stage 5

// import VideoProcessingPanel from
//   "../components/VideoProcessingPanel.jsx";
// import {
//   getAuthenticatedBlob
// } from "../services/authSession";

// // Automatic pipeline

// import ProjectPipelineRunner from
//   "../components/ProjectPipelineRunner.jsx";


// // Stages 6–12

// import SceneDetectionPanel from
//   "../components/SceneDetectionPanel";

// import ObjectDetectionPanel from
//   "../components/ObjectDetectionPanel";

// import VideoUnderstandingPanel from
//   "../components/VideoUnderstandingPanel";

// import AudioProcessingPanel from
//   "../components/AudioProcessingPanel";

// import SceneIntegrationPanel from
//   "../components/SceneIntegrationPanel";

// import ScreenplayGenerationPanel from
//   "../components/ScreenplayGenerationPanel";

// import ScreenplayValidationPanel from
//   "../components/ScreenplayValidationPanel";


// // Stage 14

// import Stage14Workspace from
//   "../components/workspace/Stage14Workspace";


// const BLOCKED_SCENE_STATUSES = [

//   "pending",

//   "running",

//   "processing",

//   "completed",

//   "failed",

// ];


// function InfoRow({

//   icon: Icon,

//   label,

//   value,

// }) {

//   return (

//     <div
//       className="
//         flex items-center gap-3
//         border-b border-white/5
//         py-3
//       "
//     >

//       <Icon

//         size={17}

//         className="
//           shrink-0 text-violet-400
//         "

//       />

//       <span
//         className="
//           flex-1 text-sm text-zinc-400
//         "
//       >

//         {label}

//       </span>

//       <span
//         className="
//           break-words text-right
//           text-sm font-medium
//         "
//       >

//         {value}

//       </span>

//     </div>
//   );
// }


// export default function VideoDetailsPage() {

//   const { videoId } = useParams();

//   const navigate = useNavigate();

//   const videoRef = useRef(null);
// const [
//   authenticatedVideoUrl,
//   setAuthenticatedVideoUrl
// ] = useState("");

//   const [video, setVideo] =
//     useState(null);

//   const [loading, setLoading] =
//     useState(true);

//   const [deleting, setDeleting] =
//     useState(false);

//   const [error, setError] =
//     useState("");

//   const [playbackError, setPlaybackError] =
//     useState("");

//   const [processingStatus, setProcessingStatus] =
//     useState("checking");

//   const [sceneStatus, setSceneStatus] =
//     useState("idle");

//   const [objectStatus, setObjectStatus] =
//     useState("idle");

//   const [audioStatus, setAudioStatus] =
//     useState("idle");

//   const [pipelineRunning, setPipelineRunning] =
//     useState(false);

// useEffect(() => {
//   if (!videoId) return;

//   let active = true;

//   let objectUrl = null;

//   const controller = new AbortController();

//   setAuthenticatedVideoUrl("");
//   setPlaybackError("");

//   async function loadVideoStream() {
//     try {
//       objectUrl = await getAuthenticatedBlob(
//         `/videos/${videoId}/stream`,
//         controller.signal
//       );

//       if (active) {
//         setAuthenticatedVideoUrl(objectUrl);
//       } else {
//         URL.revokeObjectURL(objectUrl);
//       }

//     } catch (error) {
//       if (active) {
//         setPlaybackError(
//           "Unable to retrieve authenticated video."
//         );
//       }
//     }
//   }

//   loadVideoStream();

//   return () => {
//     active = false;

//     controller.abort();

//     if (objectUrl) {
//       URL.revokeObjectURL(objectUrl);
//     }
//   };
// }, [videoId]);
//   // =========================================
//   // Load video information
//   // =========================================

//   useEffect(() => {

//     let active = true;


//     async function loadVideo() {

//       setLoading(true);

//       setError("");

//       setPlaybackError("");

//       setVideo(null);

//       setProcessingStatus("checking");

//       setSceneStatus("idle");

//       setObjectStatus("idle");

//       setAudioStatus("idle");


//       try {

//         const data = await getVideo(
//           videoId
//         );

//         if (active) {

//           setVideo(data);

//           setSceneStatus(

//             data?.scene_detection?.status

//             || "idle"
//           );

//           setObjectStatus(

//             data?.object_detection?.status

//             || "idle"
//           );

//           setAudioStatus(

//             data?.audio_processing?.status

//             || "idle"
//           );
//         }

//       } catch (error) {

//         if (active) {

//           setError(
//             getErrorMessage(error)
//           );
//         }

//       } finally {

//         if (active) {

//           setLoading(false);
//         }
//       }
//     }


//     loadVideo();


//     return () => {

//       active = false;

//     };

//   }, [videoId]);


//   // =========================================
//   // Seek original video
//   // =========================================

//   const handleSeek = useCallback(

//     (seconds) => {

//       const player =
//         videoRef.current;

//       const timestamp =
//         Number(seconds);


//       if (

//         !player

//         || !Number.isFinite(timestamp)

//         || timestamp < 0

//       ) {

//         return;
//       }


//       try {

//         player.currentTime =

//           Number.isFinite(player.duration)

//             ? Math.min(
//                 timestamp,
//                 player.duration
//               )

//             : timestamp;


//         player.scrollIntoView({

//           behavior: "smooth",

//           block: "nearest",

//         });

//         player.play().catch(() => {

//           // The user can manually start playback.

//         });

//       } catch (error) {

//         console.error(
//           "Unable to seek video:",
//           error
//         );
//       }

//     },

//     []
//   );


//   // =========================================
//   // Synchronize automatic workflow status
//   // =========================================

//   const handlePipelineStageChange = useCallback(

//     (stageNumber, status) => {

//       if (stageNumber === 5) {

//         setProcessingStatus(status);

//       } else if (stageNumber === 6) {

//         setSceneStatus(status);

//       } else if (stageNumber === 7) {

//         setObjectStatus(status);

//       } else if (stageNumber === 9) {

//         setAudioStatus(status);
//       }

//     },

//     []
//   );


//   const hasFile = Boolean(
//     video?.metadata_verified
//   );


//   // Prevent deletion while processing or
//   // existing processing dependencies are present.

//   const canDelete =

//     ["registered", "uploaded"].includes(
//       video?.status
//     )

//     && !pipelineRunning

//     && (

//       !hasFile

//       || processingStatus === "idle"

//     )

//     && !BLOCKED_SCENE_STATUSES.includes(
//       sceneStatus
//     )

//     && !BLOCKED_SCENE_STATUSES.includes(
//       video?.scene_detection?.status
//     );


//   // =========================================
//   // Delete project
//   // =========================================
// async function handleDownloadOriginal() {
//   try {
//     const url = await getAuthenticatedBlob(
//       `/videos/${videoId}/download`
//     );

//     const link = document.createElement("a");

//     link.href = url;

//     link.download =
//       video?.original_filename || "video.mp4";

//     link.click();

//     setTimeout(() => {
//       URL.revokeObjectURL(url);
//     }, 1000);

//   } catch (error) {
//     setPlaybackError(
//       "Unable to download the original video."
//     );
//   }
// }
//   async function handleDelete() {

//     if (
//       deleting
//       || !canDelete
//     ) {

//       return;
//     }

//     const confirmed = window.confirm(

//       "Delete this project and its uploaded video?"

//     );

//     if (!confirmed) {

//       return;
//     }

//     try {

//       setDeleting(true);

//       setError("");

//       await deleteVideo(videoId);

//       navigate("/projects");

//     } catch (error) {

//       setError(

//         getErrorMessage(error)

//       );

//     } finally {

//       setDeleting(false);
//     }
//   }


//   // =========================================
//   // Loading and missing video states
//   // =========================================

//   if (loading) {

//     return (

//       <div className="sv-page-state">

//         <p>Loading video project...</p>

//       </div>

//     );
//   }


//   if (!video) {

//     return (

//       <div className="sv-page-state sv-error-state">

//         <h3>

//           {error || "Video not found"}

//         </h3>

//         <Link

//           to="/projects"

//           className="
//             sv-button sv-button-secondary
//           "
//         >

//           Back to projects

//         </Link>

//       </div>
//     );
//   }


//   const currentVideoId =
//     video.id || videoId;


//   return (

//     <section className="sv-page">

//       {/* Project header */}

//       <div className="sv-page-heading">

//         <div className="min-w-0">

//           <h1 className="break-words">

//             {video.title}

//           </h1>

//           <p className="break-all">

//             {video.original_filename}

//           </p>

//         </div>

//         <span
//           className="
//             flex items-center gap-2
//             rounded-xl bg-violet-500/10
//             px-4 py-2 text-sm
//             capitalize text-violet-300
//           "
//         >

//           <CheckCircle size={16} />

//           {video.status}

//         </span>

//       </div>


//       {/* General errors */}

//       {error && (

//         <div

//           role="alert"

//           className="
//             rounded-xl border
//             border-red-500/20
//             bg-red-500/10
//             p-4 text-red-300
//           "
//         >

//           {error}

//         </div>

//       )}


//       {/* Video and information layout */}

//       <div
//         className="
//           grid gap-6
//           xl:grid-cols-[minmax(0,1fr)_280px]
//         "
//       >

//         <div className="min-w-0 space-y-3">

//           <div
//             className="
//               overflow-hidden rounded-2xl
//               border border-white/10
//               bg-black
//             "
//           >

//             {hasFile ? (

//               <video

//                 ref={videoRef}

//                 key={currentVideoId}

//                 src={authenticatedVideoUrl || undefined}

//                 controls

//                 playsInline

//                 preload="metadata"

//                 onError={() =>

//                   setPlaybackError(

//                     "Video playback is unavailable. "

//                     + "The browser may not support "
//                     + "this video codec."
//                   )
//                 }

//                 className="
//                   aspect-video w-full
//                   object-contain
//                 "

//               />

//             ) : (

//               <div
//                 className="
//                   flex aspect-video flex-col
//                   items-center justify-center
//                   gap-3 text-zinc-500
//                 "
//               >

//                 <Film size={45} />

//                 Metadata-only project

//               </div>

//             )}

//           </div>


//           {playbackError && (

//             <div className="sv-warning-banner">

//               {playbackError}

//             </div>

//           )}

//         </div>


//         {/* Video metadata */}

//         <aside className="space-y-4">

//           <div
//             className="
//               rounded-2xl border
//               border-white/10
//               bg-[#181821] p-5
//             "
//           >

//             <h2 className="mb-3 text-lg font-semibold">

//               Video information

//             </h2>

//             <InfoRow

//               icon={Clock}

//               label="Duration"

//               value={formatDuration(
//                 video.duration_seconds
//               )}

//             />

//             <InfoRow

//               icon={HardDrive}

//               label="File size"

//               value={formatFileSize(
//                 video.file_size_bytes
//               )}

//             />

//             <InfoRow

//               icon={Monitor}

//               label="Resolution"

//               value={

//                 video.width && video.height

//                   ? `${video.width} × ${video.height}`

//                   : "Unknown"
//               }

//             />

//             <InfoRow

//               icon={Film}

//               label="Frame rate"

//               value={

//                 Number.isFinite(video.fps)

//                   ? `${video.fps.toFixed(2)} FPS`

//                   : "Unknown"
//               }

//             />

//             <InfoRow

//               icon={Film}

//               label="Original frames"

//               value={
//                 video.total_frames ?? "Unknown"
//               }

//             />

//             <InfoRow

//               icon={Film}

//               label="Video codec"

//               value={
//                 video.video_codec || "Unknown"
//               }

//             />

//             <InfoRow

//               icon={AudioLines}

//               label="Audio"

//               value={

//                 video.has_audio

//                   ? video.audio_codec || "Available"

//                   : "Not available"
//               }

//             />

//             <p className="mt-4 text-xs text-zinc-400">

//               Created: {formatDate(video.created_at)}

//             </p>

//           </div>


//           <div
//             className="
//               space-y-3 rounded-xl
//               border border-white/10
//               bg-[#181821] p-4
//             "
//           >

//             {hasFile && (

//               <a

//                 href={getVideoDownloadURL(
//                   currentVideoId
//                 )}

//                 className="
//                   sv-button
//                   sv-button-primary
//                   w-full
//                 "
//               >

//                 <Download size={17} />

//                 Download original

//               </a>

//             )}


//             <button

//               type="button"

//               onClick={handleDelete}

//               disabled={
//                 deleting || !canDelete
//               }

//               className="
//                 flex w-full items-center
//                 justify-center gap-2
//                 rounded-xl border
//                 border-red-500/20
//                 bg-red-500/5
//                 px-4 py-3 text-red-400
//                 disabled:opacity-40
//               "
//             >

//               <Trash2 size={17} />

//               {deleting

//                 ? "Deleting..."

//                 : "Delete project"
//               }

//             </button>


//             {!canDelete && (

//               <p className="text-xs text-zinc-500">

//                 Deletion is unavailable while
//                 processing status is unconfirmed
//                 or processing dependencies exist.

//               </p>

//             )}

//           </div>

//         </aside>

//       </div>


//       {/* All processing features */}

//       {hasFile ? (

//         <>

//           {/* One-click automatic processing */}

//           <ProjectPipelineRunner

//             key={`pipeline-${currentVideoId}`}

//             videoId={currentVideoId}

//             onRunningChange={
//               setPipelineRunning
//             }

//             onStageChange={
//               handlePipelineStageChange
//             }

//           />


//           {/* Live results and screenplay editor */}

//           <Stage14Workspace

//             key={`workspace-${currentVideoId}`}

//             videoId={currentVideoId}

//             onSeek={handleSeek}

//           />


//           {/* Manual processing controls */}

//           <div className="space-y-5">

//             <h2 className="text-xl font-semibold">

//               Individual processing stages

//             </h2>

//             {pipelineRunning && (

//               <p className="sv-warning-banner">

//                 Automatic processing is running.

//                 Manual processing controls are
//                 temporarily disabled.

//               </p>

//             )}


//             <fieldset

//               disabled={pipelineRunning}

//               className="
//                 min-w-0 space-y-6
//                 border-0 p-0
//               "
//             >

//               {/* Stage 5 — Frame extraction */}

//               <VideoProcessingPanel

//                 key={`processing-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 disabled={pipelineRunning}

//                 onStatusChange={
//                   setProcessingStatus
//                 }

//                 onSeek={handleSeek}

//               />


//               {/* Stage 6 — Scene detection */}

//               <SceneDetectionPanel

//                 key={`scenes-${currentVideoId}`}

//                 video={video}

//                 onStatusChange={
//                   setSceneStatus
//                 }

//                 onSeek={handleSeek}

//               />


//               {/* Stage 7 — Object detection */}

//               <ObjectDetectionPanel

//                 key={`objects-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 sceneStatus={sceneStatus}

//                 onStatusChange={
//                   setObjectStatus
//                 }

//                 onSeek={handleSeek}

//               />


//               {/* Stage 8 — Video understanding */}

//               <VideoUnderstandingPanel

//                 key={`understanding-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 objectStatus={objectStatus}

//                 onSeek={handleSeek}

//               />


//               {/* Stage 9 — Audio processing */}

//               <AudioProcessingPanel

//                 key={`audio-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 sceneStatus={sceneStatus}

//                 onStatusChange={
//                   setAudioStatus
//                 }

//                 onSeek={handleSeek}

//               />


//               <p className="text-xs text-zinc-500">

//                 Audio processing status: {audioStatus}

//               </p>


//               {/* Stage 10 — Integration */}

//               <SceneIntegrationPanel

//                 key={`integration-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 onSeek={handleSeek}

//               />


//               {/* Stage 11 — Screenplay */}

//               <ScreenplayGenerationPanel

//                 key={`screenplay-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 onSeek={handleSeek}

//               />


//               {/* Stage 12 — Validation */}

//               <ScreenplayValidationPanel

//                 key={`validation-${currentVideoId}`}

//                 videoId={currentVideoId}

//                 onSeek={handleSeek}

//               />

//             </fieldset>

//           </div>

//         </>

//       ) : (

//         <div className="sv-warning-banner">

//           This project does not contain a
//           verified uploaded video. Upload an MP4
//           to use the processing workflow.

//         </div>

//       )}

//     </section>
//   );
// }



import { useEffect, useRef, useState } from "react";

import { Link, useParams } from "react-router-dom";

import api from "../services/api";

import {
  getAuthenticatedBlob
} from "../services/authSession";


const STAGES = [
  [5, "Video processing"],
  [6, "Scene detection"],
  [7, "Object and character detection"],
  [8, "AI video understanding"],
  [9, "Audio transcription"],
  [10, "Scene information integration"],
  [11, "Screenplay generation"],
  [12, "Screenplay validation"],
];


function downloadFile(text, filename, type) {
  const blob = new Blob([text], { type });

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


function findScreenplayText(data) {
  if (!data || typeof data !== "object") {
    return "";
  }

  if (typeof data.screenplay_text === "string") {
    return data.screenplay_text;
  }

  for (const value of Object.values(data)) {
    const text = findScreenplayText(value);

    if (text) return text;
  }

  return "";
}


function FrameGallery({ videoId }) {
  const [frames, setFrames] = useState([]);

  useEffect(() => {
    let active = true;

    const urls = [];

    const controller = new AbortController();

    async function loadFrames() {
      try {
        const response = await api.get(
          `/hybrid/${videoId}/frames`,
          { signal: controller.signal }
        );

        const records = response.data.data || [];

        const items = await Promise.allSettled(
          records.map(async (frame) => {
            const url = await getAuthenticatedBlob(
              `/hybrid/${videoId}/frames/${frame.frame_id}/image`,
              controller.signal
            );

            if (!active) {
              URL.revokeObjectURL(url);
              return null;
            }

            urls.push(url);

            return { ...frame, url };
          })
        );

        if (active) {
          setFrames(
            items
              .filter((item) =>
                item.status === "fulfilled" &&
                item.value
              )
              .map((item) => item.value)
          );
        }
      } catch {
        if (active) setFrames([]);
      }
    }

    loadFrames();

    return () => {
      active = false;

      controller.abort();

      urls.forEach((url) =>
        URL.revokeObjectURL(url)
      );
    };
  }, [videoId]);

  if (!frames.length) return null;

  return (
    <section className="rounded-2xl border
      border-white/10 bg-[#161620] p-6">

      <h2 className="mb-4 text-xl font-semibold">
        Extracted frames
      </h2>

      <div className="grid grid-cols-2
        md:grid-cols-4 lg:grid-cols-6 gap-3">

        {frames.map((frame) => (
          <div key={frame.frame_id}>
            <img
              src={frame.url}
              alt={`Frame at ${frame.timestamp} seconds`}
              className="rounded-lg aspect-video
                w-full object-cover"
            />

            <p className="mt-1 text-xs text-gray-400">
              {frame.timestamp_formatted}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}


export default function VideoDetailsPage() {
  const { videoId } = useParams();

  const videoRef = useRef(null);

  const [video, setVideo] = useState(null);
  const [videoUrl, setVideoUrl] = useState("");

  const [job, setJob] = useState(null);
  const [workerOnline, setWorkerOnline] = useState(false);

  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const [draft, setDraft] = useState("");
  const [screenplayData, setScreenplayData] = useState(null);

  const [evidence, setEvidence] = useState(null);
  const [selectedStage, setSelectedStage] = useState(null);

  useEffect(() => {
    let active = true;

    let mediaUrl = "";

    const controller = new AbortController();

    async function loadVideo() {
      try {
        const response = await api.get(
          `/videos/${videoId}`,
          { signal: controller.signal }
        );

        if (active) {
          setVideo(response.data.data);
        }

        mediaUrl = await getAuthenticatedBlob(
          `/videos/${videoId}/stream`,
          controller.signal
        );

        if (active) {
          setVideoUrl(mediaUrl);
        } else {
          URL.revokeObjectURL(mediaUrl);
        }
      } catch {
        if (active) {
          setError("Unable to load the video.");
        }
      }
    }

    loadVideo();

    return () => {
      active = false;

      controller.abort();

      if (mediaUrl) {
        URL.revokeObjectURL(mediaUrl);
      }
    };
  }, [videoId]);

  useEffect(() => {
    let active = true;

    let timer;

    const controller = new AbortController();

    async function refreshStatus() {
      try {
        const response = await api.get(
          `/hybrid/${videoId}/status`,
          { signal: controller.signal }
        );

        if (active) {
          setJob(response.data.data.job);
          setWorkerOnline(
            response.data.data.worker_online
          );
        }
      } catch {
        if (active) {
          setError(
            "Unable to retrieve workflow status."
          );
        }
      } finally {
        if (active) {
          timer = setTimeout(refreshStatus, 5000);
        }
      }
    }

    refreshStatus();

    return () => {
      active = false;

      controller.abort();

      clearTimeout(timer);
    };
  }, [videoId]);

  const screenplayAvailable =
    (job?.completed_stages || 0) >= 7;

  useEffect(() => {
    if (!job?.job_id || !screenplayAvailable) {
      return;
    }

    let active = true;

    api.get(
      `/hybrid/${videoId}/jobs/${job.job_id}/results/11`
    ).then((response) => {
      if (!active) return;

      const data = response.data.data.data;

      setScreenplayData(data);

      setDraft(findScreenplayText(data));
    }).catch(() => {
      if (active) {
        setError("Screenplay result could not be loaded.");
      }
    });

    return () => {
      active = false;
    };
  }, [videoId, job?.job_id, screenplayAvailable]);

  async function startWorkflow() {
    setStarting(true);
    setError("");

    try {
      const response = await api.post(
        `/hybrid/${videoId}/start`
      );

      setJob(response.data.data);

      setDraft("");
      setScreenplayData(null);
      setEvidence(null);
      setSelectedStage(null);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Unable to start screenplay generation."
      );
    } finally {
      setStarting(false);
    }
  }

  async function loadEvidence(stage) {
    try {
      const response = await api.get(
        `/hybrid/${videoId}/jobs/${job.job_id}/results/${stage}`
      );

      setSelectedStage(stage);
      setEvidence(response.data.data);
    } catch {
      setError("Stage evidence is unavailable.");
    }
  }

  const activeJob = Boolean(job?.active);

  const title = video?.title || "Video project";

  const safeFilename = title.replace(
    /[^a-zA-Z0-9_-]+/g,
    "_"
  );

  return (
    <main className="space-y-6 p-6 text-white">

      <Link
        to="/"
        className="text-sm text-violet-400"
      >
        ← Dashboard
      </Link>

      <div className="flex flex-wrap
        items-center justify-between gap-4">

        <div>
          <h1 className="text-2xl font-bold">
            {title}
          </h1>

          <p className={`mt-2 text-sm ${
            workerOnline
              ? "text-emerald-400"
              : "text-amber-400"
          }`}>
            {workerOnline
              ? "● Local AI worker online"
              : "● Local AI worker offline"}
          </p>
        </div>

        <button
          onClick={startWorkflow}
          disabled={starting || activeJob || !video}
          className="rounded-xl bg-violet-600
            px-6 py-3 font-semibold
            disabled:opacity-50"
        >
          {starting
            ? "Creating job..."
            : activeJob
              ? "Processing..."
              : "Generate Screenplay"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10
          p-4 text-red-400">
          {error}
        </div>
      )}

      {!workerOnline && (
        <div className="rounded-xl bg-amber-500/10
          p-4 text-amber-400">
          Start the local worker to process new jobs.
          Existing results remain available.
        </div>
      )}

      {videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          controls
          className="max-h-[480px] w-full
            rounded-2xl bg-black"
        />
      )}

      <section className="rounded-2xl border
        border-white/10 bg-[#161620] p-6">

        <div className="flex justify-between">
          <h2 className="text-xl font-semibold">
            Processing workflow
          </h2>

          <span>{job?.progress || 0}%</span>
        </div>

        <div className="mt-4 h-2 overflow-hidden
          rounded-full bg-white/10">

          <div
            className="h-full bg-violet-500
              transition-all"
            style={{
              width: `${job?.progress || 0}%`
            }}
          />
        </div>

        <p className="my-4 text-sm text-gray-400">
          {job?.message || "Ready to process"}
        </p>

        <div className="space-y-3">
          {STAGES.map(([number, name], index) => {
            const complete =
              (job?.completed_stages || 0) > index;

            const running =
              job?.current_stage === number &&
              job?.status === "running";

            return (
              <div
                key={number}
                className="flex items-center
                  justify-between rounded-xl
                  bg-white/5 p-4"
              >
                <div>
                  <p className="text-xs text-gray-400">
                    Stage {number}
                  </p>

                  <p className="font-medium">
                    {name}
                  </p>
                </div>

                {complete ? (
                  <button
                    onClick={() =>
                      loadEvidence(number)
                    }
                    className="text-sm text-emerald-400"
                  >
                    Completed · View
                  </button>
                ) : (
                  <span className={
                    running
                      ? "text-violet-400"
                      : "text-gray-500"
                  }>
                    {running ? "Running" : "Pending"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {(job?.completed_stages || 0) >= 1 && (
        <FrameGallery
          key={job?.job_id}
          videoId={videoId}
        />
      )}

      {evidence && (
        <section className="rounded-2xl border
          border-white/10 bg-[#161620] p-6">

          <div className="flex justify-between">
            <h2 className="text-xl font-semibold">
              Stage {selectedStage} evidence
            </h2>

            <button
              onClick={() => setEvidence(null)}
              className="text-gray-400"
            >
              Close
            </button>
          </div>

          <pre className="mt-4 max-h-96 overflow-auto
            whitespace-pre-wrap text-xs text-gray-300">

            {JSON.stringify(evidence, null, 2)}
          </pre>
        </section>
      )}

      {draft && (
        <section className="rounded-2xl border
          border-white/10 bg-[#161620] p-6">

          <h2 className="text-xl font-semibold">
            Screenplay editor
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            AI-generated draft. Review the original
            video before accepting the screenplay.
            Edits in this editor are local until downloaded.
          </p>

          <textarea
            value={draft}
            onChange={(event) =>
              setDraft(event.target.value)
            }
            className="mt-5 min-h-[600px]
              w-full rounded-xl bg-[#faf8f3]
              p-8 font-mono text-sm text-black"
          />

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={() =>
                downloadFile(
                  draft,
                  `${safeFilename}.txt`,
                  "text/plain"
                )
              }
              className="rounded-lg bg-violet-600
                px-5 py-3"
            >
              Download TXT
            </button>

            <button
              onClick={() =>
                downloadFile(
                  JSON.stringify(screenplayData, null, 2),
                  `${safeFilename}.json`,
                  "application/json"
                )
              }
              className="rounded-lg bg-white/10
                px-5 py-3"
            >
              Download original JSON
            </button>

            <button
              onClick={() => window.print()}
              className="rounded-lg bg-white/10
                px-5 py-3"
            >
              Save as PDF
            </button>
          </div>

          <pre className="screenplay-print hidden">
            {draft}
          </pre>
        </section>
      )}

      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }

          .screenplay-print,
          .screenplay-print * {
            visibility: visible;
          }

          .screenplay-print {
            display: block !important;
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            white-space: pre-wrap;
            color: black;
            background: white;
            font-family: monospace;
            font-size: 12pt;
          }
        }
      `}</style>
    </main>
  );
}