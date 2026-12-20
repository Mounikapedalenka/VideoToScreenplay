import {
  useEffect,
  useState,
} from "react";

import {
  validateScreenplay,
  getScreenplayValidationStatus,
  getScreenplayValidationReport,
  downloadScreenplayValidationReport,
} from "../services/screenplayValidationService";

const checkStyles = {

  passed: {
    label: "Passed",
    className:
      "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  },

  failed: {
    label: "Failed",
    className:
      "bg-red-500/10 text-red-400 border-red-500/20",
  },

  review: {
    label: "Review",
    className:
      "bg-amber-500/10 text-amber-400 border-amber-500/20",
  },

  skipped: {
    label: "Skipped",
    className:
      "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
  },
};

function getErrorMessage(error) {

  const data = error?.response?.data;

  if (typeof data?.message === "string") {

    return data.message;
  }

  if (typeof data?.detail === "string") {

    return data.detail;
  }

  return error?.message
    || "An unexpected error occurred.";
}

function formatTimestamp(seconds) {

  if (!Number.isFinite(seconds)) {

    return "--:--";
  }

  const totalMs = Math.max(
    0,
    Math.round(seconds * 1000)
  );

  const minutes = Math.floor(
    totalMs / 60000
  );

  const remainingSeconds = Math.floor(
    (totalMs % 60000) / 1000
  );

  const milliseconds = totalMs % 1000;

  return (
    `${String(minutes).padStart(2, "0")}:` +
    `${String(remainingSeconds).padStart(2, "0")}.` +
    `${String(milliseconds).padStart(3, "0")}`
  );
}

function SummaryCard({
  label,
  value,
  color = "text-white",
}) {

  return (

    <div
      className="
        rounded-xl
        border border-white/10
        bg-white/[0.03]
        p-4
      "
    >

      <p className="text-sm text-zinc-400">
        {label}
      </p>

      <p
        className={`
          mt-2 text-3xl font-semibold
          ${color}
        `}
      >
        {value}
      </p>

    </div>
  );
}

function ValidationCheckRow({
  check,
}) {

  const style =
    checkStyles[check.status]
    || checkStyles.skipped;

  return (

    <div
      className="
        flex flex-wrap
        items-center justify-between
        gap-3
        border-b border-white/5
        py-4
        last:border-b-0
      "
    >

      <div>

        <p className="text-sm font-medium text-zinc-100">
          {check.label}
        </p>

        {(
          check.error_count > 0
          || check.review_count > 0
        ) && (

          <p className="mt-1 text-xs text-zinc-500">

            {check.error_count} errors
            {" · "}
            {check.review_count} review notes

          </p>
        )}

      </div>

      <span
        className={`
          rounded-md
          border
          px-3 py-1
          text-xs font-medium
          ${style.className}
        `}
      >

        {style.label}

      </span>

    </div>
  );
}

function ValidationIssueCard({
  issue,
  onSeek,
}) {

  const isError =
    issue.severity === "error";

  return (

    <div
      className={`
        rounded-xl border p-4

        ${isError
          ? "border-red-500/20 bg-red-500/5"
          : "border-amber-500/20 bg-amber-500/5"
        }
      `}
    >

      <div
        className="
          flex flex-wrap
          items-center justify-between
          gap-2
        "
      >

        <span
          className={`
            text-xs font-semibold

            ${isError
              ? "text-red-400"
              : "text-amber-400"
            }
          `}
        >

          {isError
            ? "Validation error"
            : "Review required"
          }

        </span>

        {issue.scene_number != null && (

          <span className="text-xs text-zinc-400">

            Scene {issue.scene_number}

          </span>
        )}

      </div>

      <p
        className="
          mt-2
          text-sm leading-relaxed
          text-zinc-200
        "
      >
        {issue.message}
      </p>

      <p
        className="
          mt-2
          break-all
          font-mono text-xs
          text-zinc-500
        "
      >

        {issue.code}

      </p>

      {issue.block_id && (

        <p className="mt-1 text-xs text-zinc-400">

          Block: {issue.block_id}

        </p>
      )}

      {issue.segment_id && (

        <p className="mt-1 text-xs text-zinc-400">

          Transcript: {issue.segment_id}

        </p>
      )}

      {Number.isFinite(
        issue.timestamp_seconds
      ) && (

        <div className="mt-3">

          {typeof onSeek === "function" ? (

            <button
              type="button"

              onClick={() =>
                onSeek(issue.timestamp_seconds)
              }

              className="
                rounded-lg
                border border-violet-500/30
                bg-violet-500/10
                px-3 py-2
                text-xs font-medium
                text-violet-300
                transition
                hover:bg-violet-500/20
              "
            >

              View at{" "}
              {formatTimestamp(
                issue.timestamp_seconds
              )}

            </button>

          ) : (

            <p className="text-xs text-zinc-400">

              Timestamp:{" "}
              {formatTimestamp(
                issue.timestamp_seconds
              )}

            </p>
          )}

        </div>
      )}

    </div>
  );
}

export default function ScreenplayValidationPanel({
  videoId,
  onSeek,
}) {

  const [status, setStatus] =
    useState(null);

  const [report, setReport] =
    useState(null);

  const [submitting, setSubmitting] =
    useState(false);

  const [downloading, setDownloading] =
    useState(false);

  const [loadError, setLoadError] =
    useState("");

  const [actionError, setActionError] =
    useState("");

  const [issueFilter, setIssueFilter] =
    useState("all");

  useEffect(() => {

    if (!videoId || submitting) {

      return;
    }

    let active = true;

    let loading = false;

    async function refresh() {

      if (loading) {

        return;
      }

      loading = true;

      try {

        const nextStatus =
          await getScreenplayValidationStatus(
            videoId
          );

        if (!active) {

          return;
        }

        setStatus(nextStatus);

        if (
          nextStatus.status === "completed"
        ) {

          const nextReport =
            await getScreenplayValidationReport(
              videoId
            );

          if (!active) {

            return;
          }

          if (
            nextReport.source_fingerprint
            === nextStatus.source_fingerprint
          ) {

            setReport(nextReport);

          } else {

            setReport(null);
          }

        } else {

          setReport(null);
        }

        setLoadError("");

      } catch (error) {

        if (active) {

          setLoadError(
            getErrorMessage(error)
          );
        }

      } finally {

        loading = false;
      }
    }

    refresh();

    const timer = window.setInterval(
      refresh,
      5000
    );

    return () => {

      active = false;

      window.clearInterval(timer);
    };

  }, [
    videoId,
    submitting,
  ]);

  async function handleValidation() {

    if (!videoId || submitting) {

      return;
    }

    try {

      setSubmitting(true);

      setActionError("");

      const result =
        await validateScreenplay(videoId);

      setReport(result);

    } catch (error) {

      setActionError(
        getErrorMessage(error)
      );

    } finally {

      setSubmitting(false);
    }
  }

  async function handleDownload() {

    if (downloading) {

      return;
    }

    try {

      setDownloading(true);

      setActionError("");

      const blob =
        await downloadScreenplayValidationReport(
          videoId
        );

      const url =
        window.URL.createObjectURL(blob);

      const link =
        document.createElement("a");

      link.href = url;

      link.download =
        "screenplay-validation.json";

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.setTimeout(() => {

        window.URL.revokeObjectURL(url);

      }, 1000);

    } catch (error) {

      setActionError(
        getErrorMessage(error)
      );

    } finally {

      setDownloading(false);
    }
  }

  const currentReport = (
    status?.status === "completed"

    && report?.source_fingerprint
      === status?.source_fingerprint
  )
    ? report
    : null;

  const passed =
    currentReport?.outcome
    === "passed_with_review";

  const visibleIssues = (
    currentReport?.issues || []
  ).filter((issue) => {

    if (issueFilter === "all") {

      return true;
    }

    return issue.severity === issueFilter;
  });

  return (

    <section
      className="
        mt-6
        rounded-2xl
        border border-white/10
        bg-[#14141c]
        p-5 sm:p-6
      "
    >

      {/* Header */}

      <div
        className="
          flex flex-wrap
          items-start
          justify-between
          gap-4
        "
      >

        <div>

          <h2
            className="
              text-xl
              font-semibold
              text-white
            "
          >

            Screenplay Validation

          </h2>

          <p
            className="
              mt-2
              text-sm
              text-zinc-400
            "
          >

            Check screenplay actions, dialogue,
            character references and scene timestamps
            against extracted video evidence.

          </p>

        </div>

        <button
          type="button"

          disabled={
            submitting
            || !status?.can_validate
            || Boolean(loadError)
          }

          onClick={handleValidation}

          className="
            rounded-xl
            bg-violet-600
            px-5 py-3
            text-sm font-semibold
            text-white
            transition
            hover:bg-violet-500
            disabled:cursor-not-allowed
            disabled:opacity-40
          "
        >

          {submitting
            ? "Validating..."
            : status?.status === "outdated"
              ? "Validate Again"
              : "Validate Screenplay"
          }

        </button>

      </div>

      {/* Current processing status */}

      <div
        className="
          mt-5
          rounded-xl
          border border-white/10
          bg-white/[0.03]
          p-4
        "
      >

        <p className="text-xs text-zinc-400">

          Validation status

        </p>

        <p className="mt-1 font-medium text-white">

          {submitting
            ? "Running validation"
            : status?.status
              ?.replaceAll("_", " ")
              ?.toUpperCase()
              || "Checking..."
          }

        </p>

        <p className="mt-2 text-sm text-zinc-400">

          {status?.message
            || "Checking generated screenplay..."
          }

        </p>

      </div>

      {/* Request errors */}

      {(loadError || actionError) && (

        <div
          className="
            mt-4
            rounded-xl
            border border-red-500/30
            bg-red-500/10
            p-4
            text-sm text-red-300
          "
        >

          {actionError || loadError}

        </div>
      )}

      {/* Validation result */}

      {currentReport && (

        <div className="mt-6 space-y-6">

          <div
            className={`
              rounded-xl border p-5

              ${passed
                ? "border-emerald-500/30 bg-emerald-500/5"
                : "border-red-500/30 bg-red-500/5"
              }
            `}
          >

            <h3
              className={`
                text-lg font-semibold

                ${passed
                  ? "text-emerald-400"
                  : "text-red-400"
                }
              `}
            >

              {passed
                ? "Passed — Human Review Required"
                : "Validation Failed"
              }

            </h3>

            <p
              className="
                mt-2
                text-sm leading-relaxed
                text-zinc-300
              "
            >

              {passed
                ? (
                    "The screenplay passed automated "
                    + "source consistency checks. "
                    + "Review the original video before "
                    + "considering the draft final."
                  )
                : (
                    "The screenplay contains inconsistencies. "
                    + "Review the reported errors before "
                    + "using the generated draft."
                  )
              }

            </p>

          </div>

          {/* Statistics */}

          <div
            className="
              grid grid-cols-2
              gap-3
              lg:grid-cols-4
            "
          >

            <SummaryCard
              label="Total checks"

              value={
                currentReport.summary.total_checks
              }
            />

            <SummaryCard
              label="Passed checks"

              value={
                currentReport.summary.passed_checks
              }

              color="text-emerald-400"
            />

            <SummaryCard
              label="Errors"

              value={
                currentReport.summary.error_count
              }

              color="text-red-400"
            />

            <SummaryCard
              label="Review notes"

              value={
                currentReport.summary.review_count
              }

              color="text-amber-400"
            />

          </div>

          {/* Individual checks */}

          <div
            className="
              rounded-xl
              border border-white/10
              p-4
            "
          >

            <h3
              className="
                mb-2
                text-base font-semibold
                text-white
              "
            >

              Validation checks

            </h3>

            {currentReport.checks.map(
              (check) => (

                <ValidationCheckRow
                  key={check.key}
                  check={check}
                />
              )
            )}

          </div>

          {/* Issues and human review instructions */}

          <div>

            <div
              className="
                mb-4
                flex flex-wrap
                items-center
                justify-between
                gap-3
              "
            >

              <h3
                className="
                  text-base font-semibold
                  text-white
                "
              >

                Validation issues

              </h3>

              <select

                value={issueFilter}

                onChange={(event) =>

                  setIssueFilter(
                    event.target.value
                  )
                }

                className="
                  rounded-lg
                  border border-white/10
                  bg-[#1d1d27]
                  px-3 py-2
                  text-sm text-zinc-200
                "
              >

                <option value="all">
                  All issues
                </option>

                <option value="error">
                  Errors only
                </option>

                <option value="review">
                  Review notes only
                </option>

              </select>

            </div>

            <div className="space-y-3">

              {visibleIssues.length > 0 ? (

                visibleIssues.map(
                  (issue, index) => (

                    <ValidationIssueCard

                      key={`
                        ${issue.code}-
                        ${issue.scene_number}-
                        ${issue.block_id}-
                        ${index}
                      `}

                      issue={issue}

                      onSeek={onSeek}

                    />
                  )
                )

              ) : (

                <p
                  className="
                    rounded-xl
                    border border-white/10
                    p-4
                    text-sm text-zinc-400
                  "
                >

                  No issues in this category.

                </p>
              )}

            </div>

          </div>

          {/* Download report */}

          <button
            type="button"

            onClick={handleDownload}

            disabled={
              downloading
              || Boolean(loadError)
            }

            className="
              rounded-xl
              border border-violet-500/30
              bg-violet-500/10
              px-5 py-3
              text-sm font-semibold
              text-violet-300
              transition
              hover:bg-violet-500/20
              disabled:opacity-40
            "
          >

            {downloading
              ? "Downloading..."
              : "Download Validation Report (JSON)"
            }

          </button>

        </div>
      )}

    </section>
  );
}