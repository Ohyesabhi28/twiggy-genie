import { useId } from "react";

const illustrations = {
  spicy: <>
    <path d="M3 33Q17 30 21 13C24 4 37 8 35 17 32 31 16 38 3 35Q1 34 3 33"/>
    <path fill="#c92523" d="M3 35Q27 33 33 12C42 22 19 40 3 35"/>
    <path fill="#208647" d="M20 13q3-6 10-5 1-6 7-6l1 4q-5 0-5 5 4 2 3 9l-5-5-4 2-1-4Z"/>
    <path d="M23 17q-2 6-7 10" fill="none" stroke="#ffb278" strokeWidth="3" strokeLinecap="round"/>
    <path className="pepperSpark" fill="#ff9900" d="m11 6 2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM4 17l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>
  </>,
  lunch: <>
    <path fill="#258147" d="M18 21C7 21 0 16 4 7c8-1 14 5 14 14M20 20C18 7 28 2 36 5q1 15-16 15"/>
    <path fill="#93cd39" d="M5 21Q-1 13 9 13 6 5 15 8q6-10 10 1l-3 11Z"/>
    <path d="M8 10l5 7" stroke="#e2f799" strokeWidth="1.8" strokeLinecap="round"/>
    <g className="tomato">
      <circle fill="#ff5533" cx="16" cy="16" r="6"/>
      <circle cx="14" cy="14" r="1.6" fill="#ffcb99"/>
    </g>
    <g className="cucumber">
      <circle fill="#fff1aa" stroke="#60ae39" strokeWidth="3" cx="29" cy="16" r="6"/>
      <path d="m30 9-3 5" stroke="#e2f799" strokeWidth="1.8" strokeLinecap="round"/>
    </g>
    <path d="M2 19h36c0 22-36 22-36 0"/>
    <path fill="#ed6818" d="M3 23q12 16 30 3l4-3q-4 12-13 12v2h-9v-2Q6 33 3 23"/>
    <rect fill="#ffcf62" x="1" y="18" width="38" height="4" rx="2"/>
    <path d="M9 24q1 3 4 4" stroke="#fff5ba" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
  </>,
  dessert: <>
    <path fill="#773925" d="M3 15 37 18V32Q34 36 27 37L3 31Z"/>
    <path fill="#b65b35" d="m3 15 24 6v16L3 31Z"/>
    <path fill="#ffe49c" d="m3 23 24 6 10-4v4l-10 4-24-6Z"/>
    <path d="m3 14 34 2v6l-5 2q-1 7-5 3l-1-3-6-1q-4 6-6-2L3 18Z"/>
    <path fill="#ffa8bd" d="M3 14 25 7q10 2 12 9l-10 5Z"/>
    <path fill="#fff7dc" d="M14 15q-1-4 4-6l6-3q7 5 5 9-6 4-15 0"/>
    <g className="cherry">
      <path d="M22 8q0-5 5-6" stroke="#548339" strokeWidth="2" fill="none"/>
      <circle fill="#e82243" cx="21" cy="9" r="5"/>
      <circle fill="#ffb7a5" cx="19.5" cy="7.5" r="1.45"/>
    </g>
  </>,
  cart: <>
    <path d="M12 15V11a8 8 0 0 1 16 0v4" stroke="#743b26" strokeWidth="4" fill="none"/>
    <path d="M6 11h28l3 23q0 3-4 3H7q-4 0-4-3Z"/>
    <path fill="#f65912" d="M30 11h4l3 23q0 3-4 3H7q-3 0-4-3h25Z"/>
    <path fill="white" d="m20 14 1.7 4.3L26 20l-4.3 1.7L20 26l-1.7-4.3L14 20l4.3-1.7Z"/>
    <path fill="white" d="M11 25h17a8.5 7 0 0 1-17 0"/>
  </>,
  orders: <>
    <rect x="5" y="5" width="29" height="33" rx="5"/>
    <rect x="9" y="9" width="21" height="25" rx="2" fill="#fff5df"/>
    <rect x="13" y="2" width="13" height="9" rx="3" fill="#ffaa1a"/>
    <path d="M14 17h11m-11 6h6" stroke="#ac83c4" strokeWidth="3" strokeLinecap="round"/>
    <circle cx="30" cy="30" r="9" fill="#159764"/>
    <path className="orderTick" pathLength="1" d="m26 30 3 3 5-6" stroke="white" strokeWidth="2.6" fill="none"/>
  </>,
  usual: <path d="M20 36 5 21C-5 10 10-3 20 10 30-3 45 10 35 21Z"/>,
  voice: <path d="M4 17v6m8-13v20m8-26v32m8-24v16m8-11v6" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>,
};

export type ChatIconName = keyof typeof illustrations;

const shades: Record<ChatIconName, string[]> = {
  spicy: ["#ffb238", "#ff5021", "#ce1422"],
  lunch: ["#ffec8b", "#ffb82b", "#f67412"],
  dessert: ["#ff819d", "#f7436d", "#c32254"],
  cart: ["#ffc14d", "#ff8a0d", "#ed4c0b"],
  orders: ["#bd8ce4", "#8851af", "#492361"],
  usual: ["#ff9681", "#fb5433", "#d32924"],
  voice: [],
};

export function ChatIcon({ name }: { name: ChatIconName }) {
  const id = useId();
  const colors = shades[name];
  return <svg className={`chatIcon ${name}`} width="20" height="20" viewBox="0 0 40 40" aria-hidden="true">
    {colors.length > 0 && <defs>
      <linearGradient id={id} x2="80%" y2="85%">
        {colors.map((color, i) => <stop key={color} offset={i / (colors.length - 1)} stopColor={color}/>)}
      </linearGradient>
    </defs>}
    <g fill={colors.length ? `url(#${id})` : undefined}>{illustrations[name]}</g>
  </svg>;
}
