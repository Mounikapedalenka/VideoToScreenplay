import {

  Film,

  Clock,

  Calendar,

  ArrowRight,

} from "lucide-react";

import {

  Link,

} from "react-router-dom";

import {

  getVideoId,

  formatDuration,

  formatDate,

  formatFileSize,

  formatStatus,

} from "../../utils/formatters.js";

function getStatusClass(status) {

  switch (status) {

    case "completed":

      return "sv-status-green";

    case "processing":

    case "pending":

    case "queued":

      return "sv-status-amber";

    case "failed":

      return "sv-status-red";

    case "uploaded":

      return "sv-status-purple";

    default:

      return "sv-status-neutral";
  }
}

export default function ProjectCard({

  video,

}) {

  const videoId =
    getVideoId(video);

  const title =
    video.title || "Untitled video";

  const status = String(

    video.status || "unknown"

  ).toLowerCase();

  return (

    <article className="sv-project-card">

      {/* Project icon and status */}

      <div className="sv-project-top">

        <div className="sv-project-icon">

          <Film size={24} />

        </div>

        <span

          className={`
            sv-status-badge
            ${getStatusClass(status)}
          `}
        >

          {formatStatus(status)}

        </span>

      </div>

      {/* Project information */}

      <div className="sv-project-title">

        <h3 title={title}>

          {title}

        </h3>

        <p title={video.original_filename}>

          {video.original_filename
            || "Video file"}

        </p>

      </div>

      {/* Duration and file size */}

      <div className="sv-project-metadata">

        <span>

          <Clock size={15} />

          {formatDuration(
            video.duration_seconds
          )}

        </span>

        <span>

          {formatFileSize(
            video.file_size_bytes
          )}

        </span>

      </div>

      {/* Resolution */}

      {video.width > 0
        && video.height > 0 && (

          <p className="sv-project-resolution">

            {video.width}

            {" × "}

            {video.height}

          </p>

      )}

      {/* Open project */}

      <div className="sv-project-bottom">

        <span className="sv-project-date">

          <Calendar size={14} />

          {formatDate(
            video.created_at
          )}

        </span>

        {videoId ? (

          <Link

            to={
              `/videos/${encodeURIComponent(videoId)}`
            }

            className="sv-project-link"
          >

            Open project

            <ArrowRight size={16} />

          </Link>

        ) : (

          <span className="sv-muted">

            Missing video ID

          </span>

        )}

      </div>

    </article>
  );
}