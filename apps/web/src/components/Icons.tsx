import type { ReactNode } from "react";
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;
const mk = (d: ReactNode) => (p: { className?: string }) => <svg {...base} className={p.className}>{d}</svg>;
export const IconCheck = mk(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const IconCross = mk(<path d="M6 6l12 12M18 6L6 18" />);
export const IconHourglass = mk(<><path d="M7 4h10M7 20h10" /><path d="M8 4c0 5 8 5 8 8s-8 3-8 8" /><path d="M16 4c0 5-8 5-8 8" /></>);
export const IconClock = mk(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const IconSlash = mk(<><circle cx="12" cy="12" r="8.5" /><path d="M6 18L18 6" /></>);
export const IconInfo = mk(<><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.01" /></>);
export const IconRoute = mk(<><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h5a4 4 0 000-8h-2a4 4 0 010-4h5" /></>);
export const IconPassport = mk(<><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10" r="2.6" /><path d="M8.5 16.5h7" /></>);
export const IconDirectory = mk(<><circle cx="12" cy="12" r="3" /><circle cx="5" cy="6" r="1.7" /><circle cx="19" cy="6" r="1.7" /><circle cx="12" cy="20" r="1.7" /><path d="M6.4 7.2l3.4 3M17.6 7.2l-3.4 3M12 15v3.3" /></>);
export const IconKey = mk(<><circle cx="8" cy="12" r="3.5" /><path d="M11.5 12H21M17 12v3M20 12v2" /></>);
export const IconReceipt = mk(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>);
export const IconLab = mk(<><path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 001.3 2h11.4A1.5 1.5 0 0019 19l-5-10V3" /><path d="M8 15h8" /></>);
export const IconCode = mk(<path d="M9 8l-5 4 5 4M15 8l5 4-5 4M13.5 5l-3 14" />);
export const IconSun = mk(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" /></>);
export const IconMoon = mk(<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />);
export const IconPause = mk(<path d="M9 5v14M15 5v14" />);
export const IconPlay = mk(<path d="M8 5l11 7-11 7z" />);
export const IconMore = mk(<><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>);
export const IconSend = mk(<path d="M4 12h13M12 6l6 6-6 6" />);
export const IconArrowIn = mk(<path d="M4 12h12M12 7l5 5-5 5M20 5v14" />);
export const IconLock = mk(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></>);

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#121B30" />
      <path d="M7 21 C12 21 12 11 17 11 L25 11" fill="none" stroke="#69CDB2" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="7" cy="21" r="2.6" fill="#B6ADFA" />
      <circle cx="25" cy="11" r="2.6" fill="#526FE8" stroke="#F5F5F0" strokeWidth="1.2" />
    </svg>
  );
}
