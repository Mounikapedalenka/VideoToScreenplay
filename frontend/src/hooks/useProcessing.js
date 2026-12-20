
import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";

import {
  startProcessing,
  getProcessingStatus,
  getExtractedFrames,
} from "../services/processingService";

const getErrorMessage = (error) => {
  const detail = error.response?.data?.detail;

  return typeof detail === "string"
    ? detail
    : error.message || "Something went wrong";
};

export default function useProcessing(videoId) {
  const [job, setJob] = useState(null);
  const [frames, setFrames] = useState([]);
  const [totalFrames, setTotalFrames] = useState(0);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const activeVideo = useRef(videoId);
  const requestVersion = useRef(0);

  const fetchFrames = useCallback(
    async (jobId, skip = 0) => {
      const version = requestVersion.current;

      setLoading(true);

      try {
        const result = await getExtractedFrames(
          videoId,
          jobId,
          skip,
          60
        );

        if (
          activeVideo.current !== videoId ||
          requestVersion.current !== version
        ) return;

        setFrames((previous) =>
          skip === 0
            ? result.data
            : [...previous, ...result.data]
        );

        setTotalFrames(result.total);
      } catch (err) {
        if (
          activeVideo.current === videoId &&
          requestVersion.current === version
        ) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (
          activeVideo.current === videoId &&
          requestVersion.current === version
        ) {
          setLoading(false);
        }
      }
    },
    [videoId]
  );

  useEffect(() => {
    activeVideo.current = videoId;
    requestVersion.current += 1;

    setJob(null);
    setFrames([]);
    setTotalFrames(0);
    setError("");
    setLoading(false);
    setStarting(false);

    if (!videoId) return;

    let cancelled = false;
    let timer;

    const pollStatus = async () => {
      const version = requestVersion.current;

      try {
        const result = await getProcessingStatus(
          videoId
        );

        if (
          cancelled ||
          version !== requestVersion.current
        ) return;

        setJob(result);

        if (result?.status === "failed") {
          setError(
            result.error || "Processing failed"
          );
        }
      } catch (err) {
        if (
          !cancelled &&
          version === requestVersion.current
        ) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          timer = setTimeout(
            pollStatus,
            2000
          );
        }
      }
    };

    pollStatus();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [videoId]);

  const jobId = job?.job_id;
  const status = job?.status;

  useEffect(() => {
    if (status === "completed" && jobId) {
      fetchFrames(jobId);
    }
  }, [status, jobId, fetchFrames]);

  const start = async (settings) => {
    requestVersion.current += 1;

    const version = requestVersion.current;

    setStarting(true);
    setError("");
    setFrames([]);
    setTotalFrames(0);
    setLoading(false);

    try {
      const result = await startProcessing(
        videoId,
        settings
      );

      if (
        activeVideo.current === videoId &&
        requestVersion.current === version
      ) {
        setJob(result);
      }
    } catch (err) {
      if (
        activeVideo.current === videoId &&
        requestVersion.current === version
      ) {
        setError(getErrorMessage(err));
      }
    } finally {
      if (
        activeVideo.current === videoId &&
        requestVersion.current === version
      ) {
        setStarting(false);
      }
    }
  };

  const loadMore = () => {
    if (
      jobId &&
      !loading &&
      frames.length < totalFrames
    ) {
      fetchFrames(jobId, frames.length);
    }
  };

  const isProcessing =
    status === "pending" ||
    status === "processing";

  return {
    job,
    frames,
    totalFrames,
    loading,
    starting,
    error,
    isProcessing,
    start,
    loadMore,
  };
}