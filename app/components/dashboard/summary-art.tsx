/** Piccole illustrazioni per il riepilogo, senza testo o significato autonomo. */
export type SummaryKind = "agenda" | "chat" | "tasks" | "quotes";

export function SummaryArt({ kind }: { kind: SummaryKind }) {
  const cream = "#f5efe2", rose = "#f59ac6", pink = "#e04a95", ink = "#2a1810";
  return <svg viewBox="0 0 96 90" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    className="shrink-0 w-12 sm:w-20 min-[900px]:w-14 xl:w-[66px] min-[1360px]:w-[76px] 2xl:w-[88px] group-hover:-translate-y-1 transition-transform motion-reduce:transition-none">
    <g stroke="none" fill={rose}>
      <path d="M81 6q0 10 9 10-9 0-9 10 0-10-9-10 9 0 9-10Z"/>
      <path d="M13 57q0 8 7 8-7 0-7 8 0-8-7-8 7 0 7-8Z"/>
      <circle cx="89" cy="31" r="1.8"/><circle cx="9" cy="49" r="1.4"/>
    </g>
    {kind === "agenda" && <g transform="rotate(-10 48 45)">
      <rect x="22" y="23" width="60" height="55" rx="8" fill={pink}/>
      <rect x="16" y="18" width="60" height="55" rx="8" fill={cream}/>
      <path d="M16 35V26q0-8 8-8h44q8 0 8 8v9Z" fill={rose}/>
      {[30,62].map(x => <rect key={x} x={x-3} y="10" width="6" height="17" rx="3" fill={cream}/>)}
      {[27,40,53,66].map(x => <path key={x} d={`M${x-2} 44h4m-4 9h4m-4 9h4`} strokeWidth="3.5"/>)}
      <circle cx="53" cy="53" r="6.8" fill={pink} stroke="none"/>
    </g>}
    {kind === "chat" && <>
      <path d="M57 33c17 0 29 10 29 22q0 9-9 16l2 11-16-6q-5 1-9 1C39 77 28 67 28 55S40 33 57 33Z" fill={pink}/>
      <path d="M58 62q10 3 19-4" stroke={cream}/>
      <path d="M40 11c19-1 32 9 32 23 0 13-14 25-32 25l-6-1-15 9 2-13q-12-5-12-17 0-23 31-26Z" fill={cream}/>
      <path d="M28 34q11-11 24-7" stroke={rose} strokeWidth="9" opacity=".55"/>
      {[28,41,54].map((x,i) => <circle key={x} cx={x} cy={38-i*2} r="3.6" fill={ink} stroke="none"/>)}
    </>}
    {kind === "tasks" && <g transform="rotate(10 48 45)">
      <rect x="20" y="13" width="57" height="68" rx="7" fill={pink}/>
      <rect x="26" y="19" width="45" height="56" rx="3" fill={cream}/>
      <path fill={rose} d="M36 23v-9q0-3 6-3 1-7 7-7t7 7q6 0 6 3v9Z"/>
      {[35,49,63].map(y => <g key={y} transform={`translate(32 ${y})`}><path d="m0 0 3 3 6-7" stroke={pink} strokeWidth="3.2"/><path d="M15 0h17"/></g>)}
    </g>}
    {kind === "quotes" && <g transform="rotate(-9 48 45)">
      <path d="M28 15h34l15 16v48H28Z" fill={pink}/>
      <path d="M21 10h34l16 17v47H21Z" fill={cream}/>
      <path d="M55 10v17h16" fill={rose}/>
      <path d="M31 25h13m-13 12h26M31 47h21M31 57h11"/>
      <circle cx="65" cy="61" r="19" fill={rose}/>
      <path d="M72 54c-9-7-16-1-16 7s7 14 16 7m-19-9h13m-13 5h12" strokeWidth="3"/>
    </g>}
  </svg>;
}
