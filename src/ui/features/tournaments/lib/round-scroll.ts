/** Los botones de ronda mueven solo el cuadro: el ancla nativa movería también la página. */
export function goToRound(event: MouseEvent): void {
  const link = (event.target as Element).closest<HTMLAnchorElement>("[data-round-link]");
  const round = link && document.getElementById(link.hash.slice(1));
  const scroller = round?.closest<HTMLElement>("[data-scroller]");
  if (!round || !scroller) return;
  event.preventDefault();
  const left =
    round.getBoundingClientRect().left -
    scroller.getBoundingClientRect().left +
    scroller.scrollLeft;
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollTo({ left, behavior: isStill ? "auto" : "smooth" });
}
