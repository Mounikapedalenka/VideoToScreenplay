import { Clapperboard } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-white/10">
      <div
        className="mx-auto flex max-w-7xl flex-col
                   items-center justify-between gap-4
                   px-6 py-8 text-sm text-zinc-500
                   md:flex-row"
      >
        <div className="flex items-center gap-2">
          <Clapperboard size={18} />

          <span>
            AI Video-to-Screenplay Generator
          </span>
        </div>

        <p>
          Machine Learning · Computer Vision · Generative AI
        </p>

        <span>Version 1.0.0</span>
      </div>
    </footer>
  );
}