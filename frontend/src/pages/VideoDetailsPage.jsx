

// import { useEffect, useRef, useState } from "react";

// import { Link, useParams } from "react-router-dom";

// import api from "../services/api";

// import {
//   getAuthenticatedBlob
// } from "../services/authSession";


// const STAGES = [
//   [5, "Video processing"],
//   [6, "Scene detection"],
//   [7, "Object and character detection"],
//   [8, "AI video understanding"],
//   [9, "Audio transcription"],
//   [10, "Scene information integration"],
//   [11, "Screenplay generation"],
//   [12, "Screenplay validation"],
// ];


// function downloadFile(text, filename, type) {
//   const blob = new Blob([text], { type });

//   const url = URL.createObjectURL(blob);

//   const link = document.createElement("a");

//   link.href = url;
//   link.download = filename;
//   link.click();

//   setTimeout(() => URL.revokeObjectURL(url), 1000);
// }


// function findScreenplayText(data) {
//   if (!data || typeof data !== "object") {
//     return "";
//   }

//   if (typeof data.screenplay_text === "string") {
//     return data.screenplay_text;
//   }

//   for (const value of Object.values(data)) {
//     const text = findScreenplayText(value);

//     if (text) return text;
//   }

//   return "";
// }


// function FrameGallery({ videoId }) {
//   const [frames, setFrames] = useState([]);

//   useEffect(() => {
//     let active = true;

//     const urls = [];

//     const controller = new AbortController();

//     async function loadFrames() {
//       try {
//         const response = await api.get(
//           `/hybrid/${videoId}/frames`,
//           { signal: controller.signal }
//         );

//         const records = response.data.data || [];

//         const items = await Promise.allSettled(
//           records.map(async (frame) => {
//             const url = await getAuthenticatedBlob(
//               `/hybrid/${videoId}/frames/${frame.frame_id}/image`,
//               controller.signal
//             );

//             if (!active) {
//               URL.revokeObjectURL(url);
//               return null;
//             }

//             urls.push(url);

//             return { ...frame, url };
//           })
//         );

//         if (active) {
//           setFrames(
//             items
//               .filter((item) =>
//                 item.status === "fulfilled" &&
//                 item.value
//               )
//               .map((item) => item.value)
//           );
//         }
//       } catch {
//         if (active) setFrames([]);
//       }
//     }

//     loadFrames();

//     return () => {
//       active = false;

//       controller.abort();

//       urls.forEach((url) =>
//         URL.revokeObjectURL(url)
//       );
//     };
//   }, [videoId]);

//   if (!frames.length) return null;

//   return (
//     <section className="rounded-2xl border
//       border-white/10 bg-[#161620] p-6">

//       <h2 className="mb-4 text-xl font-semibold">
//         Extracted frames
//       </h2>

//       <div className="grid grid-cols-2
//         md:grid-cols-4 lg:grid-cols-6 gap-3">

//         {frames.map((frame) => (
//           <div key={frame.frame_id}>
//             <img
//               src={frame.url}
//               alt={`Frame at ${frame.timestamp} seconds`}
//               className="rounded-lg aspect-video
//                 w-full object-cover"
//             />

//             <p className="mt-1 text-xs text-gray-400">
//               {frame.timestamp_formatted}
//             </p>
//           </div>
//         ))}
//       </div>
//     </section>
//   );
// }


// export default function VideoDetailsPage() {
//   const { videoId } = useParams();

//   const videoRef = useRef(null);

//   const [video, setVideo] = useState(null);
//   const [videoUrl, setVideoUrl] = useState("");

//   const [job, setJob] = useState(null);
//   const [workerOnline, setWorkerOnline] = useState(false);

//   const [starting, setStarting] = useState(false);
//   const [error, setError] = useState("");

//   const [draft, setDraft] = useState("");
//   const [screenplayData, setScreenplayData] = useState(null);

//   const [evidence, setEvidence] = useState(null);
//   const [selectedStage, setSelectedStage] = useState(null);

//   useEffect(() => {
//     let active = true;

//     let mediaUrl = "";

//     const controller = new AbortController();

//     async function loadVideo() {
//       try {
//         const response = await api.get(
//           `/videos/${videoId}`,
//           { signal: controller.signal }
//         );

//         if (active) {
//           setVideo(response.data.data);
//         }

//         mediaUrl = await getAuthenticatedBlob(
//           `/videos/${videoId}/stream`,
//           controller.signal
//         );

//         if (active) {
//           setVideoUrl(mediaUrl);
//         } else {
//           URL.revokeObjectURL(mediaUrl);
//         }
//       } catch {
//         if (active) {
//           setError("Unable to load the video.");
//         }
//       }
//     }

//     loadVideo();

//     return () => {
//       active = false;

//       controller.abort();

//       if (mediaUrl) {
//         URL.revokeObjectURL(mediaUrl);
//       }
//     };
//   }, [videoId]);

//   useEffect(() => {
//     let active = true;

//     let timer;

//     const controller = new AbortController();

//     async function refreshStatus() {
//       try {
//         const response = await api.get(
//           `/hybrid/${videoId}/status`,
//           { signal: controller.signal }
//         );

//         if (active) {
//           setJob(response.data.data.job);
//           setWorkerOnline(
//             response.data.data.worker_online
//           );
//         }
//       } catch {
//         if (active) {
//           setError(
//             "Unable to retrieve workflow status."
//           );
//         }
//       } finally {
//         if (active) {
//           timer = setTimeout(refreshStatus, 5000);
//         }
//       }
//     }

//     refreshStatus();

//     return () => {
//       active = false;

//       controller.abort();

//       clearTimeout(timer);
//     };
//   }, [videoId]);

//   const screenplayAvailable =
//     (job?.completed_stages || 0) >= 7;

//   useEffect(() => {
//     if (!job?.job_id || !screenplayAvailable) {
//       return;
//     }

//     let active = true;

//     api.get(
//       `/hybrid/${videoId}/jobs/${job.job_id}/results/11`
//     ).then((response) => {
//       if (!active) return;

//       const data = response.data.data.data;

//       setScreenplayData(data);

//       setDraft(findScreenplayText(data));
//     }).catch(() => {
//       if (active) {
//         setError("Screenplay result could not be loaded.");
//       }
//     });

//     return () => {
//       active = false;
//     };
//   }, [videoId, job?.job_id, screenplayAvailable]);

//   async function startWorkflow() {
//     setStarting(true);
//     setError("");

//     try {
//       const response = await api.post(
//         `/hybrid/${videoId}/start`
//       );

//       setJob(response.data.data);

//       setDraft("");
//       setScreenplayData(null);
//       setEvidence(null);
//       setSelectedStage(null);
//     } catch (err) {
//       setError(
//         err.response?.data?.detail ||
//         err.response?.data?.message ||
//         "Unable to start screenplay generation."
//       );
//     } finally {
//       setStarting(false);
//     }
//   }

//   async function loadEvidence(stage) {
//     try {
//       const response = await api.get(
//         `/hybrid/${videoId}/jobs/${job.job_id}/results/${stage}`
//       );

//       setSelectedStage(stage);
//       setEvidence(response.data.data);
//     } catch {
//       setError("Stage evidence is unavailable.");
//     }
//   }

//   const activeJob = Boolean(job?.active);

//   const title = video?.title || "Video project";

//   const safeFilename = title.replace(
//     /[^a-zA-Z0-9_-]+/g,
//     "_"
//   );

//   return (
//     <main className="space-y-6 p-6 text-white">

//       <Link
//         to="/"
//         className="text-sm text-violet-400"
//       >
//         ← Dashboard
//       </Link>

//       <div className="flex flex-wrap
//         items-center justify-between gap-4">

//         <div>
//           <h1 className="text-2xl font-bold">
//             {title}
//           </h1>

//           <p className={`mt-2 text-sm ${
//             workerOnline
//               ? "text-emerald-400"
//               : "text-amber-400"
//           }`}>
//             {workerOnline
//               ? "● Local AI worker online"
//               : "● Local AI worker offline"}
//           </p>
//         </div>

//         <button
//           onClick={startWorkflow}
//           disabled={starting || activeJob || !video}
//           className="rounded-xl bg-violet-600
//             px-6 py-3 font-semibold
//             disabled:opacity-50"
//         >
//           {starting
//             ? "Creating job..."
//             : activeJob
//               ? "Processing..."
//               : "Generate Screenplay"}
//         </button>
//       </div>

//       {error && (
//         <div className="rounded-xl bg-red-500/10
//           p-4 text-red-400">
//           {error}
//         </div>
//       )}

//       {!workerOnline && (
//         <div className="rounded-xl bg-amber-500/10
//           p-4 text-amber-400">
//           Start the local worker to process new jobs.
//           Existing results remain available.
//         </div>
//       )}

//       {videoUrl && (
//         <video
//           ref={videoRef}
//           src={videoUrl}
//           controls
//           className="max-h-[480px] w-full
//             rounded-2xl bg-black"
//         />
//       )}

//       <section className="rounded-2xl border
//         border-white/10 bg-[#161620] p-6">

//         <div className="flex justify-between">
//           <h2 className="text-xl font-semibold">
//             Processing workflow
//           </h2>

//           <span>{job?.progress || 0}%</span>
//         </div>

//         <div className="mt-4 h-2 overflow-hidden
//           rounded-full bg-white/10">

//           <div
//             className="h-full bg-violet-500
//               transition-all"
//             style={{
//               width: `${job?.progress || 0}%`
//             }}
//           />
//         </div>

//         <p className="my-4 text-sm text-gray-400">
//           {job?.message || "Ready to process"}
//         </p>

//         <div className="space-y-3">
//           {STAGES.map(([number, name], index) => {
//             const complete =
//               (job?.completed_stages || 0) > index;

//             const running =
//               job?.current_stage === number &&
//               job?.status === "running";

//             return (
//               <div
//                 key={number}
//                 className="flex items-center
//                   justify-between rounded-xl
//                   bg-white/5 p-4"
//               >
//                 <div>
//                   <p className="text-xs text-gray-400">
//                     Stage {number}
//                   </p>

//                   <p className="font-medium">
//                     {name}
//                   </p>
//                 </div>

//                 {complete ? (
//                   <button
//                     onClick={() =>
//                       loadEvidence(number)
//                     }
//                     className="text-sm text-emerald-400"
//                   >
//                     Completed · View
//                   </button>
//                 ) : (
//                   <span className={
//                     running
//                       ? "text-violet-400"
//                       : "text-gray-500"
//                   }>
//                     {running ? "Running" : "Pending"}
//                   </span>
//                 )}
//               </div>
//             );
//           })}
//         </div>
//       </section>

//       {(job?.completed_stages || 0) >= 1 && (
//         <FrameGallery
//           key={job?.job_id}
//           videoId={videoId}
//         />
//       )}

//       {evidence && (
//         <section className="rounded-2xl border
//           border-white/10 bg-[#161620] p-6">

//           <div className="flex justify-between">
//             <h2 className="text-xl font-semibold">
//               Stage {selectedStage} evidence
//             </h2>

//             <button
//               onClick={() => setEvidence(null)}
//               className="text-gray-400"
//             >
//               Close
//             </button>
//           </div>

//           <pre className="mt-4 max-h-96 overflow-auto
//             whitespace-pre-wrap text-xs text-gray-300">

//             {JSON.stringify(evidence, null, 2)}
//           </pre>
//         </section>
//       )}

//       {draft && (
//         <section className="rounded-2xl border
//           border-white/10 bg-[#161620] p-6">

//           <h2 className="text-xl font-semibold">
//             Screenplay editor
//           </h2>

//           <p className="mt-2 text-sm text-gray-400">
//             AI-generated draft. Review the original
//             video before accepting the screenplay.
//             Edits in this editor are local until downloaded.
//           </p>

//           <textarea
//             value={draft}
//             onChange={(event) =>
//               setDraft(event.target.value)
//             }
//             className="mt-5 min-h-[600px]
//               w-full rounded-xl bg-[#faf8f3]
//               p-8 font-mono text-sm text-black"
//           />

//           <div className="mt-4 flex flex-wrap gap-3">
//             <button
//               onClick={() =>
//                 downloadFile(
//                   draft,
//                   `${safeFilename}.txt`,
//                   "text/plain"
//                 )
//               }
//               className="rounded-lg bg-violet-600
//                 px-5 py-3"
//             >
//               Download TXT
//             </button>

//             <button
//               onClick={() =>
//                 downloadFile(
//                   JSON.stringify(screenplayData, null, 2),
//                   `${safeFilename}.json`,
//                   "application/json"
//                 )
//               }
//               className="rounded-lg bg-white/10
//                 px-5 py-3"
//             >
//               Download original JSON
//             </button>

//             <button
//               onClick={() => window.print()}
//               className="rounded-lg bg-white/10
//                 px-5 py-3"
//             >
//               Save as PDF
//             </button>
//           </div>

//           <pre className="screenplay-print hidden">
//             {draft}
//           </pre>
//         </section>
//       )}

//       <style>{`
//         @media print {
//           body * {
//             visibility: hidden;
//           }

//           .screenplay-print,
//           .screenplay-print * {
//             visibility: visible;
//           }

//           .screenplay-print {
//             display: block !important;
//             position: absolute;
//             left: 0;
//             top: 0;
//             width: 100%;
//             white-space: pre-wrap;
//             color: black;
//             background: white;
//             font-family: monospace;
//             font-size: 12pt;
//           }
//         }
//       `}</style>
//     </main>
//   );
// }


import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";

import {
  Download,
  Film,
  Clock,
  HardDrive,
  Monitor,
  AudioLines,
  CheckCircle,
  AlertCircle,
  Loader2,
  FileText,
} from "lucide-react";

import api from "../services/api";

import {
  getAuthenticatedBlob,
} from "../services/authSession";

import {
  formatFileSize,
  formatDuration,
  formatDate,
} from "../utils/formatters.js";


// =========================================
// WORKFLOW STAGES
// =========================================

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


// =========================================
// ERROR HANDLING
// =========================================

function getRequestError(error, fallback) {
  const data = error.response?.data;

  if (typeof data?.message === "string") {
    return data.message;
  }

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  if (error.response?.status === 429) {
    return "Processing limit reached. Please try again later.";
  }

  if (error.response?.status === 409) {
    return "Another workflow may be active or require recovery.";
  }

  return error.message === "Network Error"
    ? "Unable to connect to the backend."
    : fallback;
}


// =========================================
// DOWNLOAD HELPERS
// =========================================

function downloadURL(url, filename) {
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();

  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}


function downloadFile(content, filename, type) {
  const blob = new Blob([content], {
    type,
  });

  const url = URL.createObjectURL(blob);

  downloadURL(url, filename);
}


// =========================================
// FIND SCREENPLAY TEXT
// =========================================

function findScreenplayText(data) {
  if (!data || typeof data !== "object") {
    return "";
  }

  if (typeof data.screenplay_text === "string") {
    return data.screenplay_text;
  }

  for (const value of Object.values(data)) {
    const text = findScreenplayText(value);

    if (text) {
      return text;
    }
  }

  return "";
}


// =========================================
// VIDEO INFORMATION ROW
// =========================================

function InfoRow({
  icon: Icon,
  label,
  value,
}) {
  return (
    <div
      className="
        flex items-center gap-3
        border-b border-white/5 py-3
      "
    >
      <Icon
        size={17}
        className="shrink-0 text-violet-400"
      />

      <span className="flex-1 text-sm text-zinc-400">
        {label}
      </span>

      <span
        className="
          break-words text-right
          text-sm font-medium text-white
        "
      >
        {value}
      </span>
    </div>
  );
}


// =========================================
// VIDEO INFORMATION PANEL
// =========================================

function VideoInformation({
  video,
  hasFile,
  downloading,
  onDownload,
}) {
  return (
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
          value={video.total_frames ?? "Unknown"}
        />

        <InfoRow
          icon={Film}
          label="Video codec"
          value={video.video_codec || "Unknown"}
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

      {hasFile && (
        <div
          className="
            rounded-xl border border-white/10
            bg-[#181821] p-4
          "
        >
          <button
            type="button"
            onClick={onDownload}
            disabled={downloading}
            className="
              flex w-full items-center
              justify-center gap-2
              rounded-xl bg-violet-600
              px-4 py-3 font-semibold
              text-white hover:bg-violet-500
              disabled:opacity-50
            "
          >
            {downloading ? (
              <Loader2
                size={17}
                className="animate-spin"
              />
            ) : (
              <Download size={17} />
            )}

            {downloading
              ? "Downloading..."
              : "Download original"}
          </button>
        </div>
      )}

    </aside>
  );
}


// =========================================
// EXTRACTED FRAME GALLERY
// =========================================

function FrameGallery({ videoId }) {
  const [frames, setFrames] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const urls = [];

    const controller = new AbortController();

    async function loadFrames() {
      setLoading(true);

      try {
        const response = await api.get(
          `/hybrid/${videoId}/frames`,
          {
            signal: controller.signal,
          }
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

            return {
              ...frame,
              url,
            };
          })
        );

        if (active) {
          setFrames(
            items
              .filter(
                (item) =>
                  item.status === "fulfilled" &&
                  item.value
              )
              .map((item) => item.value)
          );
        }
      } catch (err) {
        if (active) {
          setError(
            getRequestError(
              err,
              "Unable to retrieve extracted frames."
            )
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadFrames();

    return () => {
      active = false;

      controller.abort();

      urls.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [videoId]);

  return (
    <section
      className="
        rounded-2xl border border-white/10
        bg-[#161620] p-6
      "
    >
      <h2 className="mb-4 text-xl font-semibold">
        Extracted frames
      </h2>

      {loading && (
        <p className="text-sm text-gray-400">
          Loading extracted frames...
        </p>
      )}

      {error && (
        <p className="text-sm text-red-400">
          {error}
        </p>
      )}

      {!loading && !error && !frames.length && (
        <p className="text-sm text-gray-400">
          No extracted frames are available.
        </p>
      )}

      <div
        className="
          grid grid-cols-2 gap-3
          md:grid-cols-4 lg:grid-cols-6
        "
      >
        {frames.map((frame) => (
          <div key={frame.frame_id}>

            <img
              src={frame.url}
              alt={`Frame at ${frame.timestamp} seconds`}
              loading="lazy"
              className="
                aspect-video w-full
                rounded-lg bg-black
                object-contain
              "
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


// =========================================
// MAIN VIDEO DETAILS PAGE
// =========================================

export default function VideoDetailsPage() {
  const { videoId } = useParams();

  // ---------------------------------------
  // Video states
  // ---------------------------------------

  const [video, setVideo] = useState(null);

  const [videoUrl, setVideoUrl] = useState("");

  const [loading, setLoading] = useState(true);

  const [mediaLoading, setMediaLoading] =
    useState(true);

  const [downloading, setDownloading] =
    useState(false);

  const [playbackError, setPlaybackError] =
    useState("");

  const [videoError, setVideoError] =
    useState("");

  // ---------------------------------------
  // Workflow states
  // ---------------------------------------

  const [job, setJob] = useState(null);

  const [workerOnline, setWorkerOnline] =
    useState(null);

  const [starting, setStarting] = useState(false);

  const [error, setError] = useState("");

  const [statusError, setStatusError] =
    useState("");

  // ---------------------------------------
  // Screenplay states
  // ---------------------------------------

  const [draft, setDraft] = useState("");

  const [screenplayData, setScreenplayData] =
    useState(null);

  const [screenplayLoading, setScreenplayLoading] =
    useState(false);

  // ---------------------------------------
  // Evidence states
  // ---------------------------------------

  const [evidence, setEvidence] = useState(null);

  const [selectedStage, setSelectedStage] =
    useState(null);

  const [evidenceLoading, setEvidenceLoading] =
    useState(false);


  // =======================================
  // LOAD VIDEO AND AUTHENTICATED STREAM
  // =======================================

  useEffect(() => {
    let active = true;

    let mediaUrl = "";

    const controller = new AbortController();

    setLoading(true);
    setMediaLoading(true);
    setVideoError("");
    setPlaybackError("");
    setVideoUrl("");
    setVideo(null);

    async function loadVideo() {
      let videoData;

      try {
        const response = await api.get(
          `/videos/${videoId}`,
          {
            signal: controller.signal,
          }
        );

        if (!active) {
          return;
        }

        videoData = response.data.data;

        setVideo(videoData);

        setLoading(false);

      } catch (err) {
        if (active) {
          setVideoError(
            getRequestError(
              err,
              "Unable to load the video project."
            )
          );

          setLoading(false);

          setMediaLoading(false);
        }

        return;
      }

      // Metadata-only projects do not have
      // a playable uploaded file.

      if (!videoData?.metadata_verified) {
        setMediaLoading(false);

        return;
      }

      try {
        mediaUrl = await getAuthenticatedBlob(
          `/videos/${videoId}/stream`,
          controller.signal
        );

        if (active) {
          setVideoUrl(mediaUrl);
        } else {
          URL.revokeObjectURL(mediaUrl);
        }

      } catch (err) {
        if (active) {
          setPlaybackError(
            getRequestError(
              err,
              "Unable to load the video preview."
            )
          );
        }
      } finally {
        if (active) {
          setMediaLoading(false);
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


  // =======================================
  // POLL HYBRID WORKFLOW STATUS
  // =======================================

  useEffect(() => {
    let active = true;

    let timer;

    const controller = new AbortController();

    async function refreshStatus() {
      try {
        const response = await api.get(
          `/hybrid/${videoId}/status`,
          {
            signal: controller.signal,
          }
        );

        if (active) {
          setJob(
            response.data.data.job
          );

          setWorkerOnline(
            response.data.data.worker_online
          );

          setStatusError("");
        }

      } catch (err) {
        if (active) {
          setWorkerOnline(null);

          setStatusError(
            getRequestError(
              err,
              "Unable to retrieve workflow status."
            )
          );
        }
      } finally {
        if (active) {
          timer = setTimeout(
            refreshStatus,
            5000
          );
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


  // =======================================
  // SCREENPLAY AVAILABLE AFTER STAGE 11
  // =======================================

  const screenplayAvailable =
    (job?.completed_stages || 0) >= 7;

  const jobId = job?.job_id;

  useEffect(() => {
    if (!jobId || !screenplayAvailable) {
      return;
    }

    let active = true;

    const controller = new AbortController();

    async function loadScreenplay() {
      setScreenplayLoading(true);

      try {
        const response = await api.get(
          `/hybrid/${videoId}/jobs/${jobId}/results/11`,
          {
            signal: controller.signal,
          }
        );

        if (!active) {
          return;
        }

        const data = response.data.data.data;

        setScreenplayData(data);

        setDraft(
          findScreenplayText(data)
        );

      } catch (err) {
        if (active) {
          setError(
            getRequestError(
              err,
              "Screenplay result could not be loaded."
            )
          );
        }
      } finally {
        if (active) {
          setScreenplayLoading(false);
        }
      }
    }

    loadScreenplay();

    return () => {
      active = false;

      controller.abort();
    };
  }, [
    videoId,
    jobId,
    screenplayAvailable,
  ]);


  // =======================================
  // START COMPLETE HYBRID WORKFLOW
  // =======================================

  async function startWorkflow() {
    if (starting || job?.active) {
      return;
    }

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

      setError("");

    } catch (err) {
      setError(
        getRequestError(
          err,
          "Unable to start screenplay generation."
        )
      );
    } finally {
      setStarting(false);
    }
  }


  // =======================================
  // DOWNLOAD ORIGINAL VIDEO
  // =======================================

  async function handleDownloadOriginal() {
    if (downloading) {
      return;
    }

    setDownloading(true);

    setError("");

    try {
      const url = await getAuthenticatedBlob(
        `/videos/${videoId}/download`
      );

      downloadURL(
        url,
        video?.original_filename || "video.mp4"
      );

    } catch (err) {
      setError(
        getRequestError(
          err,
          "Unable to download the original video."
        )
      );
    } finally {
      setDownloading(false);
    }
  }


  // =======================================
  // RETRIEVE STAGE EVIDENCE
  // =======================================

  async function loadEvidence(stage) {
    if (!job?.job_id || evidenceLoading) {
      return;
    }

    setEvidenceLoading(true);

    setSelectedStage(stage);

    setEvidence(null);

    setError("");

    try {
      const response = await api.get(
        `/hybrid/${videoId}/jobs/${job.job_id}/results/${stage}`
      );

      setEvidence(
        response.data.data
      );

    } catch (err) {
      setError(
        getRequestError(
          err,
          "Stage evidence is unavailable."
        )
      );
    } finally {
      setEvidenceLoading(false);
    }
  }


  // =======================================
  // DERIVED STATE
  // =======================================

  const activeJob = Boolean(job?.active);

  const hasFile = Boolean(
    video?.metadata_verified
  );

  const completedStages =
    job?.completed_stages || 0;

  const progress = Math.max(
    0,
    Math.min(100, job?.progress || 0)
  );

  const needsRecovery =
    job?.status === "recovery_required" ||
    Boolean(job?.worker_contact_lost);

  const workflowFailed =
    job?.status === "failed" ||
    needsRecovery;

  const title = video?.title || "Video project";

  const safeFilename =
    title.replace(
      /[^a-zA-Z0-9_-]+/g,
      "_"
    ) || "screenplay";


  // =======================================
  // LOADING STATE
  // =======================================

  if (loading) {
    return (
      <div className="sv-page-state">

        <Loader2
          size={30}
          className="mx-auto animate-spin text-violet-400"
        />

        <p className="mt-3">
          Loading video project...
        </p>

      </div>
    );
  }


  // =======================================
  // MISSING VIDEO
  // =======================================

  if (!video) {
    return (
      <div className="sv-page-state sv-error-state">

        <AlertCircle
          size={35}
          className="mx-auto text-red-400"
        />

        <h3 className="mt-3">
          {videoError || "Video not found"}
        </h3>

        <Link
          to="/projects"
          className="sv-button sv-button-secondary"
        >
          Back to projects
        </Link>

      </div>
    );
  }


  // =======================================
  // MAIN PAGE
  // =======================================

  return (
    <section className="sv-page space-y-6 text-white">

      {/* =================================
          PROJECT HEADER
      ================================= */}

      <div
        className="
          flex flex-wrap items-start
          justify-between gap-4
        "
      >
        <div className="min-w-0 flex-1">

          <h1 className="break-words text-2xl font-bold">
            {title}
          </h1>

          <p className="mt-2 break-all text-sm text-gray-400">
            {video.original_filename}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3">

            <span
              className="
                inline-flex items-center gap-2
                rounded-lg bg-violet-500/10
                px-3 py-1.5 text-sm
                capitalize text-violet-300
              "
            >
              <CheckCircle size={15} />

              {video.status}
            </span>

            <p
              className={`text-sm ${
                workerOnline === true
                  ? "text-emerald-400"
                  : "text-amber-400"
              }`}
            >
              {workerOnline === true
                ? "● Local AI worker online"
                : workerOnline === false
                  ? "● Local AI worker offline"
                  : "● Worker status unavailable"}
            </p>

          </div>
        </div>

        <button
          type="button"
          onClick={startWorkflow}
          disabled={
            starting ||
            activeJob ||
            !hasFile ||
            needsRecovery
          }
          className="
            flex items-center justify-center
            gap-2 rounded-xl bg-violet-600
            px-6 py-3 font-semibold
            hover:bg-violet-500
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
        >
          {starting || activeJob ? (
            <Loader2
              size={18}
              className={
                needsRecovery
                  ? ""
                  : "animate-spin"
              }
            />
          ) : (
            <FileText size={18} />
          )}

          {needsRecovery
            ? "Recovery required"
            : starting
              ? "Creating job..."
              : activeJob
                ? "Processing..."
                : "Generate Screenplay"}
        </button>

      </div>


      {/* =================================
          ERROR MESSAGES
      ================================= */}

      {error && (
        <div
          role="alert"
          className="
            flex items-start gap-3
            rounded-xl border border-red-500/20
            bg-red-500/10 p-4 text-red-400
          "
        >
          <AlertCircle
            size={19}
            className="shrink-0"
          />

          {error}
        </div>
      )}

      {statusError && (
        <div
          role="alert"
          className="
            rounded-xl border border-red-500/20
            bg-red-500/10 p-4 text-red-400
          "
        >
          {statusError}
        </div>
      )}

      {workerOnline === false && (
        <div
          className="
            rounded-xl border border-amber-500/20
            bg-amber-500/10 p-4
            text-amber-400
          "
        >
          Start the local worker to process new jobs.
          Existing results remain available.
        </div>
      )}

      {needsRecovery && (
        <div
          className="
            rounded-xl border border-amber-500/20
            bg-amber-500/10 p-4
            text-amber-400
          "
        >
          The workflow requires recovery.

          Check the local worker logs and recover
          the interrupted job before starting another
          screenplay generation.
        </div>
      )}


      {/* =================================
          VIDEO PLAYER AND METADATA
      ================================= */}

      <div
        className="
          grid gap-6
          xl:grid-cols-[minmax(0,1fr)_300px]
        "
      >
        {/* Video player */}

        <div className="min-w-0 space-y-3">

          <div
            className="
              overflow-hidden rounded-2xl
              border border-white/10
              bg-black
            "
          >
            {!hasFile ? (
              <div
                className="
                  flex aspect-video flex-col
                  items-center justify-center
                  gap-3 text-zinc-500
                "
              >
                <Film size={45} />

                <p>Metadata-only project</p>
              </div>
            ) : mediaLoading ? (
              <div
                className="
                  flex aspect-video flex-col
                  items-center justify-center
                  gap-3 text-zinc-400
                "
              >
                <Loader2
                  size={35}
                  className="animate-spin text-violet-400"
                />

                <p>Loading video preview...</p>
              </div>
            ) : videoUrl ? (
              <video
                key={videoId}
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                onError={() =>
                  setPlaybackError(
                    "Video playback is unavailable. " +
                    "The browser may not support " +
                    "this video codec."
                  )
                }
                className="
                  aspect-video w-full
                  bg-black object-contain
                "
              />
            ) : (
              <div
                className="
                  flex aspect-video flex-col
                  items-center justify-center
                  gap-3 text-zinc-400
                "
              >
                <Film size={45} />

                <p>Video preview unavailable</p>
              </div>
            )}

          </div>

          {playbackError && (
            <div
              className="
                rounded-xl border
                border-amber-500/20
                bg-amber-500/10
                p-4 text-amber-400
              "
            >
              {playbackError}
            </div>
          )}

        </div>

        {/* Video information sidebar */}

        <VideoInformation
          video={video}
          hasFile={hasFile}
          downloading={downloading}
          onDownload={handleDownloadOriginal}
        />

      </div>


      {/* =================================
          HYBRID PROCESSING WORKFLOW
      ================================= */}

      {hasFile && (
        <section
          className="
            rounded-2xl border border-white/10
            bg-[#161620] p-6
          "
        >
          <div
            className="
              flex items-center
              justify-between gap-3
            "
          >
            <h2 className="text-xl font-semibold">
              Processing workflow
            </h2>

            <span className="font-semibold text-violet-400">
              {progress}%
            </span>
          </div>

          {/* Progress bar */}

          <div
            className="
              mt-4 h-2.5 overflow-hidden
              rounded-full bg-white/10
            "
          >
            <div
              className={`h-full transition-all ${
                workflowFailed
                  ? "bg-red-500"
                  : "bg-violet-500"
              }`}
              style={{
                width: `${progress}%`,
              }}
            />
          </div>

          <div
            className="
              my-4 flex flex-wrap
              items-center justify-between gap-2
            "
          >
            <p className="text-sm text-gray-400">
              {job?.message || "Ready to process"}
            </p>

            <span className="text-xs text-gray-400">
              {completedStages} of 8 stages completed
            </span>
          </div>

          {/* Stage list */}

          <div className="space-y-3">

            {STAGES.map(([number, name], index) => {
              const complete =
                completedStages > index;

              const running =
                job?.current_stage === number &&
                job?.status === "running";

              const failed =
                job?.current_stage === number &&
                workflowFailed;

              return (
                <div
                  key={number}
                  className="
                    flex flex-wrap items-center
                    justify-between gap-3
                    rounded-xl bg-white/5 p-4
                  "
                >
                  <div className="flex items-center gap-3">

                    <div
                      className={`
                        flex h-10 w-10 items-center
                        justify-center rounded-xl
                        ${
                          complete
                            ? "bg-emerald-500/10 text-emerald-400"
                            : failed
                              ? "bg-red-500/10 text-red-400"
                              : "bg-violet-500/10 text-violet-400"
                        }
                      `}
                    >
                      {complete ? (
                        <CheckCircle size={20} />
                      ) : failed ? (
                        <AlertCircle size={20} />
                      ) : running ? (
                        <Loader2
                          size={20}
                          className="animate-spin"
                        />
                      ) : (
                        <Film size={19} />
                      )}
                    </div>

                    <div>
                      <p className="text-xs text-gray-400">
                        Stage {number}
                      </p>

                      <p className="font-medium">
                        {name}
                      </p>
                    </div>

                  </div>

                  {complete ? (
                    <button
                      type="button"
                      onClick={() =>
                        loadEvidence(number)
                      }
                      disabled={evidenceLoading}
                      className="
                        text-sm text-emerald-400
                        hover:text-emerald-300
                        disabled:opacity-50
                      "
                    >
                      Completed · View
                    </button>
                  ) : (
                    <span
                      className={`text-sm ${
                        failed
                          ? "text-red-400"
                          : running
                            ? "text-violet-400"
                            : "text-gray-500"
                      }`}
                    >
                      {failed
                        ? "Failed"
                        : running
                          ? "Running"
                          : "Pending"}
                    </span>
                  )}

                </div>
              );
            })}

          </div>

        </section>
      )}


      {/* =================================
          EXTRACTED FRAMES
      ================================= */}

      {completedStages >= 1 && (
        <FrameGallery
          key={job?.job_id}
          videoId={videoId}
        />
      )}


      {/* =================================
          STAGE EVIDENCE
      ================================= */}

      {evidenceLoading && (
        <div
          className="
            flex items-center gap-3
            rounded-xl bg-white/5 p-4
            text-gray-400
          "
        >
          <Loader2
            size={18}
            className="animate-spin"
          />

          Loading stage evidence...
        </div>
      )}

      {evidence && (
        <section
          className="
            rounded-2xl border border-white/10
            bg-[#161620] p-6
          "
        >
          <div
            className="
              flex items-center
              justify-between gap-3
            "
          >
            <h2 className="text-xl font-semibold">
              Stage {selectedStage} evidence
            </h2>

            <button
              type="button"
              onClick={() => {
                setEvidence(null);

                setSelectedStage(null);
              }}
              className="
                text-sm text-gray-400
                hover:text-white
              "
            >
              Close
            </button>
          </div>

          <pre
            className="
              mt-4 max-h-96 overflow-auto
              whitespace-pre-wrap break-words
              rounded-xl bg-black/20 p-4
              text-xs text-gray-300
            "
          >
            {JSON.stringify(evidence, null, 2)}
          </pre>

        </section>
      )}


      {/* =================================
          SCREENPLAY LOADING
      ================================= */}

      {screenplayLoading && (
        <div
          className="
            flex items-center gap-3
            rounded-xl bg-white/5 p-4
            text-gray-400
          "
        >
          <Loader2
            size={18}
            className="animate-spin"
          />

          Loading generated screenplay...
        </div>
      )}


      {/* =================================
          SCREENPLAY EDITOR
      ================================= */}

      {screenplayData !== null && (
        <section
          className="
            rounded-2xl border border-white/10
            bg-[#161620] p-6
          "
        >
          <div className="flex items-center gap-3">

            <FileText
              size={23}
              className="text-violet-400"
            />

            <h2 className="text-xl font-semibold">
              Screenplay editor
            </h2>

          </div>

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
            placeholder="Generated screenplay will appear here..."
            spellCheck={false}
            className="
              mt-5 min-h-[600px] w-full
              resize-y rounded-xl
              bg-[#faf8f3] p-8
              font-mono text-sm
              leading-relaxed text-black
              outline-none
            "
          />

          {/* Export buttons */}

          <div className="mt-4 flex flex-wrap gap-3">

            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() =>
                downloadFile(
                  draft,
                  `${safeFilename}.txt`,
                  "text/plain;charset=utf-8"
                )
              }
              className="
                flex items-center gap-2
                rounded-lg bg-violet-600
                px-5 py-3
                hover:bg-violet-500
                disabled:opacity-50
              "
            >
              <Download size={17} />

              Download TXT
            </button>

            <button
              type="button"
              onClick={() =>
                downloadFile(
                  JSON.stringify(
                    screenplayData,
                    null,
                    2
                  ),
                  `${safeFilename}.json`,
                  "application/json"
                )
              }
              className="
                rounded-lg bg-white/10
                px-5 py-3 hover:bg-white/15
              "
            >
              Download original JSON
            </button>

            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() =>
                window.print()
              }
              className="
                rounded-lg bg-white/10
                px-5 py-3 hover:bg-white/15
                disabled:opacity-50
              "
            >
              Save as PDF
            </button>

          </div>

          <pre className="screenplay-print hidden">
            {draft}
          </pre>

        </section>
      )}


      {/* =================================
          PRINT STYLES
      ================================= */}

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
            overflow-wrap: break-word;
            color: black;
            background: white;
            font-family: monospace;
            font-size: 12pt;
            line-height: 1.6;
          }
        }
      `}</style>

    </section>
  );
}