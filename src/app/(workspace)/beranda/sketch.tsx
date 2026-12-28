import { ViewTransition, type CSSProperties, type ReactNode } from "react";
import type { Worry } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import type { OwnerRules } from "@/lib/policy/echo";
import { limits, queue, sign, type Intro } from "./intro";

const after = (seconds: number) => ({ "--wait": seconds + "s" }) as CSSProperties;

/** The outline of the shop icon on the landing page. Its numbers stay in the units of that icon. */
const AWNING = "M5 21l5-13h36l5 13v1a4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0A4.6 4.6 0 0 1 5 22Z";
const STRIPES = "M5 22v-1l5-13h7.2l-3 14a4.6 4.6 0 0 1-9.2 0ZM23.4 22l1-14h7.2l1 14a4.6 4.6 0 0 1-9.2 0ZM41.8 22l-3-14H46l5 13v1a4.6 4.6 0 0 1-9.2 0Z";

const RAYS = Array.from({ length: 12 }, (_, i) => {
  const at = (r: number) => (552 + r * Math.cos(i * Math.PI / 6)).toFixed(1) + " " + (500 + r * Math.sin(i * Math.PI / 6)).toFixed(1);
  return "M" + at(62) + "L" + at(72);
}).join("");

/** What troubles the owner stands on the pavement: dearer goods, an empty chair, a full bin or a magnifying glass. The last line carries the accent. */
const TROUBLE: Record<Worry, string[]> = {
  bahan_mahal: [
    "M8 0v-38l8-14h18l8 14v38ZM8-38h34M16-52v-8h18v8",
    "M52 0c-7-14-6-34 4-42l-4-10h24l-4 10c10 8 11 28 4 42ZM56-42h16",
    "M10-78l17-14 12 8 27-25M52-109h14v14",
  ],
  pembeli_sepi: [
    "M0-44h50M25-44v44M12 0h26",
    "M18-57h14v3a7 7 0 0 1-14 0ZM32-56h2a3 3 0 0 1 0 6h-2.5",
    "M60 0v-28h23V0M83-28v-40",
  ],
  banyak_terbuang: [
    "M18 0l-6-48h54l-6 48Z",
    "M31-36l2 24M39-36v24M47-36l-2 24",
    "M5-55l60-9M27-59l-1-7 17-2.5 1 7",
  ],
  tidak_tahu: [
    "M60-50a25 25 0 1 1-50 0 25 25 0 0 1 50 0Z",
    "M53-32l26 31",
    "M27-55a8 8 0 1 1 11 7.5c-2.5 1.2-3.5 2.8-3.5 5.5M34.5-36v.2",
  ],
};

/** Where each note hangs on the line, and how far the wind turned it. */
const NOTES: [CsvName, number, number, number][] = [
  ["penjualan", 44, 305, -4], ["produk_bahan", 78, 313, 3], ["pembelian", 112, 318, -2], ["biaya", 146, 319, 4], ["limbah", 180, 315, -3],
];
/** The heights of the customers in the queue. */
const PEOPLE = [1.25, 1.12, 1.32, 1.05, 1.22, .92, 1.3, 1.15];

function Line({ d, wait = 0, name = "" }: { d: string; wait?: number; name?: string }) {
  return <path className={"line " + name} pathLength={1} d={d} style={after(wait)} />;
}

function Shop() {
  return <g className="shop" transform="translate(177.2 225.6) scale(5.6)">
    <path className="solid cover" d="M8 48.7V22h40v26.7Z" />
    <path className="light" d="M11.6 30.4h19.8V44H11.6ZM35 32h8v16.7h-8Z" />
    <Line d="M8 49V26M48 26v23" />
    <Line d="M11.6 44V30.4h19.8V44M10 44h23M35 49V32h8v17" wait={.5} />
    <Line d="M15 36.2h11v2a5.5 5.5 0 0 1-11 0Zm11 0h1.5a2.5 2.5 0 0 1 0 5H25" wait={.8} />
    <Line name="steam" d="M18.5 34.8c-1-1 1-1.5 0-2.5M22.5 34.8c-1-1 1-1.5 0-2.5" />
    <g className="door">
      <Line name="solid" d="M35 48.7V32h8v16.7" wait={.5} />
      <Line d="M37 41.4v.1" wait={1} />
    </g>
    <path className="solid cover" d={AWNING} />
    <path className="stripes" d={STRIPES} />
    <Line d={AWNING} wait={.2} />
    <Line d="m14.2 22 3-14m6.2 14 1-14m8.2 14-1-14m10.2 14-3-14" wait={.7} />
  </g>;
}

/** The owner's shop, drawn line by line. Every answer adds its own part, and `open` is the finished shop on the home page. */
export function Sketch({ step, name, worry, notes, capacity, rules, open = false, active = step, children }: Intro & {
  step: number; worry?: Worry; rules: OwnerRules; open?: boolean; active?: number; children?: ReactNode;
}) {
  const board = sign(name);
  const part = (n: number) => active === n ? "now" : undefined;
  return <div className={"sketch" + (open ? " open" : "")} style={{ "--rise": step } as CSSProperties}>
    <ViewTransition name="shop-sketch" share="carry" default="none">
      <svg aria-hidden="true" viewBox="0 0 640 660" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <g className="sun">
          <circle cx="552" cy="500" r="50" />
          <Line name="rays" d={RAYS} />
        </g>
        <path className="street" d="M-400 500h1440v160H-400Z" />
        <g className="ghost"><Shop /></g>
        <Line d="M-400 500h1440" />
        {step > 0 && <g className={part(1)}>
          <Shop />
          <Line d="M276 270v-18M392 270v-18" wait={.8} />
          <Line name="solid" d="M237 200h194a9 9 0 0 1 9 9v34a9 9 0 0 1-9 9H237a9 9 0 0 1-9-9v-34a9 9 0 0 1 9-9Z" wait={.9} />
          <text className={name.trim() ? undefined : "blank"} x="334" y="227" textAnchor="middle" dominantBaseline="central" fontSize={board.size}>
            {[...board.text].map((letter, i) => <tspan key={i + letter}>{letter}</tspan>)}
          </text>
        </g>}
        {step > 2 && worry && <g transform="translate(120 500)">
          {TROUBLE[worry].map((d, i) => <Line key={d} name={i === 2 ? "now" : "solid"} d={d} wait={.2 + i * .25} />)}
        </g>}
        {step > 2 && <g className={part(3)}>
          <Line d="M20 500V292M20 296Q118 336 219.5 306" />
          {NOTES.map(([file, x, y, turn], i) => {
            const have = notes.includes(file);
            return <g key={file} transform={`translate(${x} ${y}) rotate(${turn})`}>
              <path key={String(have)} className={have ? "solid swing" : "missing"} style={after(have ? 0 : .4 + i * .07)}
                d={"M-12 3h24v32h-24Z" + (have ? "M-6 13H6M-6 20H6M-6 27h7M0-2v7" : "")} />
            </g>;
          })}
        </g>}
        {step > 3 && <g className={part(4)}>
          {PEOPLE.slice(0, queue(capacity)).map((height, i) => <g key={i} transform={`translate(${472 + i * 21} 500) scale(${height})`}>
            <path className="solid pop" style={after(i * .05)} d="M-11-1v-26a11 11 0 0 1 22 0v26M8.5-50a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z" />
          </g>).reverse()}
        </g>}
        {step > 4 && <g className={part(5)}>
          <Line name="solid" d="M50 418h52v64H50Z" />
          <Line d="M56 482l-6 18M96 482l6 18" wait={.3} />
          {limits.map(([rule], i) => <g key={rule} transform={`translate(59 ${433 + i * 17})`}>
            <Line key={String(rules[rule])} name={rules[rule] ? "" : "faint"} d={(rules[rule] ? "M0 1l4 4 6-9" : "") + "M17 0h18"} wait={i * .1} />
          </g>)}
        </g>}
      </svg>
    </ViewTransition>
    {children}
  </div>;
}
