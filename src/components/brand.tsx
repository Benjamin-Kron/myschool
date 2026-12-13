export function Logo({ size = 34 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[10px] text-white shadow-lift"
      style={{ width: size, height: size, background: "linear-gradient(135deg,#5b6cff,#2a3bb5 60%,#d6406a)" }}
    >
      <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 3 1 8l11 5 9-4.1V15h2V8L12 3Zm-6 8.6V16c0 1.7 2.7 3.5 6 3.5s6-1.8 6-3.5v-4.4l-6 2.7-6-2.7Z" />
      </svg>
    </span>
  );
}
