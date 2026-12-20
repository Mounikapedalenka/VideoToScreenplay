import {
  useEffect,
  useState,
} from "react";

import { Database } from "lucide-react";

import {
  checkDatabaseHealth,
} from "../services/databaseService";

export default function DatabaseStatus() {
  const [status, setStatus] =
    useState("checking");

  const [latency, setLatency] =
    useState(null);

  useEffect(() => {
    let active = true;
    let timer;

    const checkStatus = async () => {
      try {
        const data =
          await checkDatabaseHealth();

        if (active) {
          setStatus(
            data.connected
              ? "online"
              : "offline"
          );

          setLatency(data.latency_ms);
        }
      } catch {
        if (active) {
          setStatus("offline");
          setLatency(null);
        }
      } finally {
        if (active) {
          timer = setTimeout(
            checkStatus,
            30000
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

  const styles = {
    checking: "text-yellow-400",
    online: "text-emerald-400",
    offline: "text-red-400",
  };

  const labels = {
    checking: "Checking Database",
    online: "Database Connected",
    offline: "Database Offline",
  };

  return (
    <div
      role="status"
      className="flex items-center gap-2
                 rounded-full border
                 border-white/10 bg-white/5
                 px-4 py-2 text-xs"
    >
      <Database
        size={15}
        className={styles[status]}
      />

      <span className={styles[status]}>
        {labels[status]}
      </span>

      {latency !== null && (
        <span className="text-zinc-500">
          {latency.toFixed(0)} ms
        </span>
      )}
    </div>
  );
}