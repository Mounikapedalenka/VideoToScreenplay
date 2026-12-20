
import {
  Clock,
  Monitor,
  Film,
  Layers,
} from "lucide-react";

function formatDuration(duration) {
  const seconds = Math.floor(duration || 0);

  const hours = Math.floor(seconds / 3600);

  const minutes = Math.floor(
    (seconds % 3600) / 60
  );

  const remaining = seconds % 60;

  return [hours, minutes, remaining]
    .map((value) =>
      String(value).padStart(2, "0")
    )
    .join(":");
}

export default function VideoMetadata({
  metadata,
}) {
  if (!metadata) return null;

  const items = [
    {
      label: "Resolution",
      value: metadata.resolution,
      Icon: Monitor,
    },
    {
      label: "Frame Rate",
      value: `${metadata.fps} FPS`,
      Icon: Film,
    },
    {
      label: "Duration",
      value: formatDuration(
        metadata.duration
      ),
      Icon: Clock,
    },
    {
      label: "Total Video Frames",
      value: Number(
        metadata.total_frames
      ).toLocaleString(),
      Icon: Layers,
    },
  ];

  return (
    <div className="vp-metadata-grid">
      {items.map(({ label, value, Icon }) => (
        <div
          className="vp-metadata-card"
          key={label}
        >
          <div className="vp-metadata-icon">
            <Icon size={22} />
          </div>

          <span>{label}</span>

          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}