import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  uploadVideo,
} from "../services/videoService";

import {
  getErrorMessage,
} from "../utils/videoUtils";

export default function useVideoUpload() {
  const [progress, setProgress] = useState(0);

  const [status, setStatus] = useState("idle");

  const [error, setError] = useState("");

  const [result, setResult] = useState(null);

  const controllerRef = useRef(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const startUpload = async ({
    title,
    file,
  }) => {
    if (controllerRef.current) {
      return null;
    }

    const controller = new AbortController();

    controllerRef.current = controller;

    setProgress(0);
    setStatus("uploading");
    setError("");
    setResult(null);

    try {
      const video = await uploadVideo({
        title,
        file,

        signal: controller.signal,

        onProgress: (value) => {
          setProgress(value);

          if (value === 100) {
            setStatus("validating");
          }
        },
      });

      setProgress(100);
      setStatus("success");
      setResult(video);

      return video;
    } catch (err) {
      if (controller.signal.aborted) {
        setStatus("cancelled");
        setError("");
      } else {
        setStatus("error");
        setError(getErrorMessage(err));
      }

      return null;
    } finally {
      controllerRef.current = null;
    }
  };

  const cancelUpload = () => {
    controllerRef.current?.abort();
  };

  const resetUpload = () => {
    if (controllerRef.current) {
      return;
    }

    setProgress(0);
    setStatus("idle");
    setError("");
    setResult(null);
  };

  return {
    progress,
    status,
    error,
    result,

    isUploading:
      status === "uploading" ||
      status === "validating",

    startUpload,
    cancelUpload,
    resetUpload,
  };
}