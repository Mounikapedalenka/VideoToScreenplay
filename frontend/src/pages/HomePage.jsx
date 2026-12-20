import {
  ArrowRight,
  ArrowDown,
  Video,
  ScanLine,
  ScanFace,
  BrainCircuit,
  AudioLines,
  FileText,
  Sparkles,
  Clapperboard,
  ShieldCheck,
} from "lucide-react";

import FeatureCard from "../components/FeatureCard";
import { Link } from "react-router-dom";
const features = [
  {
    icon: Video,
    title: "Video Processing",
    description:
      "Extract important frames, timestamps and video metadata using OpenCV and FFmpeg.",
  },

  {
    icon: ScanLine,
    title: "Scene Detection",
    description:
      "Identify shot boundaries and organize video content into meaningful scenes.",
  },

  {
    icon: ScanFace,
    title: "Character & Object Detection",
    description:
      "Detect people and objects using YOLO and maintain tracking IDs with ByteTrack.",
  },

  {
    icon: BrainCircuit,
    title: "Video Understanding",
    description:
      "Analyze visual content and understand observable actions using Vision-Language Models.",
  },

  {
    icon: AudioLines,
    title: "Dialogue Extraction",
    description:
      "Transcribe audible speech and generate timestamped dialogue using Whisper.",
  },

  {
    icon: FileText,
    title: "Screenplay Generation",
    description:
      "Convert structured video evidence into an editable and properly formatted screenplay.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero Section */}
<Link
  to="/upload"

  className="inline-flex items-center
             justify-center rounded-xl
             bg-violet-600 px-7 py-4
             font-semibold text-white
             transition
             hover:bg-violet-500"
>
  Upload Your Video
</Link>
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute left-1/2
                     top-0 h-[500px] w-[700px]
                     -translate-x-1/2 rounded-full
                     bg-violet-700/15 blur-[130px]"
        />

        <div
          className="relative mx-auto max-w-7xl
                     px-6 py-24 text-center md:py-32"
        >
          <div
            className="mb-8 inline-flex items-center
                       gap-2 rounded-full border
                       border-violet-500/20
                       bg-violet-500/10 px-4 py-2
                       text-xs text-violet-300"
          >
            <Sparkles size={15} />

            Multimodal Artificial Intelligence
          </div>

          <h2
            className="mx-auto max-w-5xl text-5xl
                       font-bold leading-tight
                       tracking-tight md:text-7xl"
          >
            Every video has a story.

            <span
              className="mt-2 block bg-gradient-to-r
                         from-violet-400 via-purple-400
                         to-indigo-400 bg-clip-text
                         text-transparent"
            >
              Turn it into a screenplay.
            </span>
          </h2>

          <p
            className="mx-auto mt-7 max-w-2xl text-base
                       leading-8 text-zinc-400 md:text-lg"
          >
            Transform video content into structured
            screenplays using computer vision, speech
            recognition and generative AI.
          </p>

          <div
            className="mt-10 flex flex-wrap
                       justify-center gap-4"
          >
            <a
              href="#pipeline"
              className="inline-flex items-center gap-2
                         rounded-xl bg-violet-600 px-6 py-3.5
                         font-medium transition
                         hover:bg-violet-500"
            >
              Explore AI Pipeline
              <ArrowRight size={18} />
            </a>

            <a
              href="http://127.0.0.1:8000/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2
                         rounded-xl border border-white/15
                         bg-white/5 px-6 py-3.5
                         font-medium hover:bg-white/10"
            >
              API Documentation
            </a>
          </div>

          <div
            className="mt-8 flex items-center
                       justify-center gap-2 text-xs text-zinc-500"
          >
            <ShieldCheck size={15} />

            Evidence-grounded screenplay generation
          </div>
        </div>
      </section>

      {/* Workflow Preview */}

      <section className="mx-auto max-w-5xl px-6 pb-20">
        <div
          className="grid items-center gap-6 rounded-3xl
                     border border-white/10 bg-[#11111a]
                     p-8 md:grid-cols-[1fr_auto_1fr_auto_1fr]"
        >
          <WorkflowItem
            icon={Video}
            title="Video Input"
            description="MP4 video content"
          />

          <ArrowRight
            className="hidden text-zinc-600 md:block"
          />

          <ArrowDown
            className="mx-auto text-zinc-600 md:hidden"
          />

          <WorkflowItem
            icon={BrainCircuit}
            title="AI Analysis"
            description="Visual and audio processing"
          />

          <ArrowRight
            className="hidden text-zinc-600 md:block"
          />

          <ArrowDown
            className="mx-auto text-zinc-600 md:hidden"
          />

          <WorkflowItem
            icon={Clapperboard}
            title="Screenplay"
            description="Structured script output"
          />
        </div>
      </section>

      {/* AI Pipeline Section */}

      <section
        id="pipeline"
        className="mx-auto max-w-7xl scroll-mt-10
                   px-6 pb-24"
      >
        <div className="mb-12 text-center">
          <p
            className="mb-3 text-xs font-semibold
                       tracking-[0.3em] text-violet-400"
          >
            THE TECHNOLOGY
          </p>

          <h2 className="text-3xl font-bold md:text-4xl">
            Intelligent Video Analysis Pipeline
          </h2>

          <p className="mt-4 text-zinc-400">
            Six core AI capabilities working together.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, index) => (
            <FeatureCard
              key={feature.title}
              {...feature}
              number={String(index + 1).padStart(2, "0")}
            />
          ))}
        </div>
      </section>

      {/* Development Status */}

      <section className="mx-auto max-w-5xl px-6 pb-24">
        <div
          className="rounded-2xl border border-violet-500/20
                     bg-violet-500/5 p-8 text-center"
        >
          <span
            className="inline-block rounded-full
                       bg-violet-500/10 px-4 py-2
                       text-xs font-medium text-violet-300"
          >
            DEVELOPMENT BUILD
          </span>

          <h2 className="mt-5 text-2xl font-bold">
        Stage 6 — Scene Detection
          </h2>

          <p
            className="mx-auto mt-4 max-w-xl
                       text-sm leading-7 text-zinc-400"
          >
Detect visual scene transitions,
generate timestamped scene boundaries,
and explore videos using an interactive
scene timeline.
          </p>
        </div>
      </section>
    </>
  );
}

function WorkflowItem({
  icon: Icon,
  title,
  description,
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <div
        className="mb-4 flex h-16 w-16 items-center
                   justify-center rounded-2xl
                   bg-violet-500/10 text-violet-400"
      >
        <Icon size={30} />
      </div>

      <h3 className="font-semibold">
        {title}
      </h3>

      <p className="mt-2 text-xs text-zinc-500">
        {description}
      </p>
    </div>
  );
}