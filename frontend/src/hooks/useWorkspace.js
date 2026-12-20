import {
  useEffect,
  useState,
  useCallback,
} from "react";

import {
  fetchWorkspace,
} from "../services/workspaceService";

import {
  getErrorMessage,
} from "../utils/formatters";

const POLLING_INTERVAL = 15000;

const ERROR_RETRY_INTERVAL = 30000;

export default function useWorkspace(videoId) {

  const [snapshot, setSnapshot] =
    useState(null);

  const [revision, setRevision] =
    useState(0);

  const refresh = useCallback(() => {

    setRevision(previous => previous + 1);

  }, []);

  useEffect(() => {

    if (!videoId) {
      return;
    }

    let active = true;

    let fetching = false;

    let controller = null;

    let timer = null;

    function clearTimer() {

      if (timer !== null) {

        window.clearTimeout(timer);

        timer = null;
      }
    }

    function scheduleRefresh(
      delay = POLLING_INTERVAL
    ) {

      clearTimer();

      if (
        !active ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      timer = window.setTimeout(
        refreshWorkspace,
        delay
      );
    }

    async function refreshWorkspace() {

      clearTimer();

      if (
        !active ||
        fetching ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      fetching = true;

      controller = new AbortController();

      let nextDelay = POLLING_INTERVAL;

      try {

        const result = await fetchWorkspace(

          videoId,

          controller.signal
        );

        if (!active) {
          return;
        }

        setSnapshot(previous => {

          const previousDraft =
            previous?.videoId === videoId
              ? previous.draft
              : null;

          const currentDraft =
            result.screenplay?.ok
              ? result.screenplay.data
              : null;

          return {

            videoId,

            ...result,

            draft:
              currentDraft ?? previousDraft,

            draftCurrent:
              Boolean(currentDraft),

            error: "",

            checkedAt: new Date(),
          };

        });

      } catch (error) {

        if (!active) {
          return;
        }

        nextDelay = ERROR_RETRY_INTERVAL;

        setSnapshot(previous => {

          const sameVideo =
            previous?.videoId === videoId;

          return {

            ...(sameVideo ? previous : {}),

            videoId,

            draftCurrent: false,

            error: getErrorMessage(error),

            checkedAt: new Date(),
          };

        });

      } finally {

        fetching = false;

        controller = null;

        if (active) {

          scheduleRefresh(nextDelay);
        }
      }
    }

    function handleVisibilityChange() {

      if (
        document.visibilityState === "visible"
      ) {

        refreshWorkspace();

      } else {

        clearTimer();
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    refreshWorkspace();

    return () => {

      active = false;

      clearTimer();

      controller?.abort();

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };

  }, [
    videoId,
    revision,
  ]);

  const current =
    snapshot?.videoId === videoId
      ? snapshot
      : null;

  return {

    snapshot: current,

    loading: !current,

    refresh,
  };
}