import {
  useEffect,
  useRef,
} from "react";

export default function VideoPreview({
  file,
  onMetadata,
  onError,
}) {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;

    if (!file || !video) {
      return;
    }

    const url = URL.createObjectURL(file);

    video.src = url;

    return () => {
      video.pause();

      video.removeAttribute("src");

      video.load();

      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file) {
    return null;
  }

  return (
    <div className="overflow-hidden
                    rounded-2xl border
                    border-white/10
                    bg-black">

      <video
        ref={videoRef}

        controls

        playsInline

        preload="metadata"

        onLoadedMetadata={(event) => {
          const video = event.currentTarget;

          onMetadata({
            duration: video.duration,

            width: video.videoWidth,

            height: video.videoHeight,
          });
        }}

        onError={() =>
          onError(
            "Browser preview is unavailable. " +
            "The backend can still inspect the video."
          )
        }

        className="aspect-video w-full
                   object-contain"
      />

    </div>
  );
}