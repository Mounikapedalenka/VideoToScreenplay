import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import {
  Upload,
  Film,
  X,
} from "lucide-react";

import {
  uploadWorkspaceVideo,
} from "../services/workspaceService";

import {
  formatDuration,
  formatFileSize,
  getErrorMessage,
  getVideoId,
} from "../utils/formatters";

const MAX_FILE_SIZE = 100 * 1024 * 1024;

const MAX_DURATION_SECONDS = 60;

export default function UploadPage() {

  const navigate = useNavigate();

  const fileInputRef = useRef(null);

  const controllerRef = useRef(null);

  const mountedRef = useRef(true);

  const [title, setTitle] = useState("");

  const [selected, setSelected] =
    useState(null);

  const [metadata, setMetadata] =
    useState(null);

  const [previewWarning, setPreviewWarning] =
    useState("");

  const [uploading, setUploading] =
    useState(false);

  const [progress, setProgress] =
    useState(null);

  const [dragging, setDragging] =
    useState(false);

  const [error, setError] =
    useState("");

  const previewUrl = selected?.url;

  useEffect(() => {

    return () => {

      if (previewUrl) {

        URL.revokeObjectURL(previewUrl);
      }
    };

  }, [previewUrl]);

  useEffect(() => {

    mountedRef.current = true;

    return () => {

      mountedRef.current = false;

      controllerRef.current?.abort();
    };

  }, []);

  function selectFile(file) {

    if (!file || uploading) {

      return;
    }

    setError("");
    setMetadata(null);
    setPreviewWarning("");
    setProgress(null);

    if (!file.name.toLowerCase().endsWith(".mp4")) {

      setSelected(null);

      setError(
        "Only MP4 video files are supported."
      );

      return;
    }

    if (file.size === 0) {

      setSelected(null);

      setError("The selected video is empty.");

      return;
    }

    if (file.size > MAX_FILE_SIZE) {

      setSelected(null);

      setError(
        "Video file size must not exceed 100 MB."
      );

      return;
    }

    setSelected({
      file,

      url: URL.createObjectURL(file),
    });

    setTitle(
      (previous) =>
        previous.trim()

          ? previous

          : file.name
              .replace(/\.mp4$/i, "")
              .slice(0, 150)
    );
  }

  function removeVideo() {

    if (uploading) {

      return;
    }

    setSelected(null);
    setMetadata(null);
    setPreviewWarning("");
    setProgress(null);
    setError("");
  }

  function handleMetadata(event) {

    const video = event.currentTarget;

    const duration = Number.isFinite(
      video.duration
    )
      ? video.duration
      : null;

    setMetadata({

      duration,

      width: video.videoWidth,

      height: video.videoHeight,
    });
  }

  async function handleUpload(event) {

    event.preventDefault();

    if (uploading) {

      return;
    }

    setError("");

    const normalizedTitle = title.trim();

    if (
      !normalizedTitle
      || normalizedTitle.length > 150
    ) {

      setError(
        "Enter a valid project title."
      );

      return;
    }

    if (!selected?.file) {

      setError(
        "Please select an MP4 video."
      );

      return;
    }

    if (
      metadata?.duration != null

      && metadata.duration
        > MAX_DURATION_SECONDS
    ) {

      setError(
        "The video must not exceed 60 seconds."
      );

      return;
    }

    const controller =
      new AbortController();

    controllerRef.current = controller;

    try {

      setUploading(true);
      setProgress(null);

      const uploadedVideo =
        await uploadWorkspaceVideo({

          title: normalizedTitle,

          file: selected.file,

          signal: controller.signal,

          onProgress: (value) => {

            if (mountedRef.current) {

              setProgress(value);
            }
          },
        });

      if (
        controller.signal.aborted

        || !mountedRef.current
      ) {

        return;
      }

      const videoId =
        getVideoId(uploadedVideo);

      if (!videoId) {

        throw new Error(
          "Upload response does not contain a video ID. "
          + "Check your project history before retrying."
        );
      }

      navigate(
        `/videos/${encodeURIComponent(videoId)}`
      );

    } catch (error) {

      if (mountedRef.current) {

        setError(

          controller.signal.aborted

            ? (
                "Upload request cancelled. "
                + "Check project history before retrying."
              )

            : getErrorMessage(error)
        );
      }

    } finally {

      if (
        controllerRef.current === controller
      ) {

        controllerRef.current = null;
      }

      if (mountedRef.current) {

        setUploading(false);
      }
    }
  }

  const tooLong = (
    metadata?.duration != null

    && metadata.duration
      > MAX_DURATION_SECONDS
  );

  return (

    <div className="sv-page">

      <div className="sv-page-heading">

        <div>

          <h1>Create new project</h1>

          <p>

            Upload a video to begin the AI
            screenplay generation workflow.

          </p>

        </div>

      </div>

      <form

        onSubmit={handleUpload}

        className="
          mx-auto w-full max-w-4xl
          space-y-6
          rounded-2xl
          border border-white/10
          bg-[#181821]
          p-5 sm:p-8
        "
      >

        <div>

          <label

            htmlFor="project-title"

            className="
              mb-2 block text-sm
              font-medium text-white
            "
          >

            Project title

          </label>

          <input

            id="project-title"

            type="text"

            value={title}

            maxLength={150}

            required

            disabled={uploading}

            onChange={(event) =>
              setTitle(event.target.value)
            }

            placeholder="Enter project title"

            className="
              w-full rounded-xl
              border border-white/10
              bg-[#101018]
              px-4 py-3 text-white
              placeholder:text-zinc-500
              focus:border-violet-500
            "

          />

        </div>

        <input

          ref={fileInputRef}

          type="file"

          accept=".mp4,video/mp4"

          className="hidden"

          disabled={uploading}

          onChange={(event) => {

            selectFile(
              event.target.files?.[0]
            );

            event.target.value = "";
          }}

        />

        {!selected ? (

          <div

            onDragOver={(event) => {

              event.preventDefault();

              if (!uploading) {

                setDragging(true);
              }
            }}

            onDragLeave={() =>
              setDragging(false)
            }

            onDrop={(event) => {

              event.preventDefault();

              setDragging(false);

              selectFile(
                event.dataTransfer.files?.[0]
              );
            }}

            className={`
              flex min-h-64 flex-col
              items-center justify-center
              gap-4 rounded-2xl border-2
              border-dashed p-6 text-center

              ${dragging
                ? "border-violet-500 bg-violet-500/10"
                : "border-white/15 bg-[#111118]"
              }
            `}
          >

            <div
              className="
                rounded-2xl bg-violet-500/10
                p-4 text-violet-400
              "
            >

              <Upload size={35} />

            </div>

            <h2 className="text-lg font-semibold text-white">

              Drag and drop a video

            </h2>

            <p className="text-sm text-zinc-400">

              MP4 · Up to 100 MB · Maximum 60 seconds

            </p>

            <button

              type="button"

              onClick={() =>
                fileInputRef.current?.click()
              }

              className="
                sv-button sv-button-secondary
              "
            >

              Browse files

            </button>

          </div>

        ) : (

          <div className="space-y-4">

            <div
              className="
                flex items-center
                justify-between gap-3
              "
            >

              <div
                className="
                  flex min-w-0 items-center gap-3
                "
              >

                <Film
                  size={23}
                  className="text-violet-400"
                />

                <div className="min-w-0">

                  <p className="truncate font-medium">

                    {selected.file.name}

                  </p>

                  <p className="text-xs text-zinc-400">

                    {formatFileSize(
                      selected.file.size
                    )}

                  </p>

                </div>

              </div>

              <button

                type="button"

                disabled={uploading}

                onClick={removeVideo}

                aria-label="Remove selected video"

                className="
                  rounded-lg border
                  border-white/10 p-2
                  text-zinc-400
                  hover:text-red-400
                  disabled:opacity-40
                "
              >

                <X size={20} />

              </button>

            </div>

            <video

              key={selected.url}

              src={selected.url}

              controls

              playsInline

              preload="metadata"

              onLoadedMetadata={handleMetadata}

              onError={() => {

                setPreviewWarning(
                  "The browser cannot preview this video. "
                  + "The backend will inspect the MP4 file."
                );
              }}

              className="
                aspect-video w-full
                rounded-xl bg-black
                object-contain
              "

            />

            <div
              className="
                grid grid-cols-1 gap-3
                sm:grid-cols-3
              "
            >

              <div className="sv-stat-card">

                <p>Duration</p>

                <strong className="mt-2 block text-lg">

                  {formatDuration(
                    metadata?.duration
                  )}

                </strong>

              </div>

              <div className="sv-stat-card">

                <p>Resolution</p>

                <strong className="mt-2 block text-lg">

                  {metadata?.width
                    && metadata?.height

                    ? (
                        `${metadata.width}`
                        + ` × ${metadata.height}`
                      )

                    : "—"
                  }

                </strong>

              </div>

              <div className="sv-stat-card">

                <p>File size</p>

                <strong className="mt-2 block text-lg">

                  {formatFileSize(
                    selected.file.size
                  )}

                </strong>

              </div>

            </div>

          </div>

        )}

        {previewWarning && (

          <div className="sv-warning-banner">

            {previewWarning}

          </div>

        )}

        {tooLong && (

          <div className="sv-warning-banner">

            The video exceeds the 60-second limit.

          </div>

        )}

        {error && (

          <div

            role="alert"

            className="
              rounded-xl border
              border-red-500/30
              bg-red-500/10
              p-4 text-sm text-red-300
            "
          >

            {error}

          </div>

        )}

        {uploading && (

          <div
            className="space-y-3"
            role="status"
          >

            <div className="flex justify-between text-sm">

              <span>

                {progress === 100

                  ? "Server is validating your video..."

                  : "Uploading video..."
                }

              </span>

              <span>

                {progress != null

                  ? `${progress}%`

                  : ""
                }

              </span>

            </div>

            <progress

              max={100}

              value={progress ?? undefined}

              aria-label="Upload progress"

              className="
                h-3 w-full
                accent-violet-600
              "

            />

            <button

              type="button"

              onClick={() =>
                controllerRef.current?.abort()
              }

              className="
                sv-button sv-button-secondary
              "
            >

              Cancel upload request

            </button>

          </div>

        )}

        <button

          type="submit"

          disabled={
            uploading

            || !selected

            || tooLong

            || !title.trim()
          }

          className="
            sv-button sv-button-primary
            w-full
          "
        >

          <Upload size={19} />

          {uploading

            ? "Uploading..."

            : "Upload Video"
          }

        </button>

      </form>

    </div>
  );
}