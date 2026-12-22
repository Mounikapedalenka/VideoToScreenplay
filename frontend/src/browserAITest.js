const compatibility =
  document.getElementById("compatibility");

const deviceSelect =
  document.getElementById("device");

const generateButton =
  document.getElementById("generate");

const statusText =
  document.getElementById("status");

const progressBar =
  document.getElementById("progress");

const output =
  document.getElementById("output");

// =========================================
// CREATE BROWSER WORKER
// =========================================

const worker = new Worker(
  new URL(
    "./workers/browserAI.worker.js",
    import.meta.url
  ),
  {
    type: "module",
  }
);

// =========================================
// CHECK WEBGPU COMPATIBILITY
// =========================================

async function checkCompatibility() {

  let adapter = null;

  try {

    if (navigator.gpu) {

      adapter =
        await navigator.gpu.requestAdapter();

    }

  } catch (error) {

    console.error(
      "WebGPU detection failed:",
      error
    );

  }

  if (adapter) {

    compatibility.textContent =
      "WebGPU adapter detected. Run the model test to verify compatibility.";

    compatibility.style.color = "#34d399";

    deviceSelect.value = "webgpu";

  } else {

    compatibility.textContent =
      "WebGPU is unavailable. CPU mode can be tested, but may be slower.";

    compatibility.style.color = "#fbbf24";

    deviceSelect.value = "wasm";

    deviceSelect.querySelector(
      'option[value="webgpu"]'
    ).disabled = true;

  }

  generateButton.disabled = false;
}

// =========================================
// HANDLE WORKER RESPONSES
// =========================================

worker.addEventListener(
  "message",

  (event) => {

    const data = event.data;

    switch (data.type) {

      case "status":

        statusText.textContent =
          data.message;

        statusText.style.color = "#a1a1aa";

        break;

      case "progress":

        if (typeof data.progress === "number") {

          progressBar.value =
            Math.min(
              100,
              Math.max(0, data.progress)
            );

          statusText.textContent =
            `Downloading ${data.file}: ${
              Math.round(data.progress)
            }%`;

        }

        break;

      case "complete":

        progressBar.value = 100;

        statusText.textContent =
          `AI generation completed using ${
            data.device
          }`;

        statusText.style.color = "#34d399";

        output.textContent =
          data.screenplay;

        generateButton.disabled = false;

        break;
    
     case "token":

  if (
    output.textContent ===
    "Waiting for AI processing..."
  ) {
    output.textContent = "";
  }

  output.textContent += data.text;

  statusText.textContent =
    "AI is generating text...";

  statusText.style.color = "#34d399";

  break;

      case "error":

        statusText.textContent =
          data.message;

        statusText.style.color = "#f87171";

        generateButton.disabled = false;

        break;

    }

  }
);

worker.addEventListener(
  "error",

  (event) => {

    statusText.textContent =
      event.message ||
      "Unable to initialize browser AI worker.";

    statusText.style.color = "#f87171";

    generateButton.disabled = false;

  }
);

// =========================================
// START GENERATION
// =========================================

generateButton.addEventListener(
  "click",

  () => {

    generateButton.disabled = true;

    progressBar.value = 0;

    output.textContent =
      "Waiting for AI processing...";

    statusText.textContent =
      "Initializing AI model...";

    worker.postMessage({

      type: "generate",

      device: deviceSelect.value,

    });

  }
);

// =========================================
// CLEANUP
// =========================================

window.addEventListener(
  "pagehide",

  () => {

    worker.terminate();

  }
);

checkCompatibility();