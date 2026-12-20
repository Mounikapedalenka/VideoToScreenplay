
import { useState, useEffect } from "react";
import {
  Images,
  X,
  Clock,
  Maximize2,
} from "lucide-react";

import {
  getFrameUrl,
} from "../../services/processingService";

export default function FrameGallery({
  frames,
  totalFrames,
  loading,
  onLoadMore,
}) {
  const [selectedFrame, setSelectedFrame] =
    useState(null);

  useEffect(() => {
    if (!selectedFrame) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelectedFrame(null);
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [selectedFrame]);

  return (
    <section className="vp-panel">
      <div className="vp-gallery-heading">
        <div className="vp-section-heading">
          <Images size={22} />
          <h2>Extracted Frames</h2>
        </div>

        <span className="vp-muted">
          {frames.length} of {totalFrames}
        </span>
      </div>

      {frames.length === 0 && !loading && (
        <div className="vp-empty">
          <Images size={48} />

          <h3>No frames extracted yet</h3>

          <p>
            Start video processing to view
            extracted frames here.
          </p>
        </div>
      )}

      <div className="vp-frame-grid">
        {frames.map((frame) => (
          <button
            type="button"
            key={frame.frame_id}
            className="vp-frame-card"
            onClick={() =>
              setSelectedFrame(frame)
            }
          >
            <div className="vp-frame-image">
              <img
                src={getFrameUrl(
                  frame.thumbnail_url
                )}
                alt={`Frame ${frame.frame_number}`}
                loading="lazy"
              />

              <div className="vp-frame-expand">
                <Maximize2 size={18} />
              </div>
            </div>

            <div className="vp-frame-info">
              <strong>
                Frame{" "}
                {String(
                  frame.frame_number
                ).padStart(4, "0")}
              </strong>

              <span>
                <Clock size={13} />
                {frame.timestamp_formatted}
              </span>
            </div>
          </button>
        ))}
      </div>

      {loading && (
        <p className="vp-loading">
          Loading frames...
        </p>
      )}

      {frames.length < totalFrames &&
        !loading && (
          <button
            className="vp-secondary-button"
            onClick={onLoadMore}
          >
            Load More Frames
          </button>
        )}

      {selectedFrame && (
        <div
          className="vp-modal-backdrop"
          onClick={() =>
            setSelectedFrame(null)
          }
        >
          <div
            className="vp-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Frame preview"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <div className="vp-modal-header">
              <div>
                <h3>
                  Frame{" "}
                  {selectedFrame.frame_number}
                </h3>

                <span className="vp-muted">
                  {
                    selectedFrame
                      .timestamp_formatted
                  }
                </span>
              </div>

              <button
                className="vp-icon-button"
                aria-label="Close frame preview"
                autoFocus
                onClick={() =>
                  setSelectedFrame(null)
                }
              >
                <X size={24} />
              </button>
            </div>

            <img
              className="vp-full-image"
              src={getFrameUrl(
                selectedFrame.image_url
              )}
              alt="Full resolution extracted frame"
            />
          </div>
        </div>
      )}
    </section>
  );
}