"use client";

import { useEffect, useRef } from "react";
import styles from "./landing.module.css";

type TitleProps = {
  id: string;
  lines: string[];
  description?: string;
};

export function ScrollTitle({ id, lines, description }: TitleProps) {
  const heading = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = heading.current;
    if (!element || !("IntersectionObserver" in window)) return;
    // Play through at reading speed, even if the user stops scrolling midway.
    // Re-arm only when the entire title goes back below the viewport.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) element.dataset.motion = "enter";
      else if (entry.boundingClientRect.top > 0) element.dataset.motion = "ready";
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={heading} className={styles.heading}>
      <h2 id={id} aria-label={lines.join(" ")}>
        {lines.map((line, row) => (
          <span key={line} aria-hidden="true">
            {line.split(" ").map((word, i) => (
              <span key={i} style={{ animationDelay: (row * 220 + i * 65) + "ms" }}>{word}{" "}</span>
            ))}
          </span>
        ))}
      </h2>
      {description && (
        <p>
          {description.split(" ").map((word, i) => (
            <span key={i} style={{ animationDelay: (420 + i * 32) + "ms" }}>{word}{" "}</span>
          ))}
        </p>
      )}
    </div>
  );
}

const money = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export function Amount({ millions }: { millions: number }) {
  const digits = useRef<HTMLSpanElement>(null);
  const value = money.format(millions);
  useEffect(() => {
    const element = digits.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < .6) return;
      observer.disconnect();
      const start = performance.now();
      function tick(now: number) {
        if (!element) return;
        const t = motion.matches ? 1 : Math.min(1, Math.max(0, now - start) / 900);
        element.textContent = money.format(millions * (1 - (1 - t) ** 2));
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }, { threshold: .6 });
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [millions]);

  return (
    <strong>
      <span className="sr-only">Rp{value} juta</span>
      <span aria-hidden="true">Rp<span ref={digits}>{value}</span> juta</span>
    </strong>
  );
}
