
import {
  Activity,
  CheckCircle,
  AlertCircle,
  Loader2,
} from "lucide-react";

export default function ProcessingProgress({
  job,
}) {
  if (!job) return null;

  const progress = Math.max(
    0,
    Math.min(100, job.progress || 0)
  );

  const completed =
    job.status === "completed";

  const failed =
    job.status === "failed";

  return (
    <section className="vp-panel">
      <div className="vp-section-heading">
        <Activity size={21} />
        <h2>Processing Progress</h2>
      </div>

      <div className="vp-progress-header">
        <div className="vp-status">
          {completed ? (
            <CheckCircle color="#4ade80" />
          ) : failed ? (
            <AlertCircle color="#f87171" />
          ) : (
            <Loader2 className="vp-spin" />
          )}

          <span>{job.status}</span>
        </div>

        <strong>{progress}%</strong>
      </div>

      <div
        className="vp-progress-track"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Video processing progress"
      >
        <div
          className={
            failed
              ? "vp-progress-fill failed"
              : "vp-progress-fill"
          }
          style={{
            width: `${progress}%`,
          }}
        />
      </div>

      <p className="vp-muted">
        {job.message}
      </p>

      <div className="vp-progress-footer">
        <span>Extracted frames</span>

        <strong>
          {job.extracted_frames || 0}
        </strong>
      </div>
    </section>
  );
}