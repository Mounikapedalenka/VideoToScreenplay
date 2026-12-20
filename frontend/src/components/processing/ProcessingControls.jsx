
import { useState } from "react";
import { Play, Settings2 } from "lucide-react";

export default function ProcessingControls({
  onStart,
  disabled,
}) {
  const [interval, setInterval] = useState(1);

  const [thumbnails, setThumbnails] =
    useState(true);

  const intervals = [0.5, 1, 2, 5, 10];

  const handleStart = () => {
    onStart({
      interval_seconds: interval,
      generate_thumbnails: thumbnails,
    });
  };

  return (
    <section className="vp-panel">
      <div className="vp-section-heading">
        <Settings2 size={21} />
        <h2>Extraction Settings</h2>
      </div>

      <p className="vp-muted">
        Configure how frequently frames are
        extracted from your video.
      </p>

      <label className="vp-label">
        Frame extraction interval
      </label>

      <div className="vp-intervals">
        {intervals.map((value) => (
          <button
            type="button"
            key={value}
            disabled={disabled}
            aria-pressed={interval === value}
            className={
              interval === value
                ? "vp-option active"
                : "vp-option"
            }
            onClick={() => setInterval(value)}
          >
            {value}s
          </button>
        ))}
      </div>

      <label className="vp-checkbox">
        <input
          type="checkbox"
          checked={thumbnails}
          disabled={disabled}
          onChange={(event) =>
            setThumbnails(event.target.checked)
          }
        />

        Generate optimized thumbnails
      </label>

      <button
        type="button"
        className="vp-primary-button"
        disabled={disabled}
        onClick={handleStart}
      >
        <Play size={18} />

        {disabled
          ? "Processing video..."
          : "Start Frame Extraction"}
      </button>
    </section>
  );
}