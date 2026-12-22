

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


// import {
//   useEffect,
//   useRef,
//   useState,
// } from "react";

// import {
//   Link,
//   useParams,
// } from "react-router-dom";

// import {
//   Download,
//   Film,
//   Clock,
//   HardDrive,
//   Monitor,
//   AudioLines,
//   CheckCircle,
//   AlertCircle,
//   Loader2,
//   FileText,
// } from "lucide-react";

// import api from "../services/api";

// import {
//   getAuthenticatedBlob,
// } from "../services/authSession";

// import {
//   formatFileSize,
//   formatDuration,
//   formatDate,
// } from "../utils/formatters.js";

// import {
//   assertBrowserResultSize,
//   browserStageEvidence,
//   getBrowserVideoFile,
//   restoreBrowserFrames,
//   runBrowserWorkflow,
// } from "../services/browserWorkflowService.js";
// // =========================================
// // WORKFLOW STAGES
// // =========================================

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


// // =========================================
// // ERROR HANDLING
// // =========================================

// function getRequestError(error, fallback) {

//   const status =
//     error?.status ??
//     error?.response?.status;

//   if (status === 429) {

//     return (
//       "Daily guest limit reached. " +
//       "Download local results or try saving tomorrow."
//     );

//   }

//   if (status === 401) {

//     return (
//       "Session expired. Download your current " +
//       "results before leaving this page."
//     );

//   }

//   if (status === 413) {

//     return (
//       "The browser result exceeds " +
//       "the server storage limit."
//     );

//   }

//   for (const candidate of [

//     error?.response?.data?.message,

//     error?.response?.data?.detail,

//     error?.message,

//   ]) {

//     if (
//       typeof candidate === "string" &&
//       candidate
//     ) {

//       return candidate;

//     }

//   }

//   return fallback;

// }

// // =========================================
// // DOWNLOAD HELPERS
// // =========================================

// function downloadURL(url, filename) {
//   const link = document.createElement("a");

//   link.href = url;
//   link.download = filename;

//   document.body.appendChild(link);

//   link.click();

//   link.remove();

//   setTimeout(() => {
//     URL.revokeObjectURL(url);
//   }, 1000);
// }


// function downloadFile(content, filename, type) {
//   const blob = new Blob([content], {
//     type,
//   });

//   const url = URL.createObjectURL(blob);

//   downloadURL(url, filename);
// }


// // =========================================
// // FIND SCREENPLAY TEXT
// // =========================================

// function findScreenplayText(data) {
//   if (!data || typeof data !== "object") {
//     return "";
//   }

//   if (typeof data.screenplay_text === "string") {
//     return data.screenplay_text;
//   }

//   for (const value of Object.values(data)) {
//     const text = findScreenplayText(value);

//     if (text) {
//       return text;
//     }
//   }

//   return "";
// }


// // =========================================
// // VIDEO INFORMATION ROW
// // =========================================

// function InfoRow({
//   icon: Icon,
//   label,
//   value,
// }) {
//   return (
//     <div
//       className="
//         flex items-center gap-3
//         border-b border-white/5 py-3
//       "
//     >
//       <Icon
//         size={17}
//         className="shrink-0 text-violet-400"
//       />

//       <span className="flex-1 text-sm text-zinc-400">
//         {label}
//       </span>

//       <span
//         className="
//           break-words text-right
//           text-sm font-medium text-white
//         "
//       >
//         {value}
//       </span>
//     </div>
//   );
// }


// // =========================================
// // VIDEO INFORMATION PANEL
// // =========================================

// function VideoInformation({
//   video,
//   hasFile,
//   downloading,
//   onDownload,
// }) {
//   return (
//     <aside className="space-y-4">

//       <div
//         className="
//           rounded-2xl border
//           border-white/10
//           bg-[#181821] p-5
//         "
//       >
//         <h2 className="mb-3 text-lg font-semibold">
//           Video information
//         </h2>

//         <InfoRow
//           icon={Clock}
//           label="Duration"
//           value={formatDuration(
//             video.duration_seconds
//           )}
//         />

//         <InfoRow
//           icon={HardDrive}
//           label="File size"
//           value={formatFileSize(
//             video.file_size_bytes
//           )}
//         />

//         <InfoRow
//           icon={Monitor}
//           label="Resolution"
//           value={
//             video.width && video.height
//               ? `${video.width} × ${video.height}`
//               : "Unknown"
//           }
//         />

//         <InfoRow
//           icon={Film}
//           label="Frame rate"
//           value={
//             Number.isFinite(video.fps)
//               ? `${video.fps.toFixed(2)} FPS`
//               : "Unknown"
//           }
//         />

//         <InfoRow
//           icon={Film}
//           label="Original frames"
//           value={video.total_frames ?? "Unknown"}
//         />

//         <InfoRow
//           icon={Film}
//           label="Video codec"
//           value={video.video_codec || "Unknown"}
//         />

//         <InfoRow
//           icon={AudioLines}
//           label="Audio"
//           value={
//             video.has_audio
//               ? video.audio_codec || "Available"
//               : "Not available"
//           }
//         />

//         <p className="mt-4 text-xs text-zinc-400">
//           Created: {formatDate(video.created_at)}
//         </p>
//       </div>

//       {hasFile && (
//         <div
//           className="
//             rounded-xl border border-white/10
//             bg-[#181821] p-4
//           "
//         >
//           <button
//             type="button"
//             onClick={onDownload}
//             disabled={downloading}
//             className="
//               flex w-full items-center
//               justify-center gap-2
//               rounded-xl bg-violet-600
//               px-4 py-3 font-semibold
//               text-white hover:bg-violet-500
//               disabled:opacity-50
//             "
//           >
//             {downloading ? (
//               <Loader2
//                 size={17}
//                 className="animate-spin"
//               />
//             ) : (
//               <Download size={17} />
//             )}

//             {downloading
//               ? "Downloading..."
//               : "Download original"}
//           </button>
//         </div>
//       )}

//     </aside>
//   );
// }


// // =========================================
// // EXTRACTED FRAME GALLERY
// // =========================================

// function FrameGallery({ videoId }) {
//   const [frames, setFrames] = useState([]);

//   const [loading, setLoading] = useState(true);

//   const [error, setError] = useState("");

//   useEffect(() => {
//     let active = true;

//     const urls = [];

//     const controller = new AbortController();

//     async function loadFrames() {
//       setLoading(true);

//       try {
//         const response = await api.get(
//           `/hybrid/${videoId}/frames`,
//           {
//             signal: controller.signal,
//           }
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

//             return {
//               ...frame,
//               url,
//             };
//           })
//         );

//         if (active) {
//           setFrames(
//             items
//               .filter(
//                 (item) =>
//                   item.status === "fulfilled" &&
//                   item.value
//               )
//               .map((item) => item.value)
//           );
//         }
//       } catch (err) {
//         if (active) {
//           setError(
//             getRequestError(
//               err,
//               "Unable to retrieve extracted frames."
//             )
//           );
//         }
//       } finally {
//         if (active) {
//           setLoading(false);
//         }
//       }
//     }

//     loadFrames();

//     return () => {
//       active = false;

//       controller.abort();

//       urls.forEach((url) => {
//         URL.revokeObjectURL(url);
//       });
//     };
//   }, [videoId]);

//   return (
//     <section
//       className="
//         rounded-2xl border border-white/10
//         bg-[#161620] p-6
//       "
//     >
//       <h2 className="mb-4 text-xl font-semibold">
//         Extracted frames
//       </h2>

//       {loading && (
//         <p className="text-sm text-gray-400">
//           Loading extracted frames...
//         </p>
//       )}

//       {error && (
//         <p className="text-sm text-red-400">
//           {error}
//         </p>
//       )}

//       {!loading && !error && !frames.length && (
//         <p className="text-sm text-gray-400">
//           No extracted frames are available.
//         </p>
//       )}

//       <div
//         className="
//           grid grid-cols-2 gap-3
//           md:grid-cols-4 lg:grid-cols-6
//         "
//       >
//         {frames.map((frame) => (
//           <div key={frame.frame_id}>

//             <img
//               src={frame.url}
//               alt={`Frame at ${frame.timestamp} seconds`}
//               loading="lazy"
//               className="
//                 aspect-video w-full
//                 rounded-lg bg-black
//                 object-contain
//               "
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


// // =========================================
// // MAIN VIDEO DETAILS PAGE
// // =========================================

// export default function VideoDetailsPage() {
//   const { videoId } = useParams();

//   // ---------------------------------------
//   // Video states
//   // ---------------------------------------

//   const [video, setVideo] = useState(null);

//   const [videoUrl, setVideoUrl] = useState("");

//   const [loading, setLoading] = useState(true);

//   const [mediaLoading, setMediaLoading] =
//     useState(true);

//   const [downloading, setDownloading] =
//     useState(false);

//   const [playbackError, setPlaybackError] =
//     useState("");

//   const [videoError, setVideoError] =
//     useState("");

//   // ---------------------------------------
//   // Workflow states
//   // ---------------------------------------

//   const [job, setJob] = useState(null);

//   const [workerOnline, setWorkerOnline] =
//     useState(null);

//   const [starting, setStarting] = useState(false);

//   const [error, setError] = useState("");

//   const [statusError, setStatusError] =
//     useState("");

//   // ---------------------------------------
//   // Screenplay states
//   // ---------------------------------------

//   const [draft, setDraft] = useState("");

//   const [screenplayData, setScreenplayData] =
//     useState(null);

//   const [screenplayLoading, setScreenplayLoading] =
//     useState(false);

//   // ---------------------------------------
//   // Evidence states
//   // ---------------------------------------

//   const [evidence, setEvidence] = useState(null);

//   const [selectedStage, setSelectedStage] =
//     useState(null);

//   const [evidenceLoading, setEvidenceLoading] =
//     useState(false);


//   // =======================================
//   // LOAD VIDEO AND AUTHENTICATED STREAM
//   // =======================================

//   useEffect(() => {
//     let active = true;

//     let mediaUrl = "";

//     const controller = new AbortController();

//     setLoading(true);
//     setMediaLoading(true);
//     setVideoError("");
//     setPlaybackError("");
//     setVideoUrl("");
//     setVideo(null);

//     async function loadVideo() {
//       let videoData;

//       try {
//         const response = await api.get(
//           `/videos/${videoId}`,
//           {
//             signal: controller.signal,
//           }
//         );

//         if (!active) {
//           return;
//         }

//         videoData = response.data.data;

//         setVideo(videoData);

//         setLoading(false);

//       } catch (err) {
//         if (active) {
//           setVideoError(
//             getRequestError(
//               err,
//               "Unable to load the video project."
//             )
//           );

//           setLoading(false);

//           setMediaLoading(false);
//         }

//         return;
//       }

//       // Metadata-only projects do not have
//       // a playable uploaded file.

//       if (!videoData?.metadata_verified) {
//         setMediaLoading(false);

//         return;
//       }

//       try {
//         mediaUrl = await getAuthenticatedBlob(
//           `/videos/${videoId}/stream`,
//           controller.signal
//         );

//         if (active) {
//           setVideoUrl(mediaUrl);
//         } else {
//           URL.revokeObjectURL(mediaUrl);
//         }

//       } catch (err) {
//         if (active) {
//           setPlaybackError(
//             getRequestError(
//               err,
//               "Unable to load the video preview."
//             )
//           );
//         }
//       } finally {
//         if (active) {
//           setMediaLoading(false);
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


//   // =======================================
//   // POLL HYBRID WORKFLOW STATUS
//   // =======================================

//   useEffect(() => {
//     let active = true;

//     let timer;

//     const controller = new AbortController();

//     async function refreshStatus() {
//       try {
//         const response = await api.get(
//           `/hybrid/${videoId}/status`,
//           {
//             signal: controller.signal,
//           }
//         );

//         if (active) {
//           setJob(
//             response.data.data.job
//           );

//           setWorkerOnline(
//             response.data.data.worker_online
//           );

//           setStatusError("");
//         }

//       } catch (err) {
//         if (active) {
//           setWorkerOnline(null);

//           setStatusError(
//             getRequestError(
//               err,
//               "Unable to retrieve workflow status."
//             )
//           );
//         }
//       } finally {
//         if (active) {
//           timer = setTimeout(
//             refreshStatus,
//             5000
//           );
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


//   // =======================================
//   // SCREENPLAY AVAILABLE AFTER STAGE 11
//   // =======================================

//   const screenplayAvailable =
//     (job?.completed_stages || 0) >= 7;

//   const jobId = job?.job_id;

//   useEffect(() => {
//     if (!jobId || !screenplayAvailable) {
//       return;
//     }

//     let active = true;

//     const controller = new AbortController();

//     async function loadScreenplay() {
//       setScreenplayLoading(true);

//       try {
//         const response = await api.get(
//           `/hybrid/${videoId}/jobs/${jobId}/results/11`,
//           {
//             signal: controller.signal,
//           }
//         );

//         if (!active) {
//           return;
//         }

//         const data = response.data.data.data;

//         setScreenplayData(data);

//         setDraft(
//           findScreenplayText(data)
//         );

//       } catch (err) {
//         if (active) {
//           setError(
//             getRequestError(
//               err,
//               "Screenplay result could not be loaded."
//             )
//           );
//         }
//       } finally {
//         if (active) {
//           setScreenplayLoading(false);
//         }
//       }
//     }

//     loadScreenplay();

//     return () => {
//       active = false;

//       controller.abort();
//     };
//   }, [
//     videoId,
//     jobId,
//     screenplayAvailable,
//   ]);


//   // =======================================
//   // START COMPLETE HYBRID WORKFLOW
//   // =======================================

//   async function startWorkflow() {
//     if (starting || job?.active) {
//       return;
//     }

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

//       setError("");

//     } catch (err) {
//       setError(
//         getRequestError(
//           err,
//           "Unable to start screenplay generation."
//         )
//       );
//     } finally {
//       setStarting(false);
//     }
//   }


//   // =======================================
//   // DOWNLOAD ORIGINAL VIDEO
//   // =======================================

//   async function handleDownloadOriginal() {
//     if (downloading) {
//       return;
//     }

//     setDownloading(true);

//     setError("");

//     try {
//       const url = await getAuthenticatedBlob(
//         `/videos/${videoId}/download`
//       );

//       downloadURL(
//         url,
//         video?.original_filename || "video.mp4"
//       );

//     } catch (err) {
//       setError(
//         getRequestError(
//           err,
//           "Unable to download the original video."
//         )
//       );
//     } finally {
//       setDownloading(false);
//     }
//   }


//   // =======================================
//   // RETRIEVE STAGE EVIDENCE
//   // =======================================

//   async function loadEvidence(stage) {
//     if (!job?.job_id || evidenceLoading) {
//       return;
//     }

//     setEvidenceLoading(true);

//     setSelectedStage(stage);

//     setEvidence(null);

//     setError("");

//     try {
//       const response = await api.get(
//         `/hybrid/${videoId}/jobs/${job.job_id}/results/${stage}`
//       );

//       setEvidence(
//         response.data.data
//       );

//     } catch (err) {
//       setError(
//         getRequestError(
//           err,
//           "Stage evidence is unavailable."
//         )
//       );
//     } finally {
//       setEvidenceLoading(false);
//     }
//   }


//   // =======================================
//   // DERIVED STATE
//   // =======================================

//   const activeJob = Boolean(job?.active);

//   const hasFile = Boolean(
//     video?.metadata_verified
//   );

//   const completedStages =
//     job?.completed_stages || 0;

//   const progress = Math.max(
//     0,
//     Math.min(100, job?.progress || 0)
//   );

//   const needsRecovery =
//     job?.status === "recovery_required" ||
//     Boolean(job?.worker_contact_lost);

//   const workflowFailed =
//     job?.status === "failed" ||
//     needsRecovery;

//   const title = video?.title || "Video project";

//   const safeFilename =
//     title.replace(
//       /[^a-zA-Z0-9_-]+/g,
//       "_"
//     ) || "screenplay";


//   // =======================================
//   // LOADING STATE
//   // =======================================

//   if (loading) {
//     return (
//       <div className="sv-page-state">

//         <Loader2
//           size={30}
//           className="mx-auto animate-spin text-violet-400"
//         />

//         <p className="mt-3">
//           Loading video project...
//         </p>

//       </div>
//     );
//   }


//   // =======================================
//   // MISSING VIDEO
//   // =======================================

//   if (!video) {
//     return (
//       <div className="sv-page-state sv-error-state">

//         <AlertCircle
//           size={35}
//           className="mx-auto text-red-400"
//         />

//         <h3 className="mt-3">
//           {videoError || "Video not found"}
//         </h3>

//         <Link
//           to="/projects"
//           className="sv-button sv-button-secondary"
//         >
//           Back to projects
//         </Link>

//       </div>
//     );
//   }


//   // =======================================
//   // MAIN PAGE
//   // =======================================

//   return (
//     <section className="sv-page space-y-6 text-white">

//       {/* =================================
//           PROJECT HEADER
//       ================================= */}

//       <div
//         className="
//           flex flex-wrap items-start
//           justify-between gap-4
//         "
//       >
//         <div className="min-w-0 flex-1">

//           <h1 className="break-words text-2xl font-bold">
//             {title}
//           </h1>

//           <p className="mt-2 break-all text-sm text-gray-400">
//             {video.original_filename}
//           </p>

//           <div className="mt-3 flex flex-wrap items-center gap-3">

//             <span
//               className="
//                 inline-flex items-center gap-2
//                 rounded-lg bg-violet-500/10
//                 px-3 py-1.5 text-sm
//                 capitalize text-violet-300
//               "
//             >
//               <CheckCircle size={15} />

//               {video.status}
//             </span>

//             <p
//               className={`text-sm ${
//                 workerOnline === true
//                   ? "text-emerald-400"
//                   : "text-amber-400"
//               }`}
//             >
//               {workerOnline === true
//                 ? "● Local AI worker online"
//                 : workerOnline === false
//                   ? "● Local AI worker offline"
//                   : "● Worker status unavailable"}
//             </p>

//           </div>
//         </div>

//         <button
//           type="button"
//           onClick={startWorkflow}
//           disabled={
//             starting ||
//             activeJob ||
//             !hasFile ||
//             needsRecovery
//           }
//           className="
//             flex items-center justify-center
//             gap-2 rounded-xl bg-violet-600
//             px-6 py-3 font-semibold
//             hover:bg-violet-500
//             disabled:cursor-not-allowed
//             disabled:opacity-50
//           "
//         >
//           {starting || activeJob ? (
//             <Loader2
//               size={18}
//               className={
//                 needsRecovery
//                   ? ""
//                   : "animate-spin"
//               }
//             />
//           ) : (
//             <FileText size={18} />
//           )}

//           {needsRecovery
//             ? "Recovery required"
//             : starting
//               ? "Creating job..."
//               : activeJob
//                 ? "Processing..."
//                 : "Generate Screenplay"}
//         </button>

//       </div>


//       {/* =================================
//           ERROR MESSAGES
//       ================================= */}

//       {error && (
//         <div
//           role="alert"
//           className="
//             flex items-start gap-3
//             rounded-xl border border-red-500/20
//             bg-red-500/10 p-4 text-red-400
//           "
//         >
//           <AlertCircle
//             size={19}
//             className="shrink-0"
//           />

//           {error}
//         </div>
//       )}

//       {statusError && (
//         <div
//           role="alert"
//           className="
//             rounded-xl border border-red-500/20
//             bg-red-500/10 p-4 text-red-400
//           "
//         >
//           {statusError}
//         </div>
//       )}

//       {workerOnline === false && (
//         <div
//           className="
//             rounded-xl border border-amber-500/20
//             bg-amber-500/10 p-4
//             text-amber-400
//           "
//         >
//           Start the local worker to process new jobs.
//           Existing results remain available.
//         </div>
//       )}

//       {needsRecovery && (
//         <div
//           className="
//             rounded-xl border border-amber-500/20
//             bg-amber-500/10 p-4
//             text-amber-400
//           "
//         >
//           The workflow requires recovery.

//           Check the local worker logs and recover
//           the interrupted job before starting another
//           screenplay generation.
//         </div>
//       )}


//       {/* =================================
//           VIDEO PLAYER AND METADATA
//       ================================= */}

//       <div
//         className="
//           grid gap-6
//           xl:grid-cols-[minmax(0,1fr)_300px]
//         "
//       >
//         {/* Video player */}

//         <div className="min-w-0 space-y-3">

//           <div
//             className="
//               overflow-hidden rounded-2xl
//               border border-white/10
//               bg-black
//             "
//           >
//             {!hasFile ? (
//               <div
//                 className="
//                   flex aspect-video flex-col
//                   items-center justify-center
//                   gap-3 text-zinc-500
//                 "
//               >
//                 <Film size={45} />

//                 <p>Metadata-only project</p>
//               </div>
//             ) : mediaLoading ? (
//               <div
//                 className="
//                   flex aspect-video flex-col
//                   items-center justify-center
//                   gap-3 text-zinc-400
//                 "
//               >
//                 <Loader2
//                   size={35}
//                   className="animate-spin text-violet-400"
//                 />

//                 <p>Loading video preview...</p>
//               </div>
//             ) : videoUrl ? (
//               <video
//                 key={videoId}
//                 src={videoUrl}
//                 controls
//                 playsInline
//                 preload="metadata"
//                 onError={() =>
//                   setPlaybackError(
//                     "Video playback is unavailable. " +
//                     "The browser may not support " +
//                     "this video codec."
//                   )
//                 }
//                 className="
//                   aspect-video w-full
//                   bg-black object-contain
//                 "
//               />
//             ) : (
//               <div
//                 className="
//                   flex aspect-video flex-col
//                   items-center justify-center
//                   gap-3 text-zinc-400
//                 "
//               >
//                 <Film size={45} />

//                 <p>Video preview unavailable</p>
//               </div>
//             )}

//           </div>

//           {playbackError && (
//             <div
//               className="
//                 rounded-xl border
//                 border-amber-500/20
//                 bg-amber-500/10
//                 p-4 text-amber-400
//               "
//             >
//               {playbackError}
//             </div>
//           )}

//         </div>

//         {/* Video information sidebar */}

//         <VideoInformation
//           video={video}
//           hasFile={hasFile}
//           downloading={downloading}
//           onDownload={handleDownloadOriginal}
//         />

//       </div>


//       {/* =================================
//           HYBRID PROCESSING WORKFLOW
//       ================================= */}

//       {hasFile && (
//         <section
//           className="
//             rounded-2xl border border-white/10
//             bg-[#161620] p-6
//           "
//         >
//           <div
//             className="
//               flex items-center
//               justify-between gap-3
//             "
//           >
//             <h2 className="text-xl font-semibold">
//               Processing workflow
//             </h2>

//             <span className="font-semibold text-violet-400">
//               {progress}%
//             </span>
//           </div>

//           {/* Progress bar */}

//           <div
//             className="
//               mt-4 h-2.5 overflow-hidden
//               rounded-full bg-white/10
//             "
//           >
//             <div
//               className={`h-full transition-all ${
//                 workflowFailed
//                   ? "bg-red-500"
//                   : "bg-violet-500"
//               }`}
//               style={{
//                 width: `${progress}%`,
//               }}
//             />
//           </div>

//           <div
//             className="
//               my-4 flex flex-wrap
//               items-center justify-between gap-2
//             "
//           >
//             <p className="text-sm text-gray-400">
//               {job?.message || "Ready to process"}
//             </p>

//             <span className="text-xs text-gray-400">
//               {completedStages} of 8 stages completed
//             </span>
//           </div>

//           {/* Stage list */}

//           <div className="space-y-3">

//             {STAGES.map(([number, name], index) => {
//               const complete =
//                 completedStages > index;

//               const running =
//                 job?.current_stage === number &&
//                 job?.status === "running";

//               const failed =
//                 job?.current_stage === number &&
//                 workflowFailed;

//               return (
//                 <div
//                   key={number}
//                   className="
//                     flex flex-wrap items-center
//                     justify-between gap-3
//                     rounded-xl bg-white/5 p-4
//                   "
//                 >
//                   <div className="flex items-center gap-3">

//                     <div
//                       className={`
//                         flex h-10 w-10 items-center
//                         justify-center rounded-xl
//                         ${
//                           complete
//                             ? "bg-emerald-500/10 text-emerald-400"
//                             : failed
//                               ? "bg-red-500/10 text-red-400"
//                               : "bg-violet-500/10 text-violet-400"
//                         }
//                       `}
//                     >
//                       {complete ? (
//                         <CheckCircle size={20} />
//                       ) : failed ? (
//                         <AlertCircle size={20} />
//                       ) : running ? (
//                         <Loader2
//                           size={20}
//                           className="animate-spin"
//                         />
//                       ) : (
//                         <Film size={19} />
//                       )}
//                     </div>

//                     <div>
//                       <p className="text-xs text-gray-400">
//                         Stage {number}
//                       </p>

//                       <p className="font-medium">
//                         {name}
//                       </p>
//                     </div>

//                   </div>

//                   {complete ? (
//                     <button
//                       type="button"
//                       onClick={() =>
//                         loadEvidence(number)
//                       }
//                       disabled={evidenceLoading}
//                       className="
//                         text-sm text-emerald-400
//                         hover:text-emerald-300
//                         disabled:opacity-50
//                       "
//                     >
//                       Completed · View
//                     </button>
//                   ) : (
//                     <span
//                       className={`text-sm ${
//                         failed
//                           ? "text-red-400"
//                           : running
//                             ? "text-violet-400"
//                             : "text-gray-500"
//                       }`}
//                     >
//                       {failed
//                         ? "Failed"
//                         : running
//                           ? "Running"
//                           : "Pending"}
//                     </span>
//                   )}

//                 </div>
//               );
//             })}

//           </div>

//         </section>
//       )}


//       {/* =================================
//           EXTRACTED FRAMES
//       ================================= */}

//       {completedStages >= 1 && (
//         <FrameGallery
//           key={job?.job_id}
//           videoId={videoId}
//         />
//       )}


//       {/* =================================
//           STAGE EVIDENCE
//       ================================= */}

//       {evidenceLoading && (
//         <div
//           className="
//             flex items-center gap-3
//             rounded-xl bg-white/5 p-4
//             text-gray-400
//           "
//         >
//           <Loader2
//             size={18}
//             className="animate-spin"
//           />

//           Loading stage evidence...
//         </div>
//       )}

//       {evidence && (
//         <section
//           className="
//             rounded-2xl border border-white/10
//             bg-[#161620] p-6
//           "
//         >
//           <div
//             className="
//               flex items-center
//               justify-between gap-3
//             "
//           >
//             <h2 className="text-xl font-semibold">
//               Stage {selectedStage} evidence
//             </h2>

//             <button
//               type="button"
//               onClick={() => {
//                 setEvidence(null);

//                 setSelectedStage(null);
//               }}
//               className="
//                 text-sm text-gray-400
//                 hover:text-white
//               "
//             >
//               Close
//             </button>
//           </div>

//           <pre
//             className="
//               mt-4 max-h-96 overflow-auto
//               whitespace-pre-wrap break-words
//               rounded-xl bg-black/20 p-4
//               text-xs text-gray-300
//             "
//           >
//             {JSON.stringify(evidence, null, 2)}
//           </pre>

//         </section>
//       )}


//       {/* =================================
//           SCREENPLAY LOADING
//       ================================= */}

//       {screenplayLoading && (
//         <div
//           className="
//             flex items-center gap-3
//             rounded-xl bg-white/5 p-4
//             text-gray-400
//           "
//         >
//           <Loader2
//             size={18}
//             className="animate-spin"
//           />

//           Loading generated screenplay...
//         </div>
//       )}


//       {/* =================================
//           SCREENPLAY EDITOR
//       ================================= */}

//       {screenplayData !== null && (
//         <section
//           className="
//             rounded-2xl border border-white/10
//             bg-[#161620] p-6
//           "
//         >
//           <div className="flex items-center gap-3">

//             <FileText
//               size={23}
//               className="text-violet-400"
//             />

//             <h2 className="text-xl font-semibold">
//               Screenplay editor
//             </h2>

//           </div>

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
//             placeholder="Generated screenplay will appear here..."
//             spellCheck={false}
//             className="
//               mt-5 min-h-[600px] w-full
//               resize-y rounded-xl
//               bg-[#faf8f3] p-8
//               font-mono text-sm
//               leading-relaxed text-black
//               outline-none
//             "
//           />

//           {/* Export buttons */}

//           <div className="mt-4 flex flex-wrap gap-3">

//             <button
//               type="button"
//               disabled={!draft.trim()}
//               onClick={() =>
//                 downloadFile(
//                   draft,
//                   `${safeFilename}.txt`,
//                   "text/plain;charset=utf-8"
//                 )
//               }
//               className="
//                 flex items-center gap-2
//                 rounded-lg bg-violet-600
//                 px-5 py-3
//                 hover:bg-violet-500
//                 disabled:opacity-50
//               "
//             >
//               <Download size={17} />

//               Download TXT
//             </button>

//             <button
//               type="button"
//               onClick={() =>
//                 downloadFile(
//                   JSON.stringify(
//                     screenplayData,
//                     null,
//                     2
//                   ),
//                   `${safeFilename}.json`,
//                   "application/json"
//                 )
//               }
//               className="
//                 rounded-lg bg-white/10
//                 px-5 py-3 hover:bg-white/15
//               "
//             >
//               Download original JSON
//             </button>

//             <button
//               type="button"
//               disabled={!draft.trim()}
//               onClick={() =>
//                 window.print()
//               }
//               className="
//                 rounded-lg bg-white/10
//                 px-5 py-3 hover:bg-white/15
//                 disabled:opacity-50
//               "
//             >
//               Save as PDF
//             </button>

//           </div>

//           <pre className="screenplay-print hidden">
//             {draft}
//           </pre>

//         </section>
//       )}


//       {/* =================================
//           PRINT STYLES
//       ================================= */}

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
//             overflow-wrap: break-word;
//             color: black;
//             background: white;
//             font-family: monospace;
//             font-size: 12pt;
//             line-height: 1.6;
//           }
//         }
//       `}</style>

//     </section>
//   );
// }



import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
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
import { getAuthenticatedBlob } from "../services/authSession";
import {
  formatFileSize,
  formatDuration,
  formatDate,
} from "../utils/formatters.js";
import {
  assertBrowserResultSize,
  browserStageEvidence,
  getBrowserVideoFile,
  restoreBrowserFrames,
  runBrowserWorkflow,
} from "../services/browserWorkflowService.js";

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
  const status =
    error?.status ??
    error?.response?.status;

  if (status === 429) {
    return (
      "Daily guest limit reached. " +
      "Download local results or try saving tomorrow."
    );
  }

  if (status === 401) {
    return (
      "Session expired. Download your current " +
      "results before leaving this page."
    );
  }

  if (status === 413) {
    return (
      "The browser result exceeds " +
      "the server storage limit."
    );
  }

  for (const candidate of [
    error?.response?.data?.message,
    error?.response?.data?.detail,
    error?.message,
  ]) {
    if (
      typeof candidate === "string" &&
      candidate
    ) {
      return candidate;
    }
  }

  return fallback;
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

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 border-b border-white/5 py-3">
      <Icon size={17} className="shrink-0 text-violet-400" />

      <span className="flex-1 text-sm text-zinc-400">
        {label}
      </span>

      <span className="break-words text-right text-sm font-medium text-white">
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
      <div className="rounded-2xl border border-white/10 bg-[#181821] p-5">
        <h2 className="mb-3 text-lg font-semibold">
          Video information
        </h2>

        <InfoRow
          icon={Clock}
          label="Duration"
          value={formatDuration(video.duration_seconds)}
        />

        <InfoRow
          icon={HardDrive}
          label="File size"
          value={formatFileSize(video.file_size_bytes)}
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
        <div className="rounded-xl border border-white/10 bg-[#181821] p-4">
          <button
            type="button"
            onClick={onDownload}
            disabled={downloading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 size={17} className="animate-spin" />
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
    <section className="rounded-2xl border border-white/10 bg-[#161620] p-6">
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

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        {frames.map((frame) => (
          <div key={frame.frame_id}>
            <img
              src={frame.url}
              alt={`Frame at ${frame.timestamp} seconds`}
              loading="lazy"
              className="aspect-video w-full rounded-lg bg-black object-contain"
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
// BROWSER FRAME GALLERY
// =========================================

function BrowserFrameGallery({
  frames,
  canRestore,
  restoring,
  onRestore,
}) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const urls = frames.map((frame) => ({
      ...frame,
      url: URL.createObjectURL(frame.blob),
    }));

    setItems(urls);

    return () => {
      urls.forEach((frame) => {
        URL.revokeObjectURL(frame.url);
      });
    };
  }, [frames]);

  return (
    <section className="rounded-2xl border border-white/10 bg-[#161620] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          Extracted frames
        </h2>

        {canRestore && !frames.length && (
          <button
            type="button"
            onClick={onRestore}
            disabled={restoring}
            className="rounded-lg bg-white/10 px-4 py-2 hover:bg-white/15 disabled:opacity-50"
          >
            {restoring
              ? "Extracting previews..."
              : "Restore frame previews"}
          </button>
        )}
      </div>

      {!items.length && (
        <p className="mt-3 text-sm text-gray-400">
          Frame previews are generated from the
          video in this browser.
          {canRestore
            ? " Restore them after reopening the project."
            : ""}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        {items.map((frame) => (
          <div key={frame.frame_id}>
            <img
              src={frame.url}
              alt={`Frame at ${frame.timestamp} seconds`}
              loading="lazy"
              className="aspect-video w-full rounded-lg bg-black object-contain"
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
// INITIAL WORKFLOW STATE
// =========================================

const emptyJob = {
  status: "idle",
  current_stage: null,
  completed_stages: 0,
  progress: 0,
  message: "Ready to process in your browser",
};

const finishedJob = {
  status: "completed",
  current_stage: null,
  completed_stages: 8,
  progress: 100,
  message: "Browser screenplay generated",
};

// =========================================
// MAIN PAGE
// =========================================

export default function VideoDetailsPage() {
  const { videoId } = useParams();

  return (
    <BrowserVideoWorkspace
      key={videoId}
      videoId={videoId}
    />
  );
}

// =========================================
// BROWSER VIDEO WORKSPACE
// =========================================

function BrowserVideoWorkspace({ videoId }) {
  const [video, setVideo] = useState(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [videoError, setVideoError] = useState("");
  const [playbackError, setPlaybackError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const [job, setJob] = useState(emptyJob);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [savingError, setSavingError] = useState("");
  const [error, setError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [reload, setReload] = useState(0);

  const [result, setResult] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [serverValidation, setServerValidation] =
    useState(null);

  const [legacyJob, setLegacyJob] = useState(null);
  const [legacyData, setLegacyData] = useState(null);

  const [frames, setFrames] = useState([]);
  const [stageEvidence, setStageEvidence] = useState({});
  const [selectedStage, setSelectedStage] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [evidenceLoading, setEvidenceLoading] =
    useState(false);

  const [draft, setDraft] = useState("");
  const [language, setLanguage] = useState("auto");
  const [refine, setRefine] = useState(false);
  const [visualOnly, setVisualOnly] = useState(false);

  const operation = useRef(null);
  const alive = useRef(true);

  // =======================================
  // CLEAN UP PROCESSING
  // =======================================

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
      operation.current?.abort();
    };
  }, []);

  // =======================================
  // LOAD VIDEO
  // =======================================

  useEffect(() => {
    let active = true;
    let mediaUrl = "";
    const controller = new AbortController();

    async function loadVideo() {
      try {
        const response = await api.get(
          `/videos/${videoId}`,
          {
            signal: controller.signal,
          }
        );

        if (!active) return;

        const item = response.data.data;

        setVideo(item);
        setLoading(false);

        if (!item?.metadata_verified) {
          return;
        }

        try {
          mediaUrl = await getAuthenticatedBlob(
            `/videos/${videoId}/stream`,
            controller.signal
          );

          if (!active) {
            URL.revokeObjectURL(mediaUrl);
            return;
          }

          setVideoUrl(mediaUrl);
        } catch (err) {
          if (active) {
            setPlaybackError(
              getRequestError(
                err,
                "Unable to load the video preview."
              )
            );
          }
        }
      } catch (err) {
        if (active) {
          setVideoError(
            getRequestError(
              err,
              "Unable to load the video project."
            )
          );
        }
      } finally {
        if (active) {
          setLoading(false);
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
  // LOAD SAVED BROWSER RESULTS
  // =======================================

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setLoadingSaved(true);
    setStatusError("");

    async function loadResult() {
      try {
        const response = await api.get(
          `/browser/${videoId}/results`,
          {
            signal: controller.signal,
          }
        );

        if (!active) return;

        const stored = response.data.data;

        if (stored?.result) {
          setResult(stored.result);
          setSavedAt(stored.saved_at);
          setServerValidation(
            stored.server_validation
          );
          setDraft(
            stored.result.screenplay_text
          );
          setJob(finishedJob);
          return;
        }

        // Preserve previously generated hybrid
        // screenplays without polling the worker.

        try {
          const old = await api.get(
            `/hybrid/${videoId}/status`,
            {
              signal: controller.signal,
            }
          );

          const previous = old.data?.data?.job;

          if (
            previous?.job_id &&
            previous.completed_stages >= 7
          ) {
            const response = await api.get(
              `/hybrid/${videoId}/jobs/${previous.job_id}/results/11`,
              {
                signal: controller.signal,
              }
            );

            if (!active) return;

            const data = response.data?.data?.data;

            if (data) {
              setLegacyJob(previous);
              setLegacyData(data);
              setDraft(
                findScreenplayText(data)
              );
            }
          }
        } catch (err) {
          if (
            active &&
            (
              err?.status ??
              err?.response?.status
            ) !== 404
          ) {
            console.warn(
              "Previous hybrid result could not be loaded."
            );
          }
        }
      } catch (err) {
        if (active) {
          setStatusError(
            getRequestError(
              err,
              "Unable to retrieve saved browser results."
            )
          );
        }
      } finally {
        if (active) {
          setLoadingSaved(false);
        }
      }
    }

    loadResult();

    return () => {
      active = false;
      controller.abort();
    };
  }, [videoId, reload]);

  // =======================================
  // SAVE RESULTS TO MONGODB
  // =======================================

  async function persist(resultToSave, signal) {
    setSaving(true);
    setSavingError("");

    try {
      assertBrowserResultSize(resultToSave);

      const response = await api.post(
        `/browser/${videoId}/results`,
        resultToSave,
        {
          signal,
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (
        !alive.current ||
        signal?.aborted
      ) {
        return;
      }

      setSavedAt(
        response.data.data.saved_at
      );

      setServerValidation(
        response.data.data.server_validation
      );
    } catch (err) {
      if (
        alive.current &&
        !signal?.aborted
      ) {
        setSavingError(
          getRequestError(
            err,
            "Could not save results. Download the draft or retry saving."
          )
        );
      }
    } finally {
      if (alive.current) {
        setSaving(false);
      }
    }
  }

  // =======================================
  // RETRY SAVE
  // =======================================

  async function retrySave() {
    if (
      operation.current ||
      !result
    ) {
      return;
    }

    const controller = new AbortController();
    operation.current = controller;

    try {
      await persist(
        result,
        controller.signal
      );
    } finally {
      if (
        operation.current === controller
      ) {
        operation.current = null;
      }
    }
  }

  // =======================================
  // START COMPLETE BROWSER WORKFLOW
  // =======================================

  async function startWorkflow() {
    if (
      operation.current ||
      !videoUrl ||
      loadingSaved ||
      statusError
    ) {
      return;
    }

    if (
      result &&
      !savedAt &&
      !window.confirm(
        "Replace the unsaved browser draft? " +
        "Download it first if you want to keep it."
      )
    ) {
      return;
    }

    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;

    setProcessing(true);
    setError("");
    setSavingError("");
    setStageEvidence({});
    setSelectedStage(null);
    setEvidence(null);
    setFrames([]);

    setJob({
      ...emptyJob,
      status: "running",
      message: "Preparing the video...",
    });

    try {
      const file = await getBrowserVideoFile(
        videoUrl,
        video,
        signal
      );

      const output = await runBrowserWorkflow({
        file,
        video,
        signal,
        options: {
          language,
          refine,
          visualOnly,
        },
        onFrames: (value) => {
          if (
            alive.current &&
            !signal.aborted
          ) {
            setFrames(value);
          }
        },
        onMessage: (message) => {
          if (
            alive.current &&
            !signal.aborted
          ) {
            setJob((old) => ({
              ...old,
              message,
            }));
          }
        },
        onStage: ({
          stage,
          status,
          message,
          data,
        }) => {
          if (
            !alive.current ||
            signal.aborted
          ) {
            return;
          }

          if (status === "completed") {
            setStageEvidence((old) => ({
              ...old,
              [stage]: data,
            }));

            setJob((old) => ({
              ...old,
              current_stage: stage,
              completed_stages: stage - 4,
              progress: Math.round(
                (stage - 4) * 100 / 8
              ),
              message,
            }));
          } else {
            setJob((old) => ({
              ...old,
              current_stage: stage,
              status: "running",
              message,
            }));
          }
        },
      });

      if (
        !alive.current ||
        signal.aborted
      ) {
        return;
      }

      // Keep the generated result available
      // even when database saving fails.

      setResult(output);
      setDraft(
        output.screenplay_text
      );
      setSavedAt(null);
      setServerValidation(null);
      setJob(finishedJob);

      await persist(
        output,
        signal
      );
    } catch (err) {
      if (!alive.current) return;

      if (
        signal.aborted ||
        err?.name === "AbortError"
      ) {
        setJob((old) => ({
          ...old,
          status: "cancelled",
          message:
            "Browser processing cancelled.",
        }));
      } else {
        setError(
          getRequestError(
            err,
            "Browser processing failed."
          )
        );

        setJob((old) => ({
          ...old,
          status: "failed",
          message:
            "Browser processing failed. You can retry.",
        }));
      }
    } finally {
      if (
        operation.current === controller
      ) {
        operation.current = null;
      }

      if (alive.current) {
        setProcessing(false);
      }
    }
  }

  // =======================================
  // RESTORE EXTRACTED FRAME PREVIEWS
  // =======================================

  async function restorePreviews() {
    if (
      operation.current ||
      !result ||
      !videoUrl
    ) {
      return;
    }

    const controller = new AbortController();
    operation.current = controller;

    setRestoring(true);
    setError("");

    try {
      const file = await getBrowserVideoFile(
        videoUrl,
        video,
        controller.signal
      );

      const restored =
        await restoreBrowserFrames(
          file,
          result,
          controller.signal
        );

      if (
        alive.current &&
        !controller.signal.aborted
      ) {
        setFrames(restored);
      }
    } catch (err) {
      if (
        alive.current &&
        !controller.signal.aborted
      ) {
        setError(
          getRequestError(
            err,
            "Unable to restore frame previews."
          )
        );
      }
    } finally {
      if (
        operation.current === controller
      ) {
        operation.current = null;
      }

      if (alive.current) {
        setRestoring(false);
      }
    }
  }

  // =======================================
  // DOWNLOAD ORIGINAL VIDEO
  // =======================================

  async function handleDownloadOriginal() {
    if (downloading) return;

    setDownloading(true);
    setError("");

    try {
      const url = await getAuthenticatedBlob(
        `/videos/${videoId}/download`
      );

      if (alive.current) {
        downloadURL(
          url,
          video.original_filename || "video.mp4"
        );
      } else {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      if (alive.current) {
        setError(
          getRequestError(
            err,
            "Unable to download the original video."
          )
        );
      }
    } finally {
      if (alive.current) {
        setDownloading(false);
      }
    }
  }

  // =======================================
  // RETRIEVE STAGE EVIDENCE
  // =======================================

  async function loadEvidence(stage) {
    setSelectedStage(stage);

    const data =
      stageEvidence[stage] ||
      browserStageEvidence(
        result,
        stage
      );

    if (data) {
      setEvidence(data);
      return;
    }

    // Previous hybrid-generated results.

    if (
      !legacyJob?.job_id ||
      evidenceLoading
    ) {
      return;
    }

    setEvidenceLoading(true);
    setEvidence(null);

    try {
      const response = await api.get(
        `/hybrid/${videoId}/jobs/${legacyJob.job_id}/results/${stage}`
      );

      if (alive.current) {
        setEvidence(
          response.data.data
        );
      }
    } catch (err) {
      if (alive.current) {
        setError(
          getRequestError(
            err,
            "Stage evidence is unavailable."
          )
        );
      }
    } finally {
      if (alive.current) {
        setEvidenceLoading(false);
      }
    }
  }

  // =======================================
  // DERIVED STATE
  // =======================================

  const hasFile = Boolean(
    video?.metadata_verified
  );

  const title =
    video?.title || "Video project";

  const safeFilename =
    title.replace(
      /[^a-zA-Z0-9_-]+/g,
      "_"
    ) || "screenplay";

  const busy =
    processing ||
    saving ||
    restoring;

  const supportsBrowserAI =
    typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined" &&
    typeof createImageBitmap === "function";

  const legacyVisible =
    !result &&
    !processing &&
    job.status === "idle" &&
    Boolean(legacyData);

  const completedStages =
    legacyVisible
      ? legacyJob.completed_stages
      : job.completed_stages;

  const progress =
    legacyVisible
      ? Math.round(completedStages * 100 / 8)
      : job.progress;

  const workflowFailed =
    job.status === "failed";

  const screenplayData =
    result || legacyData;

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
  // MAIN INTERFACE
  // =======================================

  return (
    <section className="sv-page space-y-6 text-white">

      {/* PROJECT HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-bold">
            {title}
          </h1>

          <p className="mt-2 break-all text-sm text-gray-400">
            {video.original_filename}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-lg bg-violet-500/10 px-3 py-1.5 text-sm capitalize text-violet-300">
              <CheckCircle size={15} />
              {video.status}
            </span>

            <p
              className={
                supportsBrowserAI
                  ? "text-sm text-emerald-400"
                  : "text-sm text-amber-400"
              }
            >
              {supportsBrowserAI
                ? "● Browser AI available (CPU)"
                : "● Browser AI unsupported"}
            </p>

            {savedAt && !processing && (
              <span className="text-sm text-emerald-400">
                Saved to project
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startWorkflow}
            disabled={
              busy ||
              !hasFile ||
              mediaLoading ||
              !videoUrl ||
              loadingSaved ||
              Boolean(statusError) ||
              !supportsBrowserAI
            }
            className="flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 font-semibold hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {processing ? (
              <Loader2
                size={18}
                className="animate-spin"
              />
            ) : (
              <FileText size={18} />
            )}

            {processing
              ? saving
                ? "Saving..."
                : "Processing..."
              : saving
                ? "Saving..."
                : "Generate Screenplay"}
          </button>

          {processing && !saving && (
            <button
              type="button"
              onClick={() =>
                operation.current?.abort()
              }
              className="rounded-xl bg-white/10 px-4 py-3"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* ERROR MESSAGES */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-400"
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
          className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-400"
        >
          {statusError}

          <button
            type="button"
            onClick={() =>
              setReload((value) => value + 1)
            }
            className="ml-3 underline"
          >
            Retry loading
          </button>
        </div>
      )}

      {savingError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-amber-400"
        >
          {savingError}
          {" "}
          Your generated draft is still available
          in this tab.
        </div>
      )}

      {/* VIDEO PLAYER AND INFORMATION */}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-3">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
            {!hasFile ? (
              <div className="flex aspect-video flex-col items-center justify-center gap-3 text-zinc-500">
                <Film size={45} />
                <p>Metadata-only project</p>
              </div>
            ) : mediaLoading ? (
              <div className="flex aspect-video flex-col items-center justify-center gap-3 text-zinc-400">
                <Loader2
                  size={35}
                  className="animate-spin text-violet-400"
                />
                <p>Loading video preview...</p>
              </div>
            ) : videoUrl ? (
              <video
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                onError={() =>
                  setPlaybackError(
                    "Video playback is unavailable. " +
                    "The browser may not support this codec."
                  )
                }
                className="aspect-video w-full bg-black object-contain"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-3 text-zinc-400">
                <Film size={45} />
                <p>Video preview unavailable</p>
              </div>
            )}
          </div>

          {playbackError && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-amber-400">
              {playbackError}
            </div>
          )}
        </div>

        <VideoInformation
          video={video}
          hasFile={hasFile}
          downloading={downloading}
          onDownload={handleDownloadOriginal}
        />
      </div>

      {/* BROWSER PROCESSING WORKFLOW */}

      {hasFile && (
        <section className="rounded-2xl border border-white/10 bg-[#161620] p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Processing workflow
            </h2>

            <span className="font-semibold text-violet-400">
              {progress}%
            </span>
          </div>

          {/* PROCESSING OPTIONS */}

          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-gray-300">
            <label className="flex items-center gap-2">
              Audio language

              <select
                disabled={busy || visualOnly}
                value={language}
                onChange={(event) =>
                  setLanguage(event.target.value)
                }
                className="rounded-lg border border-white/10 bg-[#111119] p-2 text-white"
              >
                {[
                  "auto",
                  "english",
                  "kannada",
                  "telugu",
                  "hindi",
                  "tamil",
                ].map((value) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {value === "auto"
                      ? "Automatic"
                      : value}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={refine}
                disabled={busy}
                onChange={(event) =>
                  setRefine(event.target.checked)
                }
              />
              AI action refinement (slower)
            </label>

            {video.has_audio !== false && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={visualOnly}
                  disabled={busy}
                  onChange={(event) =>
                    setVisualOnly(event.target.checked)
                  }
                />
                Visual-only (skip speech)
              </label>
            )}
          </div>

          <p className="mt-3 text-sm text-gray-400">
            Keep this tab open while processing.
            Representative frames and generated
            text require review.
          </p>

          {/* PROGRESS BAR */}

          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full transition-all ${
                workflowFailed
                  ? "bg-red-500"
                  : "bg-violet-500"
              }`}
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, progress)
                )}%`,
              }}
            />
          </div>

          {/* CURRENT STATUS */}

          <div className="my-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-gray-400">
              {loadingSaved
                ? "Loading saved results..."
                : legacyVisible
                  ? "Previous server-generated result (read-only history)"
                  : job.message}
            </p>

            <span className="text-xs text-gray-400">
              {completedStages} of 8 stages completed
            </span>
          </div>

          {/* INDIVIDUAL WORKFLOW STAGES */}

          <div className="space-y-3">
            {STAGES.map(([number, name], index) => {
              const complete =
                completedStages > index;

              const running =
                !complete &&
                job.current_stage === number &&
                job.status === "running";

              const failed =
                !complete &&
                job.current_stage === number &&
                workflowFailed;

              const skipped =
                number === 9 &&
                complete &&
                !legacyVisible &&
                (
                  stageEvidence[number]?.status ||
                  result?.audio_transcription?.status
                )?.startsWith("skipped");

              return (
                <div
                  key={number}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/5 p-4"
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
                      className="text-sm text-emerald-400 hover:text-emerald-300 disabled:opacity-50"
                    >
                      {skipped
                        ? "Skipped · View"
                        : "Completed · View"}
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

      {/* EXTRACTED FRAMES */}

      {legacyVisible && (
        <FrameGallery videoId={videoId} />
      )}

      {!legacyVisible &&
        (
          frames.length > 0 ||
          result?.frame_extraction
        ) && (
          <BrowserFrameGallery
            frames={frames}
            canRestore={Boolean(
              !busy &&
              result &&
              videoUrl
            )}
            restoring={restoring}
            onRestore={restorePreviews}
          />
        )}

      {/* STAGE EVIDENCE */}

      {evidenceLoading && (
        <p className="text-sm text-gray-400">
          Loading stage evidence...
        </p>
      )}

      {evidence && (
        <section className="rounded-2xl border border-white/10 bg-[#161620] p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Stage {selectedStage} evidence
            </h2>

            <button
              type="button"
              onClick={() => {
                setEvidence(null);
                setSelectedStage(null);
              }}
              className="text-sm text-gray-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/20 p-4 text-xs text-gray-300">
            {JSON.stringify(evidence, null, 2)}
          </pre>
        </section>
      )}

      {/* SCREENPLAY EDITOR */}

      {screenplayData && (
        <section className="rounded-2xl border border-white/10 bg-[#161620] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileText
                size={23}
                className="text-violet-400"
              />

              <h2 className="text-xl font-semibold">
                Screenplay editor
              </h2>
            </div>

            {result && !savedAt && (
              <button
                type="button"
                disabled={busy}
                onClick={retrySave}
                className="rounded-lg bg-violet-600 px-4 py-2 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : "Save generated result"}
              </button>
            )}
          </div>

          {processing && (
            <p className="mt-2 text-sm text-amber-300">
              Previous draft is retained until
              the new workflow finishes.
            </p>
          )}

          <p className="mt-2 text-sm text-gray-400">
            {result
              ? "Client-generated draft. Editor changes are local and included in exports. The saved project retains the original generated result."
              : "Previous hybrid-generated screenplay. Editor changes are local."}
            {" "}
            Review the source video. Structural
            validation does not establish factual
            accuracy.
          </p>

          {/* VALIDATION SUMMARY */}

          {result?.validation && (
            <div className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">
              Client structure:{" "}
              {result.validation.valid
                ? "Passed"
                : "Failed"}

              {serverValidation?.valid
                ? " · Server structure: Passed"
                : ""}

              {" · Factual accuracy not verified"}
            </div>
          )}

          {result?.warnings?.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-300">
              {result.warnings.map((warning) => (
                <li key={warning}>
                  {warning}
                </li>
              ))}
            </ul>
          )}

          {/* EDITABLE SCREENPLAY */}

          <textarea
            value={draft}
            onChange={(event) =>
              setDraft(event.target.value)
            }
            spellCheck={false}
            placeholder="Generated screenplay will appear here..."
            className="mt-5 min-h-[600px] w-full resize-y rounded-xl bg-[#faf8f3] p-8 font-mono text-sm leading-relaxed text-black outline-none"
          />

          {/* SCREENPLAY EXPORTS */}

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
              className="flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-3 hover:bg-violet-500 disabled:opacity-50"
            >
              <Download size={17} />
              Download TXT
            </button>

            <button
              type="button"
              onClick={() =>
                downloadFile(
                  JSON.stringify(
                    {
                      generated: screenplayData,
                      edited_screenplay_text: draft,
                      server_validation:
                        serverValidation,
                    },
                    null,
                    2
                  ),
                  `${safeFilename}.json`,
                  "application/json"
                )
              }
              className="rounded-lg bg-white/10 px-5 py-3 hover:bg-white/15"
            >
              Download JSON
            </button>

            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => window.print()}
              className="rounded-lg bg-white/10 px-5 py-3 hover:bg-white/15 disabled:opacity-50"
            >
              Save as PDF
            </button>
          </div>

          <pre className="screenplay-print hidden">
            {draft}
          </pre>
        </section>
      )}

      {/* PDF PRINT STYLES */}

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