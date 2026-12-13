"use client";

export function ThemeToggle() {
  return (
    <button
      type="button"
      aria-label="Changer de thème"
      title="Thème clair ou sombre"
      className="grid size-8 place-items-center rounded-ctl border border-line bg-card text-muted hover:text-ink"
      onClick={() => {
        const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("ms-theme", next);
        } catch {}
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" />
      </svg>
    </button>
  );
}
