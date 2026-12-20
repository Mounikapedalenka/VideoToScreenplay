import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Link,
} from "react-router-dom";

import {
  Film,
  Plus,
  RefreshCw,
  Trash2,
  Pencil,
  ArrowUpRight,
} from "lucide-react";

import {
  getVideos,
  deleteVideo,
  updateVideo,
} from "../services/videoService";

import {
  formatFileSize,
  formatDuration,
  getErrorMessage,
} from "../utils/videoUtils";

export default function ProjectsPage() {
  const [videos, setVideos] = useState([]);

  const [page, setPage] = useState(1);

  const [totalPages, setTotalPages] =
    useState(0);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] = useState("");

  const [editingId, setEditingId] =
    useState(null);

  const [editTitle, setEditTitle] =
    useState("");

  const loadVideos = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");

      try {
        const data = await getVideos({
          page,
          limit: 9,
        });

        if (signal?.aborted) return;

        setVideos(data.items);
        setTotal(data.total);
        setTotalPages(data.total_pages);

        if (
          page > 1 &&
          page > data.total_pages
        ) {
          setPage(
            Math.max(1, data.total_pages)
          );
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page]
  );

  useEffect(() => {
    const controller = new AbortController();

    loadVideos(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadVideos]);

  const handleDelete = async (videoId) => {
    if (
      !window.confirm(
        "Delete this project and its video?"
      )
    ) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      await deleteVideo(videoId);

      await loadVideos();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (
    event,
    videoId
  ) => {
    event.preventDefault();

    if (!editTitle.trim()) return;

    setSaving(true);
    setError("");

    try {
      await updateVideo(videoId, {
        title: editTitle.trim(),
      });

      setEditingId(null);

      await loadVideos();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl
                        px-6 py-14">

      <div className="mb-10 flex flex-wrap
                      items-center
                      justify-between gap-5">

        <div>

          <p className="mb-3 text-xs
                        tracking-widest
                        text-violet-400">
            PROJECT WORKSPACE
          </p>

          <h1 className="text-4xl font-bold">
            My Projects
          </h1>

          <p className="mt-3 text-zinc-400">
            Manage your uploaded videos
            and screenplay projects.
          </p>

        </div>

        <div className="flex gap-3">

          <button
            type="button"

            onClick={() => loadVideos()}

            disabled={loading || saving}

            aria-label="Refresh projects"

            className="rounded-xl border
                       border-white/10 p-3
                       hover:bg-white/5
                       disabled:opacity-40"
          >

            <RefreshCw
              size={20}

              className={
                loading ? "animate-spin" : ""
              }
            />

          </button>

          <Link
            to="/upload"

            className="flex items-center gap-2
                       rounded-xl bg-violet-600
                       px-5 py-3
                       hover:bg-violet-500"
          >

            <Plus size={18} />

            New Project

          </Link>

        </div>

      </div>

      {error && (
        <div
          role="alert"

          className="mb-6 rounded-xl
                     bg-red-500/10 p-4
                     text-red-400"
        >
          {error}
        </div>
      )}

      <div className="mb-5 flex
                      justify-between">

        <h2 className="text-xl font-semibold">
          Recent Projects
        </h2>

        <span className="text-sm text-zinc-500">
          {total} projects
        </span>

      </div>

      {loading ? (
        <div className="py-24 text-center
                        text-zinc-400">
          Loading projects...
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl
                        border border-dashed
                        border-white/15
                        py-20 text-center">

          <Film
            size={48}
            className="mx-auto mb-5
                       text-violet-400"
          />

          <h3 className="text-xl font-semibold">
            No projects yet
          </h3>

          <p className="mt-3 text-zinc-500">
            Upload your first video to get started.
          </p>

          <Link
            to="/upload"
            className="mt-6 inline-block
                       rounded-xl bg-violet-600
                       px-6 py-3"
          >
            Upload Video
          </Link>

        </div>
      ) : (
        <div className="grid gap-6
                        md:grid-cols-2
                        lg:grid-cols-3">

          {videos.map((video) => (
            <article
              key={video.id}

              className="overflow-hidden
                         rounded-2xl border
                         border-white/10
                         bg-[#12121b]
                         transition
                         hover:border-violet-500/30"
            >

              <Link
                to={`/projects/${video.id}`}

                className="flex aspect-video
                           items-center
                           justify-center
                           bg-violet-500/5"
              >

                <Film
                  size={50}
                  className="text-violet-400"
                />

              </Link>

              <div className="p-5">

                <div className="flex
                                items-center
                                justify-between">

                  <span className={`rounded-full
                    px-3 py-1 text-xs capitalize
                    ${
                      video.status === "uploaded"
                        ? "bg-emerald-500/10 text-emerald-400"
                        : "bg-violet-500/10 text-violet-300"
                    }
                  `}>
                    {video.status}
                  </span>

                  <span className="text-xs
                                   text-zinc-500">
                    {formatDuration(
                      video.duration_seconds
                    )}
                  </span>

                </div>

                {editingId === video.id ? (
                  <form
                    className="mt-4"

                    onSubmit={(event) =>
                      handleUpdate(
                        event,
                        video.id
                      )
                    }
                  >

                    <input
                      value={editTitle}

                      onChange={(event) =>
                        setEditTitle(
                          event.target.value
                        )
                      }

                      required

                      maxLength={150}

                      className="w-full
                                 rounded-lg
                                 border
                                 border-white/10
                                 bg-black/20 p-2"
                    />

                    <div className="mt-3
                                    flex gap-4">

                      <button
                        type="submit"
                        disabled={saving}
                        className="text-sm
                                   text-violet-400"
                      >
                        Save
                      </button>

                      <button
                        type="button"

                        onClick={() =>
                          setEditingId(null)
                        }

                        className="text-sm
                                   text-zinc-400"
                      >
                        Cancel
                      </button>

                    </div>

                  </form>
                ) : (
                  <Link
                    to={`/projects/${video.id}`}

                    className="mt-4 block
                               truncate
                               text-lg font-semibold
                               hover:text-violet-400"
                  >
                    {video.title}
                  </Link>
                )}

                <p className="mt-2 truncate
                              text-sm text-zinc-500">
                  {video.original_filename}
                </p>

                <div className="mt-5 flex
                                justify-between
                                text-sm
                                text-zinc-400">

                  <span>
                    {formatFileSize(
                      video.file_size_bytes
                    )}
                  </span>

                  <span>
                    {video.width && video.height
                      ? `${video.width} × ${video.height}`
                      : "Metadata only"}
                  </span>

                </div>

                <div className="mt-5 flex
                                items-center
                                justify-between
                                border-t
                                border-white/10
                                pt-4">

                  <Link
                    to={`/projects/${video.id}`}

                    className="flex items-center
                               gap-1 text-sm
                               text-violet-400"
                  >

                    Open Project

                    <ArrowUpRight size={15} />

                  </Link>

                  <div className="flex gap-4">

                    <button
                      type="button"

                      disabled={saving}

                      aria-label="Edit project title"

                      onClick={() => {
                        setEditingId(video.id);
                        setEditTitle(video.title);
                      }}

                      className="text-zinc-400
                                 hover:text-violet-400"
                    >
                      <Pencil size={17} />
                    </button>

                    <button
                      type="button"

                      disabled={
                        saving ||
                        ![
                          "registered",
                          "uploaded",
                        ].includes(video.status)
                      }

                      aria-label="Delete project"

                      onClick={() =>
                        handleDelete(video.id)
                      }

                      className="text-zinc-400
                                 hover:text-red-400
                                 disabled:opacity-30"
                    >
                      <Trash2 size={17} />
                    </button>

                  </div>

                </div>

              </div>

            </article>
          ))}

        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-10 flex
                        items-center
                        justify-center gap-5">

          <button
            disabled={page <= 1 || loading}

            onClick={() =>
              setPage((previous) => previous - 1)
            }

            className="rounded-lg border
                       border-white/10
                       px-4 py-2
                       disabled:opacity-30"
          >
            Previous
          </button>

          <span className="text-sm
                           text-zinc-400">
            Page {page} of {totalPages}
          </span>

          <button
            disabled={
              page >= totalPages || loading
            }

            onClick={() =>
              setPage((previous) => previous + 1)
            }

            className="rounded-lg border
                       border-white/10
                       px-4 py-2
                       disabled:opacity-30"
          >
            Next
          </button>

        </div>
      )}

    </section>
  );
}