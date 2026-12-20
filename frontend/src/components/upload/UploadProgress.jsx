import {
  LoaderCircle,
  CheckCircle,
} from "lucide-react";

export default function UploadProgress({
  progress,
  status,
}) {
  if (
    ![
      "uploading",
      "validating",
      "success",
    ].includes(status)
  ) {
    return null;
  }

  const messages = {
    uploading: "Uploading your video...",

    validating:
      "Validating and storing your video...",

    success: "Video uploaded successfully",
  };

  return (
    <div className="rounded-xl border
                    border-violet-500/20
                    bg-violet-500/5 p-5">

      <div className="mb-3 flex
                      items-center gap-3">

        {status === "success" ? (
          <CheckCircle
            size={20}
            className="text-emerald-400"
          />
        ) : (
          <LoaderCircle
            size={20}
            className="animate-spin
                       text-violet-400"
          />
        )}

        <p
          role="status"
          className="flex-1 text-sm"
        >
          {messages[status]}
        </p>

        <span className="font-semibold
                         text-violet-400">
          {progress}%
        </span>

      </div>

      <div
        role="progressbar"

        aria-label="Video upload progress"

        aria-valuemin={0}

        aria-valuemax={100}

        aria-valuenow={progress}

        className="h-2 overflow-hidden
                   rounded-full bg-white/10"
      >

        <div
          className={`h-full rounded-full
            transition-all duration-300
            ${
              status === "success"
                ? "bg-emerald-500"
                : "bg-violet-500"
            }
          `}

          style={{
            width: `${progress}%`,
          }}
        />

      </div>

      {status === "validating" && (
        <p className="mt-3 text-xs text-zinc-400">
          Extracting metadata and saving the
          project to MongoDB.
        </p>
      )}

    </div>
  );
}