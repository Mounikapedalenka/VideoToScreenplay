import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Server,
  Database,
  RefreshCw,
  CheckCircle,
  XCircle,
  Film,
  Clock,
} from "lucide-react";

import {
  getSystemInfo,
  getStorageInfo,
} from "../services/systemService";

export default function SystemPage() {
  const [system, setSystem] = useState(null);
  const [storage, setStorage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSystem = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [systemData, storageData] =
        await Promise.all([
          getSystemInfo(),
          getStorageInfo(),
        ]);

      setSystem(systemData);
      setStorage(storageData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSystem();
  }, [loadSystem]);

  return (
    <section className="mx-auto max-w-6xl px-6 py-16">
      <div className="mb-10 flex flex-wrap
                      items-center justify-between gap-4">

        <div>
          <p className="mb-3 text-sm
                        text-violet-400">
            DEVELOPMENT TOOLS
          </p>

          <h1 className="text-4xl font-bold">
            System Status
          </h1>

          <p className="mt-3 text-zinc-400">
            Monitor application configuration
            and backend services.
          </p>
        </div>

        <button
          onClick={loadSystem}
          disabled={loading}
          className="flex items-center gap-2
                     rounded-xl bg-violet-600
                     px-5 py-3 hover:bg-violet-500
                     disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={
              loading ? "animate-spin" : ""
            }
          />

          Refresh
        </button>
      </div>

      {loading && (
        <div className="rounded-xl border
                        border-white/10 p-8
                        text-center text-zinc-400">
          Loading system information...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border
                        border-red-500/30
                        bg-red-500/10 p-6
                        text-red-400">
          {error}
        </div>
      )}

      {!loading && !error && system && storage && (
        <>
          <div className="grid gap-5
                          sm:grid-cols-2 lg:grid-cols-4">

            <StatusCard
              icon={Server}
              label="API Version"
              value={system.version}
            />

            <StatusCard
              icon={Film}
              label="Maximum File Size"
              value={`${system.max_upload_size_mb} MB`}
            />

            <StatusCard
              icon={Clock}
              label="Maximum Duration"
              value={`${system.max_video_duration_seconds}s`}
            />

            <StatusCard
              icon={Database}
              label="Development Stage"
              value={`${system.development_stage}/${system.total_stages}`}
            />
          </div>

          <div className="mt-8 rounded-2xl
                          border border-white/10
                          bg-[#12121b] p-6">

            <h2 className="mb-6 text-xl font-semibold">
              Storage Services
            </h2>

            <div className="space-y-4">
              {Object.entries(
                storage.directories
              ).map(([name, initialized]) => (
                <div
                  key={name}
                  className="flex items-center
                             justify-between
                             border-b border-white/5
                             pb-4"
                >
                  <span className="capitalize">
                    {name}
                  </span>

                  <span className={`flex items-center gap-2 ${
                    initialized
                      ? "text-emerald-400"
                      : "text-red-400"
                  }`}>
                    {initialized ? (
                      <CheckCircle size={17} />
                    ) : (
                      <XCircle size={17} />
                    )}

                    {initialized
                      ? "Initialized"
                      : "Unavailable"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 rounded-2xl
                          border border-white/10
                          bg-[#12121b] p-6">

            <h2 className="mb-6 text-xl font-semibold">
              Application Capabilities
            </h2>

            <Capability
              label="Video Upload"
              enabled={system.video_upload_enabled}
            />

            <Capability
              label="AI Processing"
              enabled={system.ai_processing_enabled}
            />

            <Capability
              label="Screenplay Export"
              enabled={system.export_enabled}
            />

          </div>
        </>
      )}
    </section>
  );
}

function StatusCard({
  icon: Icon,
  label,
  value,
}) {
  return (
    <div className="rounded-2xl border
                    border-white/10
                    bg-[#12121b] p-6">

      <Icon
        size={26}
        className="mb-5 text-violet-400"
      />

      <p className="text-sm text-zinc-400">
        {label}
      </p>

      <p className="mt-2 text-2xl font-bold">
        {value}
      </p>
    </div>
  );
}

function Capability({ label, enabled }) {
  return (
    <div className="flex items-center
                    justify-between
                    border-b border-white/5 py-4">

      <span>{label}</span>

      <span className={
        enabled
          ? "text-emerald-400"
          : "text-zinc-500"
      }>
        {enabled ? "Available" : "Coming Soon"}
      </span>
    </div>
  );
}