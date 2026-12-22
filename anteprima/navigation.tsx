import { useMemo, useSyncExternalStore, type ComponentProps } from "react";

const router = {
  push(href: string) { location.hash = href; },
  replace(href: string) { location.replace("#"+href); },
  refresh() { location.reload(); },
};
const subscribe = (update: () => void) => {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange",update);
};
function useAddress() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return useMemo(() => new URL(hash.slice(1) || "/", "https://demo.invalid/"), [hash]);
}
export function usePathname() { return useAddress().pathname; }
export function useSearchParams() { return useAddress().searchParams; }
export function useRouter() { return router; }
export default function Link({href,...props}: ComponentProps<"a">) {
  return <a {...props} href={"#"+href}/>;
}
