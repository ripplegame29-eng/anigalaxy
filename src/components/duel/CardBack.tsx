import type { CSSProperties } from "react";
import { lookFilter, type ShopItem } from "@/lib/cards/duel-shop";

/** Рубашка карты: тёмное поле с гербом AniGalaxy под рамкой; оттенок задаёт look из магазина */
export function CardBack({ look, className = "", style }: { look?: ShopItem["look"]; className?: string; style?: CSSProperties }) {
  return (
    <div className={`cbk ${className}`} style={{ ...style, filter: look ? lookFilter(look) : undefined }} aria-hidden>
      <svg className="cbk-art" viewBox="0 0 100 125" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="cbkbg" cx="50%" cy="44%" r="70%">
            <stop offset="0" stopColor="#2a56c8" />
            <stop offset=".55" stopColor="#10255e" />
            <stop offset="1" stopColor="#060d24" />
          </radialGradient>
          <linearGradient id="cbkst" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#7fb0ff" />
          </linearGradient>
        </defs>
        <rect width="100" height="125" fill="url(#cbkbg)" />
        <rect x="2.2" y="2.2" width="95.6" height="120.6" rx="6" fill="none" stroke="url(#cbkst)" strokeWidth="1.6" />
        <rect x="5.4" y="5.4" width="89.2" height="114.2" rx="4" fill="none" stroke="rgba(160,200,255,.5)" strokeWidth=".5" />
        <g fill="#cfe0ff">
          {[[9, 9], [91, 9], [9, 116], [91, 116]].map(([x, y]) => (
            <path key={`${x}${y}`} d={`M${x} ${y - 3.2} l2.4 3.2 -2.4 3.2 -2.4 -3.2z`} />
          ))}
        </g>
        <g fill="none" stroke="rgba(150,190,255,.35)" strokeWidth=".5">
          <circle cx="50" cy="60" r="34" />
          <circle cx="50" cy="60" r="27" strokeDasharray="1.2 2.2" />
          <circle cx="50" cy="60" r="19" />
        </g>
        <g stroke="rgba(150,190,255,.18)" strokeWidth=".4">
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            return <line key={i} x1={50 + Math.cos(a) * 19} y1={60 + Math.sin(a) * 19} x2={50 + Math.cos(a) * 34} y2={60 + Math.sin(a) * 34} />;
          })}
        </g>
        <path d="M50 28 L55.5 54.5 L82 60 L55.5 65.5 L50 92 L44.5 65.5 L18 60 L44.5 54.5Z" fill="url(#cbkst)" opacity=".95" />
        <path d="M50 42 L53 57 L58 60 L53 63 L50 78 L47 63 L42 60 L47 57Z" fill="#0d1f55" opacity=".55" />
        <circle cx="50" cy="60" r="3.2" fill="#fff" />
        <g fill="#9cc2ff">
          <path d="M50 12 l2 3 -2 3 -2 -3z" />
          <path d="M50 107 l2 3 -2 3 -2 -3z" />
        </g>
        <text x="50" y="104" textAnchor="middle" fontSize="5" fontWeight="900" letterSpacing="1.4" fill="#cfe0ff" opacity=".85" fontFamily="sans-serif">
          ANIGALAXY
        </text>
      </svg>
      { }
    </div>
  );
}
