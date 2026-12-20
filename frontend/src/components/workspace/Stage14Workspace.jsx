import {
  useState,
} from "react";

import {
  RefreshCw,
} from "lucide-react";

import useWorkspace from
  "../../hooks/useWorkspace";

import PipelineProgress from
  "./PipelineProgress";

import SceneEvidencePanel from
  "./SceneEvidencePanel";
import ScreenplayEditor from
  "./ScreenPlayEditor";

export default function Stage14Workspace({

  videoId,

  onSeek,

}) {

  const {
    snapshot,
    loading,
    refresh,
  } = useWorkspace(videoId);

  const [activeTab, setActiveTab] =
    useState("evidence");

  const draft =
    snapshot?.draft;

  const validation =
    snapshot?.statuses?.[12]?.data;

  const validationMatchesDraft = Boolean(

    snapshot?.draftCurrent

    && draft

    && validation?.status === "completed"

    && validation.generation_run_id
      === draft.generation_run_id

    && validation.integration_run_id
      === draft.integration_run_id
  );

  const validationOutcome = (
    validationMatchesDraft

      ? validation.outcome

      : null
  );

  const tabs = [

    {
      key: "evidence",
      label: "Scene evidence",
    },

    {
      key: "editor",
      label: "Screenplay editor",
    },
  ];

  if (loading) {

    return (

      <div className="sv-page-state mt-6">

        <RefreshCw

          size={24}

          className="sv-spinner"

        />

        <p>Loading project workspace...</p>

      </div>
    );
  }

  return (

    <section className="my-6 space-y-6">

      <div
        className="
          flex flex-wrap
          items-center justify-between
          gap-3
        "
      >

        <div>

          <h2 className="text-xl font-semibold">

            Project processing workspace

          </h2>

          {snapshot?.checkedAt && (

            <p className="mt-1 text-xs text-zinc-500">

              Status checked at{" "}

              {snapshot.checkedAt
                .toLocaleTimeString("en-IN")}

            </p>

          )}

        </div>

        <button

          type="button"

          onClick={refresh}

          className="
            sv-button sv-button-secondary
          "
        >

          <RefreshCw size={16} />

          Refresh status

        </button>

      </div>

      {snapshot?.error && (

        <div className="sv-warning-banner">

          {snapshot.error}

        </div>

      )}

      {/* Unified Stage 5–12 progress */}

      <PipelineProgress

        statuses={
          snapshot?.statuses ?? {}
        }

      />

      {/* Scene review and editing */}

      <div
        className="
          rounded-2xl border
          border-white/10
          bg-[#14141c] p-4 sm:p-6
        "
      >

        <nav

          aria-label="Workspace sections"

          className="
            mb-6 flex flex-wrap
            gap-2 border-b
            border-white/10 pb-4
          "
        >

          {tabs.map((tab) => (

            <button

              key={tab.key}

              type="button"

              aria-pressed={
                activeTab === tab.key
              }

              onClick={() =>
                setActiveTab(tab.key)
              }

              className={`
                rounded-lg px-4 py-2
                text-sm font-medium

                ${activeTab === tab.key

                  ? (
                      "bg-violet-600 "
                      + "text-white"
                    )

                  : (
                      "bg-white/5 "
                      + "text-zinc-400 "
                      + "hover:bg-white/10"
                    )
                }
              `}
            >

              {tab.label}

            </button>

          ))}

        </nav>

        {/* Both sections remain mounted while switching
            tabs, preserving unsaved editor changes. */}

        <div hidden={activeTab !== "evidence"}>

          <SceneEvidencePanel

            integration={
              snapshot?.integration
            }

            detectedScenes={
              snapshot?.detectedScenes
            }

            onSeek={onSeek}

          />

        </div>

        <div hidden={activeTab !== "editor"}>

          {draft
            && typeof draft.screenplay_text === "string"

            ? (

              <ScreenplayEditor

                key={
                  draft.generation_run_id
                }

                videoId={videoId}

                draft={draft}

                current={
                  snapshot.draftCurrent
                }

                originalValidationOutcome={
                  validationOutcome
                }

              />

            )

            : (

              <div className="sv-page-state">

                <h3>No screenplay available yet</h3>

                <p>

                  Complete Stage 10 and generate
                  a screenplay using Stage 11.

                </p>

                {snapshot?.screenplay?.error && (

                  <p className="text-red-300">

                    {snapshot.screenplay.error}

                  </p>

                )}

              </div>

            )
          }

        </div>

      </div>

      <p className="text-xs text-zinc-500">

        Use the existing processing panels below
        to start each AI stage. This workspace
        retrieves their current results and status.

      </p>

    </section>
  );
}