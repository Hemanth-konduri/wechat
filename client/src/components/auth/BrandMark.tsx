export function BrandMark() {
  return (
    <div className="inline-flex items-center justify-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#161618] text-white">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 6.5C4 5.12 5.12 4 6.5 4h11C18.88 4 20 5.12 20 6.5v8c0 1.38-1.12 2.5-2.5 2.5H10l-4.5 3.5V17H6.5C5.12 17 4 15.88 4 14.5v-8Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="text-sm font-semibold tracking-tight text-neutral-900">
        WeChat
      </span>
    </div>
  );
}
