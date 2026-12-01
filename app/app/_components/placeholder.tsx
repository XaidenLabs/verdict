export function Placeholder({
  title,
  purpose,
  nextStep,
}: {
  title: string;
  purpose: string;
  nextStep: string;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-6 py-24 sm:px-10">
      <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
        {title}
      </h1>
      <p className="mt-4 max-w-xl text-base leading-7 text-zinc-600 dark:text-zinc-400">
        {purpose}
      </p>
      <p className="mt-8 rounded-xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
        Not wired up yet — {nextStep}
      </p>
    </div>
  );
}
