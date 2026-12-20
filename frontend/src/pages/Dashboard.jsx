import {
  Link,
  useOutletContext,
} from "react-router-dom";

import {
  Plus,
  ArrowRight,
  RefreshCw,
  Film,
  Clock,
  FolderOpen,
  Clapperboard,
} from "lucide-react";

import useProjects from "../hooks/useProjects";

import ProjectCard from
  "../components/dashboard/ProjectCard";

import {
  LoadingState,
  ErrorState,
  EmptyState,
} from "../components/dashboard/PageStates";

import {
  getVideoId,
  formatDuration,
} from "../utils/formatters";

const pipelineStages = [
  {
    number: 5,
    title: "Video processing",
    description: "OpenCV frame extraction",
  },
  {
    number: 6,
    title: "Scene detection",
    description: "PySceneDetect transitions",
  },
  {
    number: 7,
    title: "Object detection",
    description: "YOLO and ByteTrack",
  },
  {
    number: 8,
    title: "Video understanding",
    description: "Visual action descriptions",
  },
  {
    number: 9,
    title: "Audio transcription",
    description: "Whisper speech recognition",
  },
  {
    number: 10,
    title: "Scene integration",
    description: "Combined video evidence",
  },
  {
    number: 11,
    title: "Screenplay generation",
    description: "LLM-based screenplay formatting",
  },
  {
    number: 12,
    title: "Screenplay validation",
    description: "Source consistency checks",
  },
];

function StatCard({
  label,
  value,
  icon: Icon,
  description,
}) {

  return (

    <div className="sv-stat-card">

      <div className="sv-stat-heading">

        <span>{label}</span>

        <div className="sv-stat-icon">
          <Icon size={20} />
        </div>

      </div>

      <strong className="sv-stat-value">
        {value}
      </strong>

      <p>{description}</p>

    </div>

  );
}

export default function DashboardPage() {

  const {
    data,
    loading,
    error,
    refresh,
  } = useProjects(1, 6);

  const systemStatus = useOutletContext();

  const projects = data?.items ?? [];

  const durations = projects

    .map((video) => video.duration_seconds)

    .filter((value) =>
      Number.isFinite(value) && value >= 0
    );

  const totalDuration = durations.reduce(
    (sum, value) => sum + value,
    0
  );

  return (

    <div className="sv-page">

      <div className="sv-page-heading">

        <div>

          <h1>Your video projects</h1>

          <p>

            Manage videos, generate screenplays
            and review extracted evidence.

          </p>

        </div>

        <button

          type="button"

          className="sv-button sv-button-secondary"

          onClick={refresh}

          disabled={loading}
        >

          <RefreshCw

            size={16}

            className={loading ? "sv-spinner" : ""}

          />

          Refresh

        </button>

      </div>

      <section className="sv-hero">

        <div className="sv-hero-content">

          <h2>Turn video into a screenplay.</h2>

          <p>

            Upload an MP4 video, detect scenes,
            extract dialogue and generate a
            structured screenplay.

          </p>

          <Link
            to="/upload"
            className="sv-button sv-button-primary"
          >

            <Plus size={19} />

            Create new project

          </Link>

        </div>

        <div
          className="sv-hero-art"
          aria-hidden="true"
        >

          <Clapperboard
            size={110}
            strokeWidth={1.1}
          />

        </div>

      </section>

      <section
        className="sv-stat-grid"
        aria-label="Project statistics"
      >

        <StatCard

          label="Total projects"

          value={
            loading ? "…" : data?.total ?? "—"
          }

          icon={FolderOpen}

          description="All registered videos"

        />

        <StatCard

          label="Recent videos"

          value={data ? projects.length : "—"}

          icon={Film}

          description="Videos in the recent list"

        />

        <StatCard

          label="Recent duration"

          value={

            data && (
              projects.length === 0
              || durations.length > 0
            )

              ? formatDuration(totalDuration)

              : "—"
          }

          icon={Clock}

          description="Known duration of recent videos"

        />

      </section>

      {systemStatus?.api === "unavailable" && (

        <div className="sv-warning-banner">

          FastAPI is unavailable.
          Start the backend to retrieve projects.

        </div>

      )}

      <section className="sv-section">

        <div className="sv-section-heading">

          <div>

            <h2>Recent projects</h2>

            <p>Continue processing your uploaded videos.</p>

          </div>

          <Link
            to="/projects"
            className="sv-text-link"
          >

            View all <ArrowRight size={17} />

          </Link>

        </div>

        {loading ? (

          <LoadingState />

        ) : error ? (

          <ErrorState
            message={error}
            onRetry={refresh}
          />

        ) : projects.length === 0 ? (

          <EmptyState

            action={

              <Link

                to="/upload"

                className="
                  sv-button
                  sv-button-primary
                "
              >

                Upload video

              </Link>

            }

          />

        ) : (

          <div className="sv-project-grid">

            {projects.map((video, index) => (

              <ProjectCard

                key={getVideoId(video) || index}

                video={video}

              />

            ))}

          </div>

        )}

      </section>

      <section className="sv-section">

        <div className="sv-section-heading">

          <div>

            <h2>Processing workflow</h2>

            <p>Eight stages of video-to-screenplay processing.</p>

          </div>

        </div>

        <div className="sv-pipeline-grid">

          {pipelineStages.map((stage) => (

            <article

              key={stage.number}

              className="sv-pipeline-card"
            >

              <span className="sv-pipeline-number">

                Stage {stage.number}

              </span>

              <h3>{stage.title}</h3>

              <p>{stage.description}</p>

            </article>

          ))}

        </div>

      </section>

    </div>

  );
}