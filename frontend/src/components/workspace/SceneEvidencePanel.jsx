import {
  useState,
} from "react";

function formatTime(seconds) {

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

    `${String(minutes).padStart(2, "0")}:`

    + `${String(remainingSeconds).padStart(2, "0")}.`

    + `${String(milliseconds).padStart(3, "0")}`
  );
}

function extractScenes(result) {

  const items = Array.isArray(result)

    ? result

    : result?.scenes
      ?? result?.items
      ?? [];

  if (!Array.isArray(items)) {

    return [];
  }

  return items

    .filter((scene) =>

      Number.isInteger(scene.scene_number)

      && Number.isFinite(scene.start_time)

      && Number.isFinite(scene.end_time)

      && scene.end_time > scene.start_time
    )

    .sort(
      (first, second) =>
        first.scene_number - second.scene_number
    );
}

function SeekButton({
  seconds,
  onSeek,
  children,
}) {

  return (

    <button

      type="button"

      disabled={
        typeof onSeek !== "function"
        || !Number.isFinite(seconds)
      }

      onClick={() =>
        onSeek(seconds)
      }

      className="
        rounded-lg border
        border-violet-500/20
        bg-violet-500/10
        px-3 py-2 text-xs
        text-violet-300
        hover:bg-violet-500/20
        disabled:opacity-40
      "
    >

      {children || formatTime(seconds)}

    </button>
  );
}

export default function SceneEvidencePanel({

  integration,

  detectedScenes,

  onSeek,

}) {

  const [selectedNumber, setSelectedNumber] =
    useState(null);

  const integratedData = integration?.ok

    ? integration.data

    : null;

  const scenes = extractScenes(

    integratedData

      ?? (
        detectedScenes?.ok

          ? detectedScenes.data

          : null
      )
  );

  const selected = scenes.find(

    (scene) =>
      scene.scene_number === selectedNumber

  ) ?? scenes[0];

  const visual = selected?.visual;

  const characters =
    selected?.characters ?? [];

  const objects =
    selected?.objects ?? [];

  const transcriptMap = new Map(

    (integratedData?.dialogue ?? [])

      .map((segment) => [
        segment.segment_id,
        segment,
      ])
  );

  const dialogue = (

    selected?.dialogue_refs ?? []

  ).map((reference) => ({

    reference,

    segment: transcriptMap.get(
      reference.segment_id
    ),

  })).filter(
    (item) => Boolean(item.segment)
  );

  function selectScene(scene) {

    setSelectedNumber(
      scene.scene_number
    );

    if (typeof onSeek === "function") {

      onSeek(scene.start_time);
    }
  }

  if (scenes.length === 0) {

    return (

      <div className="sv-page-state">

        <h3>Scene evidence is not available yet</h3>

        <p>

          Complete Stage 6 to view the scene timeline.
          Complete Stage 10 to review combined evidence.

        </p>

        {(integration?.error
          || detectedScenes?.error) && (

          <p className="text-red-300">

            {integration?.error
              || detectedScenes?.error}

          </p>

        )}

      </div>
    );
  }

  return (

    <section className="space-y-5">

      <div>

        <h2 className="text-lg font-semibold">

          Scene timeline

        </h2>

        <p className="mt-1 text-sm text-zinc-400">

          {scenes.length} detected scenes.
          Select a scene to play its starting timestamp.

        </p>

      </div>

      <div className="overflow-x-auto">

        <div

          className="
            flex min-w-full gap-2
            pb-2
          "
        >

          {scenes.map((scene) => {

            const active =
              selected.scene_number
              === scene.scene_number;

            return (

              <button

                type="button"

                key={scene.scene_number}

                aria-pressed={active}

                onClick={() =>
                  selectScene(scene)
                }

                style={{

                  flexGrow:
                    scene.end_time
                    - scene.start_time,

                  flexBasis: "0px",
                }}

                className={`
                  min-w-32 rounded-xl
                  border p-3 text-left
                  transition

                  ${active
                    ? "border-violet-500 bg-violet-500/20"
                    : "border-white/10 bg-[#181821]"
                  }
                `}
              >

                <p
                  className="
                    whitespace-nowrap
                    text-sm font-medium
                  "
                >

                  Scene {scene.scene_number}

                </p>

                <p className="mt-2 whitespace-nowrap text-xs text-zinc-300">

                  {formatTime(
                    scene.start_time
                  )}

                </p>

              </button>
            );
          })}

        </div>

      </div>

      <div
        className="
          rounded-2xl border
          border-white/10
          bg-[#181821] p-5
        "
      >

        <div
          className="
            flex flex-wrap
            items-start justify-between gap-3
          "
        >

          <div>

            <h3 className="text-xl font-semibold">

              Scene {selected.scene_number}

            </h3>

            <p className="mt-1 text-sm text-zinc-400">

              {formatTime(
                selected.start_time
              )}

              {" — "}

              {formatTime(
                selected.end_time
              )}

            </p>

          </div>

          <SeekButton

            seconds={selected.start_time}

            onSeek={onSeek}

          >

            Play scene

          </SeekButton>

        </div>

        {!integratedData ? (

          <div className="mt-5 sv-warning-banner">

            Scene boundaries are available.
            Run Stage 10 to combine object,
            visual and dialogue evidence.

          </div>

        ) : (

          <div className="mt-6 space-y-6">

            {/* Visual description */}

            <div>

              <h4 className="mb-2 font-semibold">

                Visual observations

              </h4>

              <p className="text-sm leading-relaxed text-zinc-300">

                {visual?.parse_status === "parsed"

                  ? (
                      visual.scene_description

                      || "No description available."
                    )

                  : (
                      "Insufficient structured visual "
                      + "evidence for this scene."
                    )
                }

              </p>

              <p className="mt-2 text-xs text-zinc-400">

                Setting:{" "}
                {visual?.setting_type || "Unknown"}

                {" · Location: "}

                {visual?.location_hint || "Unknown"}

              </p>

              <p className="mt-2 text-xs text-amber-400">

                AI observations require human review.

              </p>

            </div>

            {/* Objects and characters */}

            <div className="grid gap-4 md:grid-cols-2">

              <div
                className="
                  rounded-xl border
                  border-white/10 p-4
                "
              >

                <h4 className="mb-3 font-semibold">

                  Detected objects

                </h4>

                {objects.length === 0 ? (

                  <p className="text-sm text-zinc-500">

                    No object observations available.

                  </p>

                ) : (

                  <div className="flex flex-wrap gap-2">

                    {objects.map((object, index) => (

                      <span

                        key={
                          `${object.label}-${index}`
                        }

                        className="
                          rounded-lg bg-violet-500/10
                          px-3 py-2 text-xs
                          text-violet-300
                        "
                      >

                        {object.label}

                        {Number.isInteger(
                          object.peak_count
                        )

                          ? (
                              ` · Peak ${object.peak_count}`
                            )

                          : ""
                        }

                      </span>

                    ))}

                  </div>

                )}

              </div>

              <div
                className="
                  rounded-xl border
                  border-white/10 p-4
                "
              >

                <h4 className="mb-3 font-semibold">

                  Character tracks

                </h4>

                {characters.length === 0 ? (

                  <p className="text-sm text-zinc-500">

                    No character tracks available.

                  </p>

                ) : (

                  <div className="space-y-3">

                    {characters.map((character) => (

                      <div

                        key={character.character_id}

                        className="
                          flex flex-wrap gap-2
                          items-center justify-between
                          rounded-lg
                          bg-white/[0.04] p-3
                        "
                      >

                        <span className="text-xs font-mono text-violet-300">

                          {character.character_id}

                        </span>

                        <SeekButton

                          seconds={
                            character.first_seen
                          }

                          onSeek={onSeek}

                        />

                      </div>

                    ))}

                  </div>

                )}

                <p className="mt-3 text-xs text-zinc-500">

                  Anonymous scene-local tracks,
                  not verified personal identities.

                </p>

              </div>

            </div>

            {/* Visible actions and supporting frames */}

            <div>

              <h4 className="mb-3 font-semibold">

                Visible actions

              </h4>

              <div className="space-y-3">

                {(visual?.visible_actions ?? []).length

                  ? visual.visible_actions.map(
                      (action) => (

                        <div

                          key={action.action_id}

                          className="
                            rounded-xl border
                            border-white/10
                            p-4
                          "
                        >

                          <p className="text-sm text-zinc-200">

                            {action.description}

                          </p>

                          <p className="mt-2 break-words text-xs text-zinc-500">

                            Evidence frames:{" "}

                            {action.evidence_frame_ids
                              ?.join(", ")
                              || "None"}

                          </p>

                        </div>

                      )
                    )

                  : (

                    <p className="text-sm text-zinc-500">

                      No supported action descriptions
                      are available.

                    </p>

                  )
                }

              </div>

            </div>

            <div>

              <h4 className="mb-3 font-semibold">

                Sampled frame timestamps

              </h4>

              <div className="flex flex-wrap gap-2">

                {(visual?.sampled_frames ?? [])
                  .map((frame) => (

                    <SeekButton

                      key={frame.frame_id}

                      seconds={
                        frame.timestamp_seconds
                      }

                      onSeek={onSeek}
                    >

                      {frame.frame_id}
                      {" · "}
                      {formatTime(
                        frame.timestamp_seconds
                      )}

                    </SeekButton>

                  ))}

              </div>

            </div>

            {/* Original Whisper dialogue */}

            <div>

              <h4 className="mb-3 font-semibold">

                Scene dialogue

              </h4>

              {dialogue.length === 0 ? (

                <p className="text-sm text-zinc-500">

                  No transcript segments assigned
                  to this scene.

                </p>

              ) : (

                <div className="space-y-3">

                  {dialogue.map(({
                    segment,
                    reference,
                  }) => (

                    <div

                      key={segment.segment_id}

                      className="
                        rounded-xl border
                        border-white/10
                        bg-[#111118] p-4
                      "
                    >

                      <div className="flex flex-wrap justify-between gap-2">

                        <span className="text-xs text-violet-300">

                          UNKNOWN SPEAKER

                        </span>

                        <SeekButton

                          seconds={
                            reference.overlap_start
                          }

                          onSeek={onSeek}

                        />

                      </div>

                      <p className="mt-3 text-sm leading-relaxed">

                        {segment.text}

                      </p>

                      {!reference.is_primary && (

                        <p className="mt-2 text-xs text-amber-400">

                          Dialogue continues from
                          another scene.

                        </p>

                      )}

                    </div>

                  ))}

                </div>

              )}

            </div>

            {(selected.review_flags ?? []).length > 0 && (

              <div className="sv-warning-banner">

                <strong>Scene review notes</strong>

                <ul className="mt-2 list-disc space-y-1 pl-5">

                  {selected.review_flags.map(
                    (flag, index) => (

                      <li key={index}>

                        {flag}

                      </li>

                    )
                  )}

                </ul>

              </div>

            )}

          </div>

        )}

      </div>

    </section>
  );
}