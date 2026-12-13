"use client";

import { setWinter, useWinter } from "@/lib/winter";

/** Кнопка-снежинка в капсуле шапки: включает и выключает зимнее оформление */
export function WinterToggle() {
  const on = useWinter();
  const label = on ? "Выключить зимнее оформление" : "Включить зимнее оформление";
  return (
    <button
      type="button"
      className="ib agw-tg"
      onClick={() => setWinter(!on)}
      aria-pressed={on}
      aria-label={label}
      data-tip={on ? "Зима: вкл" : "Зима: выкл"}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5" />
        <path d="M9.6 4.2 12 6.3l2.4-2.1M9.6 19.8 12 17.7l2.4 2.1M4.3 10.6l3.1-.6-1-3M19.7 13.4l-3.1.6 1 3M4.3 13.4l3.1.6-1 3M19.7 10.6l-3.1-.6 1-3" />
      </svg>
    </button>
  );
}
