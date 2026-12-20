import { useEffect, useState } from "react";

import {
  checkBackendHealth,
} from "../services/healthService";

export default function useBackendStatus() {
  const [status, setStatus] =
    useState("checking");

  const [serverInfo, setServerInfo] =
    useState(null);

  const [error, setError] =
    useState(null);

  useEffect(() => {
    let active = true;
    let timer;

    const checkStatus = async () => {
      try {
        const data = await checkBackendHealth();

        if (active) {
          setStatus(
            data.success &&
              data.status === "healthy"
              ? "online"
              : "offline"
          );

          setServerInfo(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setStatus("offline");
          setServerInfo(null);
          setError(err.message);
        }
      } finally {
        if (active) {
          timer = setTimeout(
            checkStatus,
            15000
          );
        }
      }
    };

    checkStatus();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return {
    status,
    serverInfo,
    error,
  };
}