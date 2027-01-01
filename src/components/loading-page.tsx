/**
 * What a route shows while its server render is in flight.
 *
 * Every suite page reads MongoDB on the server, so a cold navigation used to
 * sit on the old page with no sign of life until the new one arrived. These
 * blocks are the same shapes as the real page, so the layout does not jump
 * when the data lands.
 */
export function LoadingPage({ cards = 4, rows = 6 }: { cards?: number; rows?: number }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Loading
      </p>
      <div className="mb-6 space-y-2.5">
        <div className="skeleton h-2.5 w-24 rounded-sm" />
        <div className="skeleton h-7 w-64 rounded-sm" />
        <div className="skeleton h-3 w-full max-w-md rounded-sm" />
      </div>
      {cards > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: cards }).map((_, index) => (
            <div key={index} className="skeleton h-[104px] rounded-lg" />
          ))}
        </div>
      ) : null}
      <div className="mt-4 overflow-hidden rounded-lg border border-line-soft">
        <div className="skeleton h-11 rounded-none" />
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="skeleton mt-px h-12 rounded-none opacity-60" />
        ))}
      </div>
    </div>
  );
}
