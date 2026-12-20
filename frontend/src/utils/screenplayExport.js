function safeFilename(title) {

  const cleaned = String(
    title || "Untitled"
  )
    .replace(
      /[<>:"/\\|?*\u0000-\u001F]/g,
      "_"
    )
    .replace(/\s+/g, "-")
    .replace(/[. ]+$/g, "")
    .slice(0, 80);

  return `screenplay-${cleaned || "draft"}`;
}

function downloadBlob(
  content,
  filename,
  mimeType
) {

  const blob = new Blob(
    [content],
    {
      type: mimeType,
    }
  );

  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = url;

  link.download = filename;

  document.body.appendChild(link);

  link.click();

  link.remove();

  window.setTimeout(() => {

    URL.revokeObjectURL(url);

  }, 1000);
}

function prepareText({
  text,
  edited,
  current,
}) {

  const notices = [];

  if (!current) {

    notices.push(
      "SOURCE VERSION NOT CONFIRMED"
    );
  }

  if (edited) {

    notices.push(
      "MANUALLY EDITED DRAFT - NOT AUTOMATICALLY VALIDATED"
    );
  }

  notices.push(
    "HUMAN REVIEW REQUIRED"
  );

  return (
    notices.join("\n")
    + "\n\n"
    + text
  );
}

export function downloadScreenplayText(options) {

  downloadBlob(

    prepareText(options),

    `${safeFilename(options.title)}.txt`,

    "text/plain;charset=utf-8",
  );
}

export function downloadScreenplayJson({

  title,

  videoId,

  generationRunId,

  integrationRunId,

  text,

  edited,

  current,

  originalValidationOutcome,

}) {

  const document = {

    schema_version: "1.0",

    export_type: "screenplay_text_draft",

    title,

    video_id: videoId,

    generation_run_id: generationRunId,

    integration_run_id: integrationRunId,

    manually_edited: edited,

    source_version_confirmed: current,

    review_required: true,

    original_validation_outcome:
      originalValidationOutcome ?? null,

    validation_applies_to:
      "original_generated_screenplay_only",

    screenplay_text: text,

    exported_at:
      new Date().toISOString(),
  };

  downloadBlob(

    JSON.stringify(
      document,
      null,
      2
    ),

    `${safeFilename(title)}.json`,

    "application/json;charset=utf-8",
  );
}

export function printScreenplay(options) {

  const printWindow = window.open(
    "about:blank",
    "_blank"
  );

  if (!printWindow) {

    throw new Error(
      "The browser blocked the print window. "
      + "Allow pop-ups and try again."
    );
  }

  printWindow.opener = null;

  const document = printWindow.document;

  document.title =
    options.title || "Screenplay";

  document.documentElement.lang = "en";

  const style = document.createElement(
    "style"
  );

  style.textContent = `

    @page {
      size: A4;
      margin: 20mm;
    }

    html {
      color-scheme: light;
    }

    body {
      margin: 0;
      background: white;
      color: black;
    }

    pre {
      margin: 0;
      font-family: "Courier New", monospace;
      font-size: 12pt;
      line-height: 1.5;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      tab-size: 4;
    }

  `;

  document.head.appendChild(style);

  const screenplay = document.createElement(
    "pre"
  );

  screenplay.textContent =
    prepareText(options);

  document.body.replaceChildren(
    screenplay
  );

  printWindow.focus();

  printWindow.print();
}