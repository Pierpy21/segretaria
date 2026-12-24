/** Portare in vista la scheda aperta, anche quando si trova sotto la lista su mobile. */
export function revealDetail(node: HTMLDivElement | null) {
  node?.scrollIntoView({ block: "nearest" });
}
