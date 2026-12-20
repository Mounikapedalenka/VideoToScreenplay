import { LoaderCircle } from "lucide-react";
import useBackendStatus from "../hooks/useBackendStatus";

export default function BackendStatus() {
  const { status, serverInfo } = useBackendStatus();

  const statusConfig = {
    checking: {
      label: "Connecting...",
      color: "text-yellow-400",
      dot: "bg-yellow-400",
    },

    online: {
      label: "Backend Connected",
      color: "text-emerald-400",
      dot: "bg-emerald-400",
    },

    offline: {
      label: "Backend Offline",
      color: "text-red-400",
      dot: "bg-red-400",
    },
  };

  const current = statusConfig[status];

  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-full
                 border border-white/10 bg-white/5
                 px-4 py-2 text-xs"
    >
      {status === "checking" ? (
        <LoaderCircle
          size={14}
          className="animate-spin text-yellow-400"
        />
      ) : (
        <span
          className={`h-2 w-2 rounded-full ${current.dot}`}
        />
      )}

      <span className={current.color}>
        {current.label}
      </span>

      {serverInfo && (
        <span className="hidden text-zinc-500 sm:inline">
          v{serverInfo.version}
        </span>
      )}
    </div>
  );
}