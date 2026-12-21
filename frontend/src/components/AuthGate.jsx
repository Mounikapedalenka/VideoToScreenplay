import { useState, useSyncExternalStore } from "react";

import { Clapperboard, LockKeyhole, LogOut }
  from "lucide-react";

import {
  login,
  logout,
  getAccessToken,
  subscribeAuth,
} from "../services/authSession";


export default function AuthGate({ children }) {
  const token = useSyncExternalStore(
    subscribeAuth,
    getAccessToken,
    getAccessToken
  );

  const [accessKey, setAccessKey] = useState("");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  async function handleLogin(event) {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      await login(accessKey);

      setAccessKey("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.detail ||
        "Login failed. Check your access key."
      );
    } finally {
      setLoading(false);
    }
  }

  if (token) {
    return (
      <>
        <div className="flex justify-end bg-[#111119]
          border-b border-white/10 px-6 py-2">

          <button
            onClick={logout}
            className="flex items-center gap-2
              text-sm text-gray-300 hover:text-white"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>

        {children}
      </>
    );
  }

  return (
    <main className="min-h-screen bg-[#101018]
      flex items-center justify-center p-6">

      <section className="w-full max-w-md
        rounded-3xl border border-white/10
        bg-[#191923] p-8 text-white">

        <div className="h-14 w-14 rounded-2xl
          bg-violet-600 flex items-center justify-center">

          <Clapperboard size={30} />
        </div>

        <h1 className="mt-6 text-3xl font-bold">
          ScriptVision AI
        </h1>

        <p className="mt-2 text-gray-400">
          Sign in to your screenplay workspace.
        </p>

        <form
          onSubmit={handleLogin}
          className="mt-8 space-y-5"
        >
          <div>
            <label className="block mb-2 text-sm">
              Workspace access key
            </label>

            <div className="flex items-center gap-3
              rounded-xl border border-white/10
              bg-[#111119] px-4 py-3">

              <LockKeyhole size={18} />

              <input
                type="password"
                value={accessKey}
                onChange={(event) =>
                  setAccessKey(event.target.value)
                }
                autoComplete="current-password"
                required
                className="w-full bg-transparent
                  outline-none text-white"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-red-500/10
              p-3 text-red-400 text-sm">
              {error}
            </p>
          )}

          <button
            disabled={loading || !accessKey}
            className="w-full rounded-xl
              bg-violet-600 py-3 font-semibold
              hover:bg-violet-500
              disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}