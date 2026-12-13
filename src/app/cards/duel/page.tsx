import type { Metadata } from "next";
import { DuelApp } from "@/components/duel/DuelApp";

export const metadata: Metadata = {
  title: "Хроники Бесконечности — прототип",
  robots: { index: false, follow: false },
};

/** Отдельная страница прототипа карточных боёв (не в навигации сайта) */
export default function DuelPage() {
  return <DuelApp />;
}
