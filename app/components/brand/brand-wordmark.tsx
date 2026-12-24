/** Marchio di prodotto con firma C.PINSAI. */
export function BrandWordmark() {
  return (
    <span className="brand-lockup" role="img" aria-label="SegretarIA C.PINSAI">
      <span aria-hidden="true">Segretar<span className="text-pink">IA</span></span>
      <span className="brand-signature" aria-hidden="true">C<span className="brand-dot"/>PINS<span className="text-pink">AI</span></span>
    </span>
  );
}

export function TodayMark() {
  return <span aria-hidden="true" className="today-mark grid size-5 shrink-0 place-items-center">
    <span className="brand-dot"/>
  </span>;
}
