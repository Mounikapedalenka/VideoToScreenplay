import {
  useEffect,
  useState,
} from "react";

import {
  buildSceneIntegration,
  getSceneIntegrationStatus,
  getSceneIntegrationResult,
} from "../services/sceneIntegrationService";


const formatTime = (seconds = 0) => {

  const total = Math.max(
    0,
    Math.round(
      (Number(seconds) || 0) * 100
    )
  );

  const minutes = Math.floor(
    total / 6000
  );

  const secs = Math.floor(
    (total % 6000) / 100
  );

  const hundredths = total % 100;

  return (
    String(minutes).padStart(2, "0")
    + ":"
    + String(secs).padStart(2, "0")
    + "."
    + String(hundredths).padStart(2, "0")
  );
};


const getErrorMessage = (error) => {

  const data = error?.response?.data;

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  return (
    data?.message
    || error?.message
    || "Scene integration request failed."
  );
};


const formatConfidence = (confidence) => (
  `${Math.round(confidence * 100)}%`
);


const REVIEW_LABELS = {
  visual_output_unparsed:
    "Visual output could not be parsed",

  scene_description_unavailable:
    "Scene description unavailable",

  visual_observations_unverified:
    "Visual observations require review",

  character_tracks_unverified:
    "Character tracks require review",

  object_detections_unverified:
    "Object detections require review",

  dialogue_requires_listening_review:
    "Dialogue requires listening review",

  speaker_identity_unknown:
    "Speaker identity unknown",
};


function IntegratedSceneCard({
  scene,
  dialogueMap,
  onSeek,
}) {

  const evidenceMap = new Map(
    scene.visual.sampled_frames.map(
      (frame) => [
        frame.frame_id,
        frame,
      ]
    )
  );


  return (

    <article
      className="
        rounded-2xl
        border border-white/10
        bg-[#191922]
        p-5
      "
    >

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h3 className="text-lg font-semibold text-white">

            Scene {scene.scene_number}

          </h3>

          <p className="mt-1 text-sm text-slate-400">

            {formatTime(scene.start_time)}

            {" — "}

            {formatTime(scene.end_time)}

          </p>

        </div>

        <button
          type="button"
          onClick={() =>
            onSeek?.(scene.start_time)
          }
          className="
            rounded-lg
            border border-violet-500/30
            bg-violet-500/10
            px-4 py-2
            text-sm text-violet-300
            hover:bg-violet-500/20
          "
        >

          Play scene

        </button>

      </div>


      <div className="mt-4 flex flex-wrap gap-2">

        <span
          className="
            rounded-full
            bg-violet-500/10
            px-3 py-1
            text-xs capitalize
            text-violet-300
          "
        >

          {scene.visual.setting_type}

        </span>

        <span
          className="
            rounded-full
            bg-amber-500/10
            px-3 py-1
            text-xs text-amber-300
          "
        >

          Review required

        </span>

      </div>


      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">

        {[
          {
            label: "Duration",
            value: `${scene.duration_seconds.toFixed(2)}s`,
          },

          {
            label: "Characters",
            value: scene.characters.length,
          },

          {
            label: "Object categories",
            value: scene.objects.length,
          },

          {
            label: "Dialogue references",
            value: scene.dialogue_refs.length,
          },
        ].map(
          (item) => (

            <div
              key={item.label}
              className="rounded-xl bg-white/5 p-3"
            >

              <p className="text-xs text-slate-400">

                {item.label}

              </p>

              <p className="mt-1 text-lg font-semibold text-white">

                {item.value}

              </p>

            </div>

          )
        )}

      </div>


      <div className="mt-5">

        <h4 className="mb-2 text-sm font-medium text-white">

          Possible location

        </h4>

        <p className="text-sm text-slate-300">

          {scene.visual.location_hint || "Unknown"}

        </p>

        <p className="mt-1 text-xs text-slate-400">

          Time of day: Unknown

        </p>

      </div>


      <div
        className="
          mt-5 rounded-xl
          border border-white/10
          bg-white/5 p-4
        "
      >

        <h4 className="mb-2 font-medium text-white">

          Visual description candidate

        </h4>

        <p className="whitespace-pre-wrap text-sm leading-7 text-slate-300">

          {scene.visual.scene_description
            || "No structured scene description available."}

        </p>

      </div>


      <h4 className="mb-3 mt-6 font-medium text-white">

        Character observations

      </h4>


      {scene.characters.length === 0 ? (

        <p className="text-sm text-slate-400">

          No character tracks recorded.

        </p>

      ) : (

        <div className="grid gap-3 sm:grid-cols-2">

          {scene.characters.map(
            (character) => (

              <div
                key={character.character_id}
                className="
                  rounded-xl
                  border border-white/10
                  bg-white/5
                  p-4
                "
              >

                <div className="flex items-center justify-between gap-3">

                  <p className="font-medium text-white">

                    {character.character_id}

                  </p>

                  <span className="text-xs text-violet-300">

                    {formatConfidence(
                      character.confidence
                    )}

                  </span>

                </div>

                <p className="mt-1 text-xs text-slate-400">

                  Anonymous person track

                </p>

                <button
                  type="button"
                  onClick={() =>
                    onSeek?.(
                      character.first_seen
                    )
                  }
                  className="mt-3 text-xs text-violet-300 hover:underline"
                >

                  First seen:

                  {" "}

                  {formatTime(character.first_seen)}

                </button>

              </div>

            )
          )}

        </div>

      )}


      <h4 className="mb-3 mt-6 font-medium text-white">

        Object observations

      </h4>


      {scene.objects.length === 0 ? (

        <p className="text-sm text-slate-400">

          No objects recorded.

        </p>

      ) : (

        <div className="flex flex-wrap gap-2">

          {scene.objects.map(
            (object) => (

              <span
                key={object.label}
                className="
                  rounded-lg
                  border border-emerald-500/20
                  bg-emerald-500/10
                  px-3 py-2
                  text-sm capitalize
                  text-emerald-300
                "
              >

                {object.label}

                {" · "}

                {formatConfidence(
                  object.confidence
                )}

              </span>

            )
          )}

        </div>

      )}


      <h4 className="mb-3 mt-6 font-medium text-white">

        Visible action candidates

      </h4>


      {scene.visual.visible_actions.length === 0 ? (

        <p className="text-sm text-slate-400">

          No structured action candidates.

        </p>

      ) : (

        <div className="space-y-3">

          {scene.visual.visible_actions.map(
            (action) => (

              <div
                key={action.action_id}
                className="
                  rounded-xl
                  border border-white/10
                  bg-white/5
                  p-4
                "
              >

                <p className="text-xs text-slate-500">

                  {action.action_id}

                </p>

                <p className="mt-1 text-sm leading-6 text-white">

                  {action.description}

                </p>

                <div className="mt-3 flex flex-wrap gap-2">

                  {action.evidence_frame_ids.map(
                    (frameId, index) => {

                      const frame = evidenceMap.get(
                        frameId
                      );

                      if (!frame) {
                        return null;
                      }

                      return (

                        <button
                          key={`${frameId}-${index}`}
                          type="button"
                          onClick={() =>
                            onSeek?.(
                              frame.timestamp_seconds
                            )
                          }
                          className="
                            rounded-md
                            bg-violet-500/10
                            px-2 py-1
                            text-xs text-violet-300
                            hover:bg-violet-500/20
                          "
                        >

                          {frameId}

                          {" · "}

                          {formatTime(
                            frame.timestamp_seconds
                          )}

                        </button>

                      );

                    }
                  )}

                </div>

              </div>

            )
          )}

        </div>

      )}


      <h4 className="mb-3 mt-6 font-medium text-white">

        Dialogue

      </h4>


      {scene.dialogue_refs.length === 0 ? (

        <p className="text-sm text-slate-400">

          No dialogue linked to this scene.

        </p>

      ) : (

        <div className="space-y-3">

          {scene.dialogue_refs.map(
            (reference) => {

              const segment = dialogueMap.get(
                reference.segment_id
              );

              if (!segment) {
                return null;
              }

              return (

                <div
                  key={reference.segment_id}
                  className="
                    rounded-xl
                    border border-white/10
                    bg-white/5
                    p-4
                  "
                >

                  <div className="flex flex-wrap justify-between gap-2">

                    <span className="text-xs text-slate-400">

                      {reference.segment_id}

                      {" · "}

                      Unknown speaker

                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        onSeek?.(
                          reference.overlap_start
                        )
                      }
                      className="text-xs text-violet-300 hover:underline"
                    >

                      {formatTime(
                        reference.overlap_start
                      )}

                      {" — "}

                      {formatTime(
                        reference.overlap_end
                      )}

                    </button>

                  </div>

                  {reference.is_primary ? (

                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white">

                      {segment.text}

                    </p>

                  ) : (

                    <p className="mt-3 text-sm text-slate-400">

                      Continued dialogue from Scene

                      {" "}

                      {segment.primary_scene_number}.

                    </p>

                  )}

                </div>

              );

            }
          )}

        </div>

      )}


      {scene.review_flags.length > 0 && (

        <div
          className="
            mt-5 rounded-xl
            border border-amber-500/20
            bg-amber-500/10
            p-4
          "
        >

          <h4 className="text-sm font-medium text-amber-300">

            Review requirements

          </h4>

          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-300">

            {scene.review_flags.map(
              (flag) => (

                <li key={flag}>

                  {REVIEW_LABELS[flag] || flag}

                </li>

              )
            )}

          </ul>

        </div>

      )}

    </article>

  );
}


export default function SceneIntegrationPanel({
  videoId,
  onSeek,
  onStatusChange,
}) {

  const [integrationStatus, setIntegrationStatus] =
    useState(null);

  const [result, setResult] =
    useState(null);

  const [building, setBuilding] =
    useState(false);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);


  const status = (
    integrationStatus?.status || "loading"
  );


  useEffect(() => {

    onStatusChange?.(status);

  }, [
    status,
    onStatusChange,
  ]);


  useEffect(() => {

    if (!videoId) {
      return undefined;
    }

    let active = true;

    let timer;

    const controller = new AbortController();

    const loadStatus = async () => {

      try {

        const data =
          await getSceneIntegrationStatus(
            videoId,
            controller.signal
          );

        if (!active) {
          return;
        }

        setIntegrationStatus(data);

        setError("");

        if (data.status === "completed") {

          const integratedData =
            await getSceneIntegrationResult(
              videoId,
              controller.signal
            );

          if (active) {

            setResult(integratedData);

          }

          return;
        }

        setResult(null);

        // Automatically update prerequisites
        // while earlier stages are processing.

        if (
          data.status === "blocked"
          || data.status === "ready"
        ) {

          timer = setTimeout(
            loadStatus,
            5000
          );

        }

      } catch (err) {

        if (
          !active
          || controller.signal.aborted
        ) {
          return;
        }

        setError(
          getErrorMessage(err)
        );

      }

    };

    loadStatus();

    return () => {

      active = false;

      clearTimeout(timer);

      controller.abort();

    };

  }, [
    videoId,
    refreshKey,
  ]);


  const handleBuild = async () => {

    if (
      building

      || !integrationStatus?.can_build
    ) {
      return;
    }

    setBuilding(true);

    setError("");

    try {

      const data =
        await buildSceneIntegration(videoId);

      setResult(data);

      setIntegrationStatus(
        (previous) => ({

          ...previous,

          status: "completed",

          can_build: false,

          integration_run_id: (
            data.integration_run_id
          ),

          summary: data.summary,

          message: "Scene integration completed",

        })
      );

      setRefreshKey(
        (previous) => previous + 1
      );

    } catch (err) {

      setError(
        getErrorMessage(err)
      );

    } finally {

      setBuilding(false);

    }

  };


  const handleDownload = () => {

    if (!result) {
      return;
    }

    const blob = new Blob(
      [
        JSON.stringify(
          result,
          null,
          2
        ),
      ],

      {
        type: "application/json",
      }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = (
      `scriptvision-${videoId}-scene-data.json`
    );

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );

  };


  const dialogueMap = new Map(
    (result?.dialogue || []).map(
      (segment) => [
        segment.segment_id,
        segment,
      ]
    )
  );


  return (

    <section
      className="
        mt-6 rounded-2xl
        border border-white/10
        bg-[#13131c]
        p-5 sm:p-6
      "
    >

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="text-xl font-semibold text-white">

            Scene Information Integration

          </h2>

          <p className="mt-1 text-sm text-slate-400">

            Combined scene, visual and audio evidence

          </p>

        </div>

        <span
          className={`
            rounded-full border
            px-3 py-1
            text-sm capitalize

            ${
              status === "completed"
                ? "border-emerald-500/30 text-emerald-400"
                : status === "blocked"
                ? "border-amber-500/30 text-amber-300"
                : "border-violet-500/30 text-violet-300"
            }
          `}
        >

          {building ? "Building" : status}

        </span>

      </div>


      {integrationStatus && (

        <div className="mt-5 space-y-3">

          {integrationStatus.prerequisites.map(
            (item) => (

              <div
                key={item.stage}
                className="
                  flex flex-wrap items-center
                  justify-between gap-2
                  rounded-xl
                  border border-white/10
                  bg-white/5
                  p-3
                "
              >

                <div>

                  <p className="text-sm font-medium text-white">

                    Stage {item.stage} — {item.name}

                  </p>

                </div>

                <span
                  className={`
                    text-xs capitalize

                    ${
                      item.ready
                        ? "text-emerald-400"
                        : "text-amber-300"
                    }
                  `}
                >

                  {item.status}

                </span>

              </div>

            )
          )}

          <p className="text-sm text-slate-400">

            {integrationStatus.message}

          </p>

        </div>

      )}


      {status !== "completed" && (

        <button
          type="button"
          disabled={
            building
            || !integrationStatus?.can_build
          }
          onClick={handleBuild}
          className="
            mt-5 w-full rounded-xl
            bg-violet-600
            py-3
            font-semibold text-white
            hover:bg-violet-500
            disabled:cursor-not-allowed
            disabled:opacity-40
          "
        >

          {building

            ? "Integrating scene information..."

            : status === "outdated"

            ? "Rebuild Scene Information"

            : "Build Integrated Scene Data"

          }

        </button>

      )}


      {error && (

        <div
          className="
            mt-4 rounded-xl
            border border-red-500/20
            bg-red-500/10
            p-4
            text-sm text-red-300
          "
        >

          {error}

        </div>

      )}


      <button
        type="button"
        onClick={() =>
          setRefreshKey(
            (previous) => previous + 1
          )
        }
        className="mt-4 text-sm text-violet-300 hover:underline"
      >

        Refresh integration status

      </button>


      {result && (

        <div className="mt-6 space-y-5">

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">

            {[
              {
                label: "Integrated scenes",
                value: result.summary.scene_count,
              },

              {
                label: "Scene descriptions",
                value: result.summary.scenes_with_description,
              },

              {
                label: "Character tracks",
                value: result.summary.character_track_count,
              },

              {
                label: "Object categories",
                value: result.summary.unique_object_labels.length,
              },

              {
                label: "Action candidates",
                value: result.summary.action_candidate_count,
              },

              {
                label: "Dialogue segments",
                value: result.summary.dialogue_segment_count,
              },
            ].map(
              (item) => (

                <div
                  key={item.label}
                  className="
                    rounded-xl
                    border border-white/10
                    bg-white/5 p-4
                  "
                >

                  <p className="text-xs text-slate-400">

                    {item.label}

                  </p>

                  <p className="mt-2 text-2xl font-semibold text-white">

                    {item.value}

                  </p>

                </div>

              )
            )}

          </div>


          <div
            className="
              rounded-xl
              border border-emerald-500/20
              bg-emerald-500/10
              p-4
              text-sm text-emerald-300
            "
          >

            Structured input is ready for Stage 11.
            AI-generated observations still require review.

          </div>


          <button
            type="button"
            onClick={handleDownload}
            className="
              w-full rounded-xl
              border border-violet-500/30
              bg-violet-500/10
              py-3
              font-semibold text-violet-300
              hover:bg-violet-500/20
            "
          >

            Download Integrated JSON

          </button>


          <details
            className="
              rounded-xl
              border border-white/10
              bg-white/5
              p-4
            "
          >

            <summary className="cursor-pointer font-medium text-white">

              Preview structured JSON

            </summary>

            <pre
              className="
                mt-4 max-h-96
                overflow-auto
                rounded-lg
                bg-[#101018]
                p-4
                text-xs text-slate-300
              "
            >

              {JSON.stringify(
                result,
                null,
                2
              )}

            </pre>

          </details>


          <h3 className="text-lg font-semibold text-white">

            Integrated scene information

          </h3>


          {result.scenes.map(
            (scene) => (

              <IntegratedSceneCard
                key={scene.scene_number}
                scene={scene}
                dialogueMap={dialogueMap}
                onSeek={onSeek}
              />

            )
          )}


          {result.warnings.length > 0 && (

            <details
              className="
                rounded-xl
                border border-amber-500/20
                bg-amber-500/10
                p-4
              "
            >

              <summary className="cursor-pointer text-sm text-amber-300">

                Processing warnings and limitations

              </summary>

              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-300">

                {result.warnings.map(
                  (warning) => (

                    <li key={warning}>

                      {warning}

                    </li>

                  )
                )}

              </ul>

            </details>

          )}

        </div>

      )}

    </section>

  );
}