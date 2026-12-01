import type { CSSProperties } from "react";
export default function Icon({name,size=22,style}:{name:string;size?:number;style?:CSSProperties}) {
  const paths:Record<string,string>={
    mic:"M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8",
    user:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21v-2a7 7 0 0 1 14 0v2Z",
    home:"m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9",
    bars:"M4 21V10h4v11ZM10 21V3h4v18ZM16 21V7h4v14Z",
    bell:"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM9 21h6",
    more:"M4 12h.01M12 12h.01M20 12h.01",
    arrow:"m14 4-8 8 8 8",
    plus:"M12 5v14M5 12h14",minus:"M5 12h14",
    dollar:"M12 2v20M17 6c-2-4-12-3-10 3 1 3 9 2 10 5 2 6-8 7-10 3",
    food:"M4 3v6c0 4 6 4 6 0V3M7 3v19M19 3c-4 4-4 8 0 9v10M19 3v9",
    transport:"M6 3h12a2 2 0 0 1 2 2v13H4V5a2 2 0 0 1 2-2ZM4 11h16M8 15h.01M16 15h.01M6 18v3M18 18v3",
    check:"m5 12 4 4L19 6",list:"M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01",pin:"M12 22s8-8 8-13a8 8 0 0 0-16 0c0 5 8 13 8 13ZM12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==="more"?4:1.9} strokeLinecap="round" strokeLinejoin="round" style={style}><path d={paths[name]||paths.dollar}/></svg>;
}
