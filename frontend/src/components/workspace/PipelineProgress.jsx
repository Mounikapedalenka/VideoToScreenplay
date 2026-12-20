import {
  PIPELINE_STAGES,
  getStageState,
} from "../../services/workspaceService";

function statusLabel(state, data) {

  if (
    data?.status === "completed"

    && data?.outcome === "failed"
  ) {

    return "Validation failed";
  }

  if (
    data?.outcome === "passed_with_review"
  ) {

    return "Passed with review";
  }

  return state
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

function statusColor(state) {

  switch (state) {

    case "completed":
      return "text-emerald-400";

    case "failed":
    case "unavailable":
      return "text-red-400";

    case "running":
    case "processing":
    case "pending":
    case "queued":
    case "in_progress":
      return "text-violet-400";

    case "outdated":
    case "blocked":
      return "text-amber-400";

    default:
      return "text-zinc-400";
  }
}

export default function PipelineProgress({
  statuses = {},
}) {

  const completed = PIPELINE_STAGES.filter(
    (stage) =>

      getStageState(
        statuses[stage.number]
      ) === "completed"
  ).length;

  const percentage = Math.round(

    completed
    / PIPELINE_STAGES.length
    * 100

  );

  return (

    <section
      className="
        rounded-2xl border border-white/10
        bg-[#181821] p-5
      "
    >

      <div
        className="
          flex flex-wrap items-center
          justify-between gap-3
        "
      >

        <div>

          <h2 className="text-lg font-semibold">

            Processing workflow

          </h2>

          <p className="mt-1 text-sm text-zinc-400">

            {completed} of {PIPELINE_STAGES.length}
            {" "}stages completed successfully

          </p>

        </div>

        <strong className="text-2xl text-violet-400">

          {percentage}%

        </strong>

      </div>

      <div
        className="
          my-5 h-2 overflow-hidden
          rounded-full bg-white/10
        "
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Percentage of processing stages completed"
      >

        <div

          style={{
            width: `${percentage}%`,
          }}

          className="
            h-full rounded-full
            bg-violet-600
            transition-all duration-300
          "

        />

      </div>

      <div className="grid gap-3 sm:grid-cols-2">

        {PIPELINE_STAGES.map((stage) => {

          const result =
            statuses[stage.number];

          const state =
            getStageState(result);

          const data =
            result?.data;

          const progress =
            Number.isFinite(data?.progress)

            && data.progress >= 0

            && data.progress <= 100

              ? data.progress

              : null;

          const active = [

            "running",
            "processing",
            "in_progress",
            "pending",

          ].includes(state);

          return (

            <article

              key={stage.number}

              className="
                rounded-xl border
                border-white/10
                bg-[#111118] p-4
              "
            >

              <p className="text-xs text-zinc-500">

                Stage {stage.number}

              </p>

              <h3
                className="
                  mb-2 mt-1
                  text-sm font-medium text-white
                "
              >

                {stage.title}

              </h3>

              <p
                className={`
                  text-sm font-medium
                  ${statusColor(state)}
                `}
              >

                {statusLabel(state, data)}

              </p>

              {active && progress !== null && (

                <div className="mt-3 space-y-1">

                  <p className="text-xs text-zinc-400">

                    Reported progress: {progress}%

                  </p>

                  <progress

                    max={100}

                    value={progress}

                    aria-label={
                      `${stage.title} progress`
                    }

                    className="
                      h-2 w-full
                      accent-violet-500
                    "

                  />

                </div>

              )}

              {(data?.message || result?.error) && (

                <p
                  className="
                    mt-2 text-xs leading-relaxed
                    text-zinc-400
                  "
                >

                  {data?.message || result.error}

                </p>

              )}

            </article>
          );
        })}

      </div>

      <p className="mt-4 text-xs text-zinc-500">

        The overall percentage measures completed
        stages, not estimated processing time.
        Passing validation still requires human review.

      </p>

    </section>
  );
}