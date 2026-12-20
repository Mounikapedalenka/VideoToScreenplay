import {
  useRef,
  useState,
} from "react";

import {
  CloudUpload,
  FileVideo,
  X,
} from "lucide-react";

import {
  formatFileSize,
} from "../../utils/videoUtils";

export default function VideoDropzone({
  file,
  onSelect,
  onRemove,
  disabled = false,
}) {
  const inputRef = useRef(null);

  const [dragging, setDragging] =
    useState(false);

  const handleDrop = (event) => {
    event.preventDefault();

    setDragging(false);

    if (disabled) return;

    const selectedFile =
      event.dataTransfer.files[0];

    if (selectedFile) {
      onSelect(selectedFile);
    }
  };

  const handleFileChange = (event) => {
    const selectedFile =
      event.target.files[0];

    if (selectedFile) {
      onSelect(selectedFile);
    }

    event.target.value = "";
  };

  return (
    <div className="space-y-4">

      <input
        ref={inputRef}
        type="file"
        accept=".mp4,video/mp4"
        onChange={handleFileChange}
        disabled={disabled}
        className="hidden"
        aria-label="Select MP4 video"
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();

          if (!disabled) {
            setDragging(true);
          }
        }}

        onDragLeave={() =>
          setDragging(false)
        }

        onDrop={handleDrop}

        className={`rounded-2xl border-2
          border-dashed px-6 py-12
          text-center transition-all
          ${
            dragging
              ? "border-violet-400 bg-violet-500/15"
              : "border-white/15 bg-white/[0.02]"
          }
          ${disabled ? "opacity-50" : ""}
        `}
      >

        <div className="mx-auto mb-5 flex
                        h-16 w-16 items-center
                        justify-center rounded-2xl
                        bg-violet-500/15">

          <CloudUpload
            size={32}
            className="text-violet-400"
          />

        </div>

        <h3 className="text-xl font-semibold">
          Drag and drop your video
        </h3>

        <p className="mt-2 text-sm text-zinc-400">
          or select a file from your computer
        </p>

        <button
          type="button"

          disabled={disabled}

          onClick={() =>
            inputRef.current?.click()
          }

          className="mt-5 rounded-xl
                     bg-violet-600 px-6 py-3
                     font-medium
                     hover:bg-violet-500
                     disabled:opacity-50"
        >
          Browse Files
        </button>

        <p className="mt-5 text-xs text-zinc-500">
          MP4 · Maximum 100 MB · 60 seconds · 1080p
        </p>

      </div>

      {file && (
        <div className="flex items-center
                        gap-4 rounded-xl border
                        border-white/10
                        bg-white/5 p-4">

          <FileVideo
            size={30}
            className="shrink-0 text-violet-400"
          />

          <div className="min-w-0 flex-1">

            <p className="truncate font-medium">
              {file.name}
            </p>

            <p className="mt-1 text-sm text-zinc-500">
              {formatFileSize(file.size)}
            </p>

          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            aria-label="Remove selected video"
            className="rounded-lg p-2
                       text-zinc-400
                       hover:bg-red-500/10
                       hover:text-red-400
                       disabled:opacity-30"
          >
            <X size={20} />
          </button>

        </div>
      )}

    </div>
  );
}