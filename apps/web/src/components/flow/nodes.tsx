import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { STATE_WORD, type DestState } from "../../core/flowState";
import { Stamp } from "../Stamp";

export interface NodeData extends Record<string, unknown> {
  kind: "passport" | "coordinator" | "gate" | "peer" | "delegate";
  id: string;
  title: string;
  sub?: string;
  origin?: string;
  fixture?: boolean;
  selected: boolean;
  dim: boolean;
  received?: number;
  fieldCount?: number;
  state?: DestState;
  gate?: { allowed: number; blocked: number; delivered: number };
  onPick: (id: string) => void;
}

const H = ({ pos, id, type, top }: { pos: Position; id?: string; type: "source" | "target"; top?: string }) => <Handle type={type} position={pos} id={id} isConnectable={false} style={top ? { top } : undefined} />;

/** One node component renders four visually distinct roles: passport, coordinator, enforcement boundary, peer. */
export const FlowNode = memo(function FlowNode({ data: d }: NodeProps<Node<NodeData>>) {
  const label = `${d.title}${d.sub ? `, ${d.sub}` : ""}${d.fixture ? ", controlled test fixture" : ""}`;
  const common = { type: "button" as const, "aria-pressed": d.selected, "aria-label": label, onClick: () => d.onPick(d.id), style: { opacity: d.dim ? 0.4 : 1 } };
  if (d.kind === "passport") {
    return (
      <button {...common} className="fn fn-passport">
        <span className="fn-eyebrow">You</span>
        <span className="fn-title">Your privacy passport</span>
        <span className="fn-meta">{d.fieldCount} fields stay here. Values leave only through the boundary.</span>
        <H pos={Position.Right} type="source" />
      </button>
    );
  }
  if (d.kind === "delegate") {
    return (
      <button {...common} className="fn fn-delegate">
        <span className="fn-eyebrow">Delegate agent</span>
        <span className="fn-title">{d.title}</span>
        <span className="fn-meta">{d.sub}</span>
        <H pos={Position.Top} type="target" />
        <H pos={Position.Right} type="source" />
      </button>
    );
  }
  if (d.kind === "coordinator") {
    return (
      <button {...common} className="fn fn-coord">
        <span className="fn-eyebrow">Coordinator agent</span>
        <span className="fn-title">{d.title}</span>
        <span className="fn-meta">Proposes field ids. Never sees values.</span>
        <H pos={Position.Right} type="source" />
        <H pos={Position.Bottom} type="source" id="d" />
      </button>
    );
  }
  if (d.kind === "gate") {
    const g = d.gate!;
    return (
      <button {...common} className="fn fn-gate">
        <span className="fn-eyebrow">Permission enforcement boundary</span>
        <span className="fn-title">Deterministic policy</span>
        <dl className="fn-counts">
          <div><dt>Allowed</dt><dd>{g.allowed}</dd></div>
          <div><dt>Delivered</dt><dd>{g.delivered}</dd></div>
          <div><dt>Blocked</dt><dd>{g.blocked}</dd></div>
        </dl>
        <H pos={Position.Left} type="target" top="38%" />
        <H pos={Position.Left} type="target" id="p" top="86%" />
        <H pos={Position.Left} type="target" id="d" top="62%" />
        <H pos={Position.Right} type="source" />
      </button>
    );
  }
  const st = d.state!;
  return (
    <button {...common} className={`fn fn-peer${d.fixture ? " fixture" : ""}`}>
      <span className="fn-eyebrow">{d.fixture ? "Peer network · test fixture" : "Peer network"}</span>
      <span className="fn-title">{d.title}</span>
      <span className="fn-origin">{d.origin?.replace(/^https?:\/\//, "")}</span>
      <span className="fn-foot">
        {st.status === "none" ? <span className="fn-none">{STATE_WORD.none}</span> : <Stamp status={st.status} />}
        <span className="fn-meta">{d.received ? `${d.received} field${d.received === 1 ? "" : "s"} received` : "Nothing received"}</span>
      </span>
      <H pos={Position.Left} type="target" />
    </button>
  );
});
