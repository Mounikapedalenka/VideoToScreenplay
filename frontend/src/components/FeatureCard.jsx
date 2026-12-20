export default function FeatureCard({
  icon: Icon,
  title,
  description,
  number,
}) {
  return (
    <article
      className="group relative rounded-2xl border
                 border-white/10 bg-[#12121b] p-6
                 transition duration-300
                 hover:-translate-y-1
                 hover:border-violet-500/50"
    >
      <span
        className="absolute right-5 top-5
                   font-mono text-xs text-zinc-600"
      >
        {number}
      </span>

      <div
        className="mb-5 flex h-12 w-12 items-center
                   justify-center rounded-xl
                   bg-violet-500/10 text-violet-400"
      >
        <Icon size={24} />
      </div>

      <h3 className="mb-3 text-lg font-semibold">
        {title}
      </h3>

      <p className="text-sm leading-7 text-zinc-400">
        {description}
      </p>
    </article>
  );
}