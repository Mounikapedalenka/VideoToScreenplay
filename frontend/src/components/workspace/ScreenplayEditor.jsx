import {
  useEffect,
  useState,
} from "react";

import {
  downloadScreenplayText,
  downloadScreenplayJson,
  printScreenplay,
} from "../../utils/screenplayExport";

function readSavedDraft(
  storageKey,
  originalText
) {

  try {

    const raw = localStorage.getItem(
      storageKey
    );

    if (!raw) {

      return null;
    }

    const saved = JSON.parse(raw);

    if (

      saved.source_text === originalText

      && typeof saved.text === "string"

    ) {

      return saved;
    }

    return null;

  } catch {

    return null;
  }
}

export default function ScreenplayEditor({

  videoId,

  draft,

  current = false,

  originalValidationOutcome = null,

}) {

  const originalText =
    draft.screenplay_text;

  const storageKey = (
    `scriptvision:draft:v1:`
    + `${videoId}:`
    + `${draft.generation_run_id}`
  );

  const [saved, setSaved] =
    useState(() =>

      readSavedDraft(
        storageKey,
        originalText
      )
    );

  const [text, setText] =
    useState(() =>
      saved?.text ?? originalText
    );

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const edited =
    text !== originalText;

  const unsaved = (
    text !== (
      saved?.text ?? originalText
    )
  );

  const wordCount = text.trim()

    ? text.trim().split(/\s+/).length

    : 0;

  useEffect(() => {

    if (!unsaved) {

      return;
    }

    function warnBeforeLeaving(event) {

      event.preventDefault();

      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      warnBeforeLeaving
    );

    return () => {

      window.removeEventListener(
        "beforeunload",
        warnBeforeLeaving
      );
    };

  }, [unsaved]);

  function saveDraft() {

    try {

      setError("");

      const newDraft = {

        text,

        source_text: originalText,

        generation_run_id:
          draft.generation_run_id,

        saved_at:
          new Date().toISOString(),
      };

      localStorage.setItem(
        storageKey,
        JSON.stringify(newDraft)
      );

      setSaved(newDraft);

      setMessage(
        "Draft saved in this browser."
      );

    } catch {

      setError(
        "Unable to save locally. "
        + "Download a text or JSON copy instead."
      );
    }
  }

  function resetDraft() {

    if (
      edited

      && !window.confirm(
        "Remove the local edits and restore "
        + "the original generated screenplay?"
      )
    ) {

      return;
    }

    try {

      localStorage.removeItem(
        storageKey
      );

      setSaved(null);

      setText(originalText);

      setError("");

      setMessage(
        "Original screenplay restored."
      );

    } catch {

      setError(
        "Unable to remove the saved draft."
      );
    }
  }

  function exportOptions() {

    return {

      title: draft.title,

      videoId,

      generationRunId:
        draft.generation_run_id,

      integrationRunId:
        draft.integration_run_id,

      text,

      edited,

      current,

      originalValidationOutcome,
    };
  }

  function handleExport(format) {

    try {

      setError("");

      setMessage("");

      if (!text.trim()) {

        throw new Error(
          "The screenplay is empty."
        );
      }

      const options = exportOptions();

      if (format === "txt") {

        downloadScreenplayText(options);

      } else if (format === "json") {

        downloadScreenplayJson(options);

      } else if (format === "pdf") {

        printScreenplay(options);
      }

    } catch (error) {

      setError(
        error.message
        || "Unable to export screenplay."
      );
    }
  }

  return (

    <section className="space-y-5">

      <div
        className="
          flex flex-wrap items-start
          justify-between gap-4
        "
      >

        <div>

          <h2 className="text-xl font-semibold">

            Screenplay editor

          </h2>

          <p className="mt-1 text-sm text-zinc-400">

            {draft.title}

          </p>

        </div>

        <span
          className={`
            rounded-lg border px-3 py-2
            text-xs font-medium

            ${edited

              ? (
                  "border-amber-500/30 "
                  + "bg-amber-500/10 text-amber-400"
                )

              : (
                  "border-violet-500/30 "
                  + "bg-violet-500/10 text-violet-300"
                )
            }
          `}
        >

          {edited

            ? "Edited draft — not validated"

            : "Generated draft — review required"
          }

        </span>

      </div>

      {!current && (

        <div className="sv-warning-banner">

          The current source screenplay could not
          be confirmed. This is a previously loaded
          draft. Review its source before using it.

        </div>

      )}

      {originalValidationOutcome && current && (

        <div
          className="
            rounded-xl border border-white/10
            bg-[#181821] p-4
            text-sm text-zinc-300
          "
        >

          Original generated screenplay:{" "}

          {originalValidationOutcome
            === "passed_with_review"

            ? "Passed with human review required"

            : "Validation failed"
          }

          {edited && (

            <p className="mt-2 text-amber-400">

              This report does not apply to your edits.

            </p>

          )}

        </div>

      )}

      {/* Editor toolbar */}

      <div className="flex flex-wrap gap-2">

        <button

          type="button"

          onClick={saveDraft}

          disabled={!unsaved}

          className="
            sv-button sv-button-primary
          "
        >

          Save local draft

        </button>

        <button

          type="button"

          onClick={resetDraft}

          disabled={
            !edited && !saved
          }

          className="
            sv-button sv-button-secondary
          "
        >

          Restore original

        </button>

      </div>

      {/* Editable screenplay */}

      <textarea

        value={text}

        onChange={(event) => {

          setText(event.target.value);

          setMessage("");

          setError("");
        }}

        aria-label="Screenplay text editor"

        spellCheck={false}

        className="
          min-h-[560px] w-full
          resize-y rounded-xl
          border border-zinc-300
          bg-[#f8f6f0] p-5
          font-mono text-sm
          leading-relaxed text-zinc-900
          sm:p-10
        "

      />

      <div
        className="
          flex flex-wrap
          items-center justify-between
          gap-3 text-sm text-zinc-400
        "
      >

        <span>

          {wordCount} words
          {" · "}
          {text.length} characters

        </span>

        <span
          className={
            unsaved

              ? "text-amber-400"

              : "text-emerald-400"
          }
        >

          {unsaved

            ? "Unsaved changes"

            : saved

              ? "Local draft saved"

              : "Original draft"
          }

        </span>

      </div>

      {saved?.saved_at && (

        <p className="text-xs text-zinc-500">

          Last saved:{" "}

          {new Date(
            saved.saved_at
          ).toLocaleString("en-IN")}

        </p>

      )}

      {message && (

        <div
          role="status"
          className="
            rounded-xl border
            border-emerald-500/20
            bg-emerald-500/10 p-3
            text-sm text-emerald-300
          "
        >

          {message}

        </div>

      )}

      {error && (

        <div

          role="alert"

          className="
            rounded-xl border
            border-red-500/20
            bg-red-500/10 p-3
            text-sm text-red-300
          "
        >

          {error}

        </div>

      )}

      <div className="flex flex-wrap gap-3">

        <button

          type="button"

          disabled={!text.trim()}

          onClick={() =>
            handleExport("txt")
          }

          className="
            sv-button sv-button-secondary
          "
        >

          Download TXT

        </button>

        <button

          type="button"

          disabled={!text.trim()}

          onClick={() =>
            handleExport("json")
          }

          className="
            sv-button sv-button-secondary
          "
        >

          Download JSON

        </button>

        <button

          type="button"

          disabled={!text.trim()}

          onClick={() =>
            handleExport("pdf")
          }

          className="
            sv-button sv-button-primary
          "
        >

          Print / Save as PDF

        </button>

      </div>

      <p className="text-xs leading-relaxed text-zinc-500">

        Local drafts are stored only in this browser.
        They are not uploaded to MongoDB.
        Save or download revisions before leaving
        this project or regenerating the screenplay.

      </p>

    </section>
  );
}