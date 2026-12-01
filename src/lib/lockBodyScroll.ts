import { useEffect } from "react";

let locks = 0;
let scrollY = 0;
let htmlOverflow = "";
let htmlOverscroll = "";
let bodyPosition = "";
let bodyTop = "";
let bodyLeft = "";
let bodyRight = "";
let bodyWidth = "";
let bodyOverflow = "";

/** Stop the page behind a phone or fold overlay from scrolling. Restores the same position. */
export function lockBodyScroll(): () => void {
  if (typeof document === "undefined") return () => {};
  if (window.innerWidth >= 1024) return () => {};
  if (locks === 0) {
    scrollY = window.scrollY;
    const root = document.documentElement;
    const body = document.body;
    htmlOverflow = root.style.overflow;
    htmlOverscroll = root.style.overscrollBehavior;
    bodyPosition = body.style.position;
    bodyTop = body.style.top;
    bodyLeft = body.style.left;
    bodyRight = body.style.right;
    bodyWidth = body.style.width;
    bodyOverflow = body.style.overflow;
    root.style.overflow = "hidden";
    root.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
  }
  locks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks > 0) return;
    const root = document.documentElement;
    const body = document.body;
    root.style.overflow = htmlOverflow;
    root.style.overscrollBehavior = htmlOverscroll;
    body.style.position = bodyPosition;
    body.style.top = bodyTop;
    body.style.left = bodyLeft;
    body.style.right = bodyRight;
    body.style.width = bodyWidth;
    body.style.overflow = bodyOverflow;
    window.scrollTo(0, scrollY);
  };
}

export function useLockBodyScroll(active = true) {
  useEffect(() => {
    if (!active) return;
    return lockBodyScroll();
  }, [active]);
}
