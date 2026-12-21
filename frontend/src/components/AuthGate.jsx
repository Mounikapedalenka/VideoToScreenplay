import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import {
  Clapperboard,
  Loader2,
  RefreshCw,
} from "lucide-react";

import {
  initializeGuestSession,
  getAccessToken,
  subscribeAuth,
} from "../services/authSession.js";

export default function AuthGate({ children }) {
  const token = useSyncExternalStore(
    subscribeAuth,
    getAccessToken,
    getAccessToken
  );

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const startSession = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      await initializeGuestSession();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to connect to ScriptVision. " +
          "Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    startSession();
  }, [startSession]);

  // Automatically show the application.

  if (token) {
    return children;
  }

  return (
    <main
      className="
        min-h-screen
        bg-[#101018]
        flex
        items-center
        justify-center
        p-6
      "
    >
      <section
        className="
          w-full
          max-w-md
          rounded-3xl
          border
          border-white/10
          bg-[#191923]
          p-8
          text-center
          text-white
        "
      >
        <div
          className="
            mx-auto
            h-16
            w-16
            rounded-2xl
            bg-violet-600
            flex
            items-center
            justify-center
          "
        >
          <Clapperboard size={32} />
        </div>

        <h1 className="mt-6 text-3xl font-bold">
          ScriptVision AI
        </h1>

        {loading ? (
          <>
            <Loader2
              size={30}
              className="
                mx-auto
                mt-8
                animate-spin
                text-violet-400
              "
            />

            <p className="mt-5 text-gray-400">
              Opening your screenplay workspace...
            </p>
          </>
        ) : (
          <>
            <p
              className="
                mt-6
                rounded-xl
                bg-red-500/10
                p-4
                text-sm
                text-red-400
              "
            >
              {error ||
                "Your guest session has ended. " +
                "Start a new session."}
            </p>

            <button
              onClick={startSession}
              className="
                mt-6
                w-full
                rounded-xl
                bg-violet-600
                py-3
                font-semibold
                flex
                items-center
                justify-center
                gap-2
                hover:bg-violet-500
              "
            >
              <RefreshCw size={18} />

              Try again
            </button>
          </>
        )}
      </section>
    </main>
  );
}