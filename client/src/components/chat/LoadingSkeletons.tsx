export function PanelRowSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-1 px-2 py-1" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex min-h-[72px] items-center gap-3.5 rounded-xl px-3 py-2.5"
        >
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-[#E7EDE9]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="h-3.5 w-32 animate-pulse rounded-full bg-[#E7EDE9]" />
              <div className="h-2.5 w-10 animate-pulse rounded-full bg-[#F2F2F5]" />
            </div>
            <div className="h-3 w-44 animate-pulse rounded-full bg-[#F2F2F5]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageListSkeletons() {
  const bubbles = [
    { own: false, width: "w-56" },
    { own: true, width: "w-44" },
    { own: false, width: "w-64" },
    { own: true, width: "w-52" },
    { own: false, width: "w-40" },
  ];

  return (
    <div className="space-y-5 py-4" aria-busy="true" aria-label="Loading messages">
      {bubbles.map((b, idx) => (
        <div
          key={idx}
          className={`flex items-end gap-2.5 ${
            b.own ? "flex-row-reverse" : "flex-row"
          }`}
        >
          <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-[#E7EDE9]" />
          <div
            className={`h-14 ${b.width} animate-pulse rounded-[18px] ${
              b.own ? "bg-[#EDE7FF]" : "bg-[#F2F2F5]"
            }`}
          />
        </div>
      ))}
    </div>
  );
}

export function ChannelPostSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div
      className="mx-auto max-w-2xl space-y-4"
      aria-busy="true"
      aria-label="Loading posts"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[#E7EDE9] bg-white p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-28 animate-pulse rounded-full bg-[#E7EDE9]" />
            <div className="h-2.5 w-20 animate-pulse rounded-full bg-[#F2F2F5]" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-full animate-pulse rounded-full bg-[#F2F2F5]" />
            <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-[#F2F2F5]" />
          </div>
        </div>
      ))}
    </div>
  );
}
