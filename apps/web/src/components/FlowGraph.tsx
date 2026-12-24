import { memo, useMemo } from "react";
import { BaseEdge, EdgeLabelRenderer, Handle, Position, ReactFlow, getBezierPath, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import { idKey } from "consentchain-sdk";
import { enforcement } from "../core/enforcement";
import type { EventStatus, FlowEvent } from "../core/flow";
import { IconCheck, IconClock, IconCross, IconHourglass, IconSlash } from "./Icons";
import { useObservable } from "../hooks";

export type NodeData = { kind: string; name: string; origin?: string; received: number; fixture?: boolean; selected: boolean; dim: boolean; onPick: (id: string) => void; id: string };
export type EdgeData = { status: EventStatus | "topology"; count: number; label: string; dim: boolean; eventId?: string; onPick: (eventId: string | undefined, edgeId: string) => void; fields?: number };

const ICON: Record<string, JSX.Element> = { approved: <IconCheck />, denied: <IconCross />, awaiting: <IconHourglass />, expired: <IconClock />, revoked: <IconSlash /> };
const WORD: Record<string, string> = { approved: "Allowed", denied: "Blocked", awaiting: "Awaiting you", expired: "Expired", revoked: "Revoked", topology: "Topology", info: "Recorded" };

const AgentNode = memo(function AgentNode({ data }: NodeProps<Node<NodeData>>) {
  const you = data.kind === "You";
  return (
    <button
      type="button" aria-pressed={data.selected}
      className={`node-card${you ? " you" : ""}${data.fixture ? " fixture" : ""}`}
      style={{ opacity: data.dim ? 0.45 : 1 }}
      onClick={() => data.onPick(data.id)}
      aria-label={`${data.kind}: ${data.name}${data.received ? `, ${data.received} fields received` : ""}${data.fixture ? ", controlled test fixture" : ""}`}
    >
      <div className="kind">{data.kind}{data.fixture ? " · test fixture" : ""}</div>
      <div className="name">{data.name}</div>
      {data.origin && <div className="mono" style={{ fontSize: ".68rem", color: "var(--muted)", overflowWrap: "anywhere" }}>{data.origin.replace(/^https?:\/\//, "")}</div>}
      {!you && <div style={{ fontSize: ".74rem", marginTop: 4 }}>{data.received > 0 ? `${data.received} field${data.received === 1 ? "" : "s"} received` : "Nothing received"}</div>}
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
    </button>
  );
});

const DecisionEdge = memo(function DecisionEdge(p: EdgeProps<Edge<EdgeData>>) {
  const d = p.data!;
  const [path, lx, ly] = getBezierPath({ sourceX: p.sourceX, sourceY: p.sourceY, targetX: p.targetX, targetY: p.targetY, sourcePosition: p.sourcePosition, targetPosition: p.targetPosition });
  const cls = d.status === "topology" ? "edge-topology" : `edge-${d.status}`;
  const interactive = d.status !== "topology";
  return (
    <>
      <BaseEdge id={p.id} path={path} className={cls} style={{ opacity: d.dim ? 0.2 : 1 }} interactionWidth={interactive ? 24 : 0} />
      {interactive && (
        <EdgeLabelRenderer>
          <button
            type="button" className="stamp" onClick={() => d.onPick(d.eventId, p.id)}
            style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, pointerEvents: "all", cursor: "pointer", opacity: d.dim ? 0.3 : 1, minHeight: 28, font: "inherit" }}
            data-status={d.status} aria-label={`${WORD[d.status]} connection, ${d.label}. Open details.`}
          >
            <span className={`stamp ${d.status}`} style={{ border: 0, padding: 0, background: "none" }}>{ICON[d.status]}{WORD[d.status]}{d.count > 1 ? ` ×${d.count}` : ""}</span>
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

const nodeTypes = { agent: AgentNode };
const edgeTypes = { decision: DecisionEdge };

export const DEST = (id: string) => ({ scheduling: "clinic_scheduling", insurance: "care_insurance_desk", transport: "ride_transport", overreach: "ride_transport_overreach" }[id] ?? id);

export function deriveEdgeEvents(events: readonly FlowEvent[]) {
  const latest = new Map<string, { ev: FlowEvent; count: number }>();
  for (const ev of events) {
    if (!ev.receiptId || !ev.to) continue;
    const k = idKey(ev.to);
    const prev = latest.get(k);
    latest.set(k, { ev, count: (prev?.count ?? 0) + 1 });
  }
  return latest;
}

interface Props {
  events: readonly FlowEvent[];
  selected: { kind: "node" | "event"; id: string } | null;
  filter: EventStatus | "all";
  paused: boolean;
  onPickNode: (id: string) => void;
  onPickEvent: (eventId: string | undefined, edgeId: string) => void;
}

export function FlowGraph({ events, selected, filter, paused, onPickNode, onPickEvent }: Props) {
  const pending = useObservable(enforcement.pending);
  const n = enforcement.nets;
  const inboxes = [...enforcement.inboxes.entries()];
  const inboxCounts = useObservable(enforcement.version) && Object.fromEntries(inboxes.map(([k, ib]) => [k, ib.store.get().reduce((a, d) => a + Object.keys(d.fields).length, 0)]));

  const { nodes, edges } = useMemo(() => {
    const latest = deriveEdgeEvents(events);
    const dests = [
      { id: "scheduling", net: n.scheduling, y: 0, name: "Clinic scheduling" },
      { id: "insurance", net: n.insurance, y: 130, name: "Care insurance desk" },
      { id: "transport", net: n.transport, y: 260, name: "Ride desk" },
      { id: "overreach", net: n.transportOverreach, y: 390, name: "Ride desk (over-asking)", fixture: true },
    ];
    const nodes: Node<NodeData>[] = [
      { id: "you", type: "agent", position: { x: 0, y: 190 }, data: { id: "you", kind: "You", name: "Personal information vault", received: 0, selected: selected?.kind === "node" && selected.id === "you", dim: false, onPick: onPickNode }, draggable: false },
      { id: "coord", type: "agent", position: { x: 300, y: 190 }, data: { id: "coord", kind: "Personal assistant", name: "Coordinator", origin: n.coordinator.origin, received: 0, selected: selected?.kind === "node" && selected.id === "coord", dim: false, onPick: onPickNode }, draggable: false },
      ...dests.map((d): Node<NodeData> => ({
        id: d.id, type: "agent", position: { x: 700, y: d.y }, draggable: false,
        data: { id: d.id, kind: d.fixture ? "Peer network" : "Peer network", name: d.name, origin: d.net.origin, received: inboxCounts ? (inboxCounts as Record<string, number>)[idKey(d.net)] ?? 0 : 0, fixture: d.fixture, selected: selected?.kind === "node" && selected.id === d.id, dim: false, onPick: onPickNode },
      })),
    ];
    const edges: Edge<EdgeData>[] = [
      { id: "e-you-coord", source: "you", target: "coord", type: "decision", data: { status: "topology", count: 0, label: "Vault link (demonstration topology)", dim: false, onPick: onPickEvent }, focusable: false },
    ];
    for (const d of dests) {
      const rec = latest.get(idKey(d.net));
      const isPending = pending.some((p) => idKey(p.request.destination) === idKey(d.net));
      const status: EdgeData["status"] = isPending ? "awaiting" : rec ? (rec.ev.status === "info" ? "topology" : rec.ev.status) : "topology";
      edges.push({
        id: `e-coord-${d.id}`, source: "coord", target: d.id, type: "decision",
        data: { status, count: rec?.count ?? 0, label: rec ? `${rec.ev.summary}` : "No request recorded", dim: filter !== "all" && status !== filter, eventId: rec?.ev.id, onPick: onPickEvent },
      });
    }
    return { nodes, edges };
  }, [events, selected, filter, pending, inboxCounts, n, onPickNode, onPickEvent]);

  return (
    <div className={`flow-canvas${paused ? " paused" : ""}`} role="region" aria-label="Live information flow diagram. The event timeline below has the same information in text.">
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        fitView fitViewOptions={{ padding: 0.12 }} minZoom={0.4} maxZoom={1.6}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
        zoomOnScroll={false} panOnScroll={false} preventScrolling={false}
      />
    </div>
  );
}
