"use client";

import { useLayoutEffect } from "react";

const MIN_FONT_PX = 16;

function overflows(body: HTMLElement) {
  return body.scrollHeight > body.clientHeight + 1;
}

/**
 * Keeps the Mushaf leaf inside its frame when the download bar and player
 * reduce the available height. Text scales down to a readable minimum;
 * if it still cannot fit, the frame grows and the page can scroll.
 */
export function MushafPageFit() {
  useLayoutEffect(() => {
    const frame = document.querySelector<HTMLElement>(".mushaf-frame");
    const body = frame?.querySelector<HTMLElement>(".mushaf-page-body");
    const quran = frame?.querySelector<HTMLElement>(".mushaf-quran");

    if (!frame || !body || !quran) {
      return;
    }

    let fitting = false;

    const fit = () => {
      if (fitting) {
        return;
      }

      fitting = true;
      frame.style.maxHeight = "";
      quran.style.fontSize = "";
      quran.style.lineHeight = "";

      const capped = getComputedStyle(frame).maxHeight !== "none";
      if (!capped || !overflows(body)) {
        fitting = false;
        return;
      }

      let size = Number.parseFloat(getComputedStyle(quran).fontSize);
      while (overflows(body) && size > MIN_FONT_PX) {
        size = Math.max(MIN_FONT_PX, size - 0.5);
        quran.style.fontSize = `${size}px`;
      }

      if (overflows(body)) {
        frame.style.maxHeight = "none";
        quran.style.fontSize = "";
      }

      fitting = false;
    };

    fit();

    const observer = new ResizeObserver(() => {
      fit();
    });
    observer.observe(frame);
    window.addEventListener("resize", fit);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      frame.style.maxHeight = "";
      quran.style.fontSize = "";
      quran.style.lineHeight = "";
    };
  }, []);

  return null;
}
