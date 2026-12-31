import type { CSSProperties, ReactNode } from "react";
import "./loader.css";

/** The three rays of Chronos-Icon.svg, each drawn around its own middle. `from` is its angle in the logo, `to` its place in the circle. */
const rays = [
  { from: "-52deg", to: "-63.2deg", out: "108px", d: "M-49 -14Q0 -18.5 49 -23A23 23 0 1 1 49 23Q0 18.5 -49 14A14 14 0 1 1 -49 -14Z" },
  { from: "-12deg", to: "-15deg", out: "100px", d: "M-34 -14Q0 -18 34 -22A22 22 0 1 1 34 22Q0 18 -34 14A14 14 0 1 1 -34 -14Z" },
  { from: "25deg", to: "33.2deg", out: "64.5px", d: "M-10.5 -13.5Q0 -15.2 10.5 -17A17 17 0 1 1 10.5 17Q0 15.2 -10.5 13.5A13.5 13.5 0 1 1 -10.5 -13.5Z" },
];

/** The logo while something loads. Its parts join into one circle, turn, and spring back one by one. */
export function Loader({ size = 18 }: { size?: number }) {
  return <svg className="loader" width={size} height={size} viewBox="0 0 352 352" aria-hidden="true">
    {/* Every part moves around 0,0. A browser may drop the CSS translate property while the parts are moving. */}
    <g transform="translate(180 176)"><g>
      <path pathLength="227" d="M85.9 92.2A126 126 0 1 1 8.8 -125.7" />
      {rays.map(({ d, from, to, out }, n) => <path key={from} className="ray" d={d}
        style={{ "--n": n, "--from": from, "--to": to, "--out": out, "--wedge": `path("${d}")` } as CSSProperties} />)}
    </g></g>
  </svg>;
}

export function Loading({ children }: { children: ReactNode }) {
  return <p className="loading" role="status"><Loader size={26} />{children}</p>;
}

/** Fills the page while its data is on the way. */
export function PageLoading() {
  return <div className="page-loading" role="status"><Loader size={104} /><b>Membuka data usaha…</b></div>;
}
