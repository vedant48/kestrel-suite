export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <p className="text-[11px] uppercase tracking-[0.2em] text-dim">{eyebrow}</p> : null}
        <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.025em] sm:text-[26px]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-mist">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
