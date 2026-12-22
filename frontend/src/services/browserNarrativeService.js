export async function extractBrowserAudio(file) {

  if (!(file instanceof Blob)) {

    throw new Error("Select a valid video file.");

  }

  if (file.size > 100 * 1024 * 1024) {

    throw new Error("Maximum file size is 100 MB.");

  }

  const sampleRate = 16000;

  const context = new OfflineAudioContext(
    1,
    1,
    sampleRate
  );

  let decoded;

  try {

    const buffer = await file.arrayBuffer();

    decoded = await context.decodeAudioData(buffer);

  } catch {

    throw new Error(
      "The browser could not decode this video's audio. " +
      "Try another MP4 with a supported audio track."
    );

  }

  if (
    !decoded.length ||
    decoded.duration > 60.5
  ) {

    throw new Error(
      "Invalid audio or audio exceeds 60 seconds."
    );

  }

  if (decoded.sampleRate !== sampleRate) {

    throw new Error("Unexpected audio sample rate.");

  }

  const mono = new Float32Array(decoded.length);

  for (
    let channel = 0;
    channel < decoded.numberOfChannels;
    channel++
  ) {

    const samples = decoded.getChannelData(channel);

    for (let i = 0; i < samples.length; i++) {

      mono[i] +=
        samples[i] / decoded.numberOfChannels;

    }

  }

  return {
    audio: mono,
    sample_rate: sampleRate,
    duration_seconds: decoded.duration,
  };
}


export function runNarrativeWorker(
  payload,
  onUpdate = () => {}
) {

  return new Promise((resolve, reject) => {

    const worker = new Worker(
      new URL(
        "../workers/browserNarrative.worker.js",
        import.meta.url
      ),
      {
        type: "module",
      }
    );

    worker.onmessage = (event) => {

      const message = event.data;

      if (message.type === "complete") {

        worker.terminate();

        resolve(message.data);

        return;
      }

      if (message.type === "error") {

        worker.terminate();

        reject(new Error(message.message));

        return;
      }

      onUpdate(message);

    };

    worker.onerror = (event) => {

      worker.terminate();

      reject(
        new Error(
          event.message || "AI worker failed."
        )
      );

    };

    if (payload.audio instanceof Float32Array) {

      worker.postMessage(
        payload,
        [payload.audio.buffer]
      );

    } else {

      worker.postMessage(payload);

    }

  });
}


export async function transcribeBrowserVideo(
  file,
  language,
  onUpdate
) {

  const extracted = await extractBrowserAudio(file);

  const result = await runNarrativeWorker(
    {
      type: "transcribe",

      audio: extracted.audio,

      language,
    },
    onUpdate
  );

  const segments = result.chunks.map(
    (chunk, index) => {

      const start = chunk.timestamp?.[0];

      const end = chunk.timestamp?.[1];

      return {
        segment_id: index + 1,

        start_seconds:
          Number.isFinite(start)
            ? Math.max(0, start)
            : null,

        end_seconds:
          Number.isFinite(end)
            ? Math.min(
                extracted.duration_seconds,
                end
              )
            : null,

        text: String(chunk.text || "").trim(),
      };

    }
  ).filter((segment) => segment.text);

  return {
    success: true,

    model: result.model,

    duration_seconds: extracted.duration_seconds,

    sample_rate: extracted.sample_rate,

    transcript: result.text.trim(),

    segments,

    speaker_identification: "unavailable",
  };

}