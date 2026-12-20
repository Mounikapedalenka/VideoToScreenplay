
import {
  useParams,
  useNavigate,
} from "react-router-dom";

import {
  ArrowLeft,
  Film,
  Sparkles,
  AlertCircle,
} from "lucide-react";

import useProcessing from "../hooks/useProcessing";

import ProcessingControls from
  "../components/processing/ProcessingControls";

import ProcessingProgress from
  "../components/processing/ProcessingProgress";

import VideoMetadata from
  "../components/processing/VideoMetadata";

import FrameGallery from
  "../components/processing/FrameGallery";

import "./VideoProcessingPage.css";

export default function VideoProcessingPage() {
  const { videoId } = useParams();

  const navigate = useNavigate();

  const {
    job,
    frames,
    totalFrames,
    loading,
    starting,
    error,
    isProcessing,
    start,
    loadMore,
  } = useProcessing(videoId);

  return (
    <main className="vp-page">
      <div className="vp-container">
        <button
          className="vp-back-button"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={18} />
          Back
        </button>

        <header className="vp-header">
          <div className="vp-header-content">
            <div className="vp-eyebrow">
              <Sparkles size={15} />
              PHASE 2 / STAGE 5
            </div>

            <h1>Video Processing Studio</h1>

            <p>
              Transform your video into
              timestamped frames for intelligent
              screenplay analysis.
            </p>
          </div>

          <div className="vp-header-icon">
            <Film size={42} />
          </div>
        </header>

        <div className="vp-video-id">
          Video ID: {videoId}
        </div>

        {error && (
          <div
            className="vp-error"
            role="alert"
          >
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        <VideoMetadata
          metadata={job?.metadata}
        />

        <div className="vp-workspace">
          <ProcessingControls
            onStart={start}
            disabled={
              starting ||
              isProcessing ||
              !videoId
            }
          />

          <ProcessingProgress
            job={job}
          />
        </div>

        <FrameGallery
          key={job?.job_id || videoId}
          frames={frames}
          totalFrames={totalFrames}
          loading={loading}
          onLoadMore={loadMore}
        />

        <footer className="vp-footer">
          ScriptVision AI — Video Intelligence
          Pipeline
        </footer>
      </div>
    </main>
  );
}