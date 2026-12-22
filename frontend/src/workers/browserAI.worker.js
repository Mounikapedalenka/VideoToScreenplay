import {
  pipeline,
  env,
  TextStreamer,
} from "@huggingface/transformers";
// =========================================
// MODEL CONFIGURATION
// =========================================

env.allowLocalModels = false;

const MODEL_ID =
  "onnx-community/Qwen2.5-0.5B-Instruct";

let generator = null;
let currentDevice = null;
let busy = false;

// =========================================
// SEND STATUS TO FRONTEND
// =========================================

function sendStatus(message) {
  self.postMessage({
    type: "status",
    message,
  });
}

// =========================================
// INITIALIZE MODEL
// =========================================

async function initializeModel(device) {

  if (generator && currentDevice === device) {
    return generator;
  }

  if (generator) {
    await generator.dispose();

    generator = null;
  }

  currentDevice = null;

  sendStatus("Loading Qwen AI model...");

  generator = await pipeline(
    "text-generation",
    MODEL_ID,
    {
      device,

      dtype: "q4",

      progress_callback: (event) => {

        self.postMessage({
          type: "progress",

          file: event.file || "",

          status: event.status,

          progress: event.progress ?? null,
        });
      },
    }
  );

  currentDevice = device;

  sendStatus("AI model loaded successfully");

  return generator;
}

// =========================================
// GENERATE TEST SCREENPLAY
// =========================================

async function generateScreenplay(device) {

  const model = await initializeModel(device);

  sendStatus("Generating screenplay...");

  const messages = [
    {
      role: "user",
      content:
        "Write one screenplay action sentence about a customer entering a coffee shop.",
    },
  ];

  let streamedText = "";

  const streamer = new TextStreamer(
    model.tokenizer,
    {
      skip_prompt: true,

      callback_function: (text) => {

        streamedText += text;

        console.log("Generated text:", text);

        self.postMessage({
          type: "token",
          text,
        });

      },
    }
  );

  console.time("Screenplay generation");

  const result = await model(
    messages,
    {
      max_new_tokens: 16,

      do_sample: false,

      return_full_text: false,

      streamer,
    }
  );

  console.timeEnd("Screenplay generation");

  console.log("Generation result:", result);

  if (!streamedText.trim()) {

    throw new Error(
      "No screenplay text was generated."
    );

  }

  return streamedText.trim();

}

// =========================================
// HANDLE FRONTEND REQUESTS
// =========================================

self.addEventListener(
  "message",

  async (event) => {

    const { type, device } = event.data;

    if (type !== "generate") {
      return;
    }

    if (busy) {
      return;
    }

    if (!["webgpu", "wasm"].includes(device)) {

      self.postMessage({
        type: "error",
        message: "Unsupported processing device.",
      });

      return;
    }

    busy = true;

    try {

      const screenplay =
        await generateScreenplay(device);

      self.postMessage({
        type: "complete",

        screenplay,

        device,
      });

    } catch (error) {

      self.postMessage({
        type: "error",

        message:
          error.message ||
          "Browser AI processing failed.",
      });

    } finally {

      busy = false;

    }

  }
);