import type { EventStatus } from "../core/flow";
import { IconArrowIn, IconCheck, IconClock, IconCross, IconHourglass, IconInfo, IconSend, IconSlash } from "./Icons";

const MAP: Record<EventStatus, { label: string; icon: JSX.Element }> = {
  requested: { label: "Requested", icon: <IconSend /> },
  delivered: { label: "Delivered", icon: <IconArrowIn /> },
  approved: { label: "Allowed", icon: <IconCheck /> },
  denied: { label: "Blocked", icon: <IconCross /> },
  awaiting: { label: "Awaiting you", icon: <IconHourglass /> },
  expired: { label: "Expired", icon: <IconClock /> },
  revoked: { label: "Revoked", icon: <IconSlash /> },
  info: { label: "Recorded", icon: <IconInfo /> },
};
/** Decision token. The word and glyph carry the meaning; colour and border style only reinforce it. */
export function Stamp({ status, label }: { status: EventStatus; label?: string }) {
  const m = MAP[status];
  return <span className={`stamp ${status}`}>{m.icon}{label ?? m.label}</span>;
}
