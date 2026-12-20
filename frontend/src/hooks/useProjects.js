import {
  useEffect,
  useState,
} from "react";

import {
  getProjects,
} from "../services/dashboardService.js";

import {
  getErrorMessage,
} from "../utils/formatters.js";

export default function useProjects(

  page = 1,

  limit = 12

) {

  const [revision, setRevision] =
    useState(0);

  const [result, setResult] =
    useState(null);

  const requestKey =
    `${page}:${limit}:${revision}`;

  useEffect(() => {

    const controller =
      new AbortController();

    let active = true;

    async function loadProjects() {

      try {

        const data = await getProjects({

          page,

          limit,

          signal: controller.signal,

        });

        if (active) {

          setResult({

            key: requestKey,

            data,

            error: "",

          });
        }

      } catch (error) {

        if (
          active
          && !controller.signal.aborted
        ) {

          setResult({

            key: requestKey,

            data: null,

            error: getErrorMessage(error),

          });
        }

      }
    }

    loadProjects();

    return () => {

      active = false;

      controller.abort();

    };

  }, [

    page,

    limit,

    requestKey,

  ]);

  const isCurrent =
    result?.key === requestKey;

  function refresh() {

    setRevision(
      (previous) => previous + 1
    );
  }

  return {

    data: isCurrent

      ? result.data

      : null,

    error: isCurrent

      ? result.error

      : "",

    loading: !isCurrent,

    refresh,

  };
}