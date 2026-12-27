type Props = {
  selected: boolean;
  className?: string;
};

export function PhotoSelectionIndicator({ selected, className = "" }: Props) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none flex h-7 w-7 items-center justify-center rounded-full border ${
        selected
          ? "border-white bg-white text-neutral-950"
          : "border-white/80 bg-black/50 text-white"
      } ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
        {selected ? (
          <path
            d="m6.5 12.5 3.7 3.7 7.3-8"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <circle
            cx="12"
            cy="12"
            r="8.5"
            stroke="currentColor"
            strokeWidth="1.8"
          />
        )}
      </svg>
    </span>
  );
}
