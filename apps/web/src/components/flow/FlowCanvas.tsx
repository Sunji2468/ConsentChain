import { memo, useMemo } from "react";
import { BaseEdge, EdgeLabelRenderer, ReactFlow, getBezierPath, getStraightPath, Background, type Edge, type EdgeProps, type Node } from "@xyflow/react";
import { idKey } from "consentchain-sdk";
import { enforcement } from "../../core/enforcement";
import type { EventStatus, FlowEvent } from "../../core/flow";
import { destState, STATE_WORD } from "../../core/flowState";
import { FlowNode, type NodeData } from "./nodes";
import { useObservable } from "../../hooks";

export type Selection = { kind: "node"; id: string } | { kind: "dest"; key: string } | null;

interface EdgeData extends Record<string, unknown> {
  status: EventStatus | "none";
  label?: string;
  dim: boolean;
  traceId?: string;
  onPick: () => void;
  lane: "request" | "decision" | "release" | "delegation";
}

const EdgeChip = memo(function EdgeChip({ x, y, d }: { x: number; y: number; d: EdgeData }) {
  if (!d.label) return null;
  return (
    <button
      type="button" className={`edge-chip s-${d.status}`} onClick={d.onPick}
      style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`, opacity: d.dim ? 0.3 : 1 }}
      aria-label={`${d.label}. Open details.`}
    >{d.label}</button>
  );
});

const LaneEdge = memo(function LaneEdge(p: EdgeProps<Edge<EdgeData>>) {
  const d = p.data!;
  const bezier = d.lane !== "request";
  const [path, lx, ly] = bezier
    ? getBezierPath({ sourceX: p.sourceX, sourceY: p.sourceY, targetX: p.targetX, targetY: p.targetY, sourcePosition: p.sourcePosition, targetPosition: p.targetPosition, curvature: 0.35 })
    : getStraightPath({ sourceX: p.sourceX, sourceY: p.sourceY, targetX: p.targetX, targetY: p.targetY });
  // Place the label a third of the way along the lane, clear of both nodes (the midpoint collides with peer cards).
  const t = d.lane === "request" ? 0.5 : 0.36;
  const ease = t * t * (3 - 2 * t);
  const cx = p.sourceX + (p.targetX - p.sourceX) * t;
  const cy = p.sourceY + (p.targetY - p.sourceY) * (d.lane === "request" ? t : ease);
  void lx; void ly;
  const blocked = d.status === "denied";
  const cls = `e e-${d.lane === "delegation" ? "delegated" : d.status}`;
  return (
    <>
      <BaseEdge id={p.id} path={path} className={cls} style={{ opacity: d.dim ? 0.18 : 1 }} interactionWidth={22} />
      {blocked && <path d={path} className="e-ghost" style={{ opacity: d.dim ? 0.1 : 0.5 }} />}
      {d.traceId && !blocked && <path key={d.traceId} d={path} pathLength={1} className={`e-trace s-${d.status}`} />}
      <EdgeLabelRenderer><EdgeChip x={cx} y={cy} d={d} /></EdgeLabelRenderer>
    </>
  );
});

const nodeTypes = { flow: FlowNode };
const edgeTypes = { lane: LaneEdge };

interface Props {
  events: readonly FlowEvent[];
  selection: Selection;
  focusKey: string | null;
  paused: boolean;
  animateId?: string;
  onSelect: (s: Selection) => void;
}

export function FlowCanvas({ events, selection, focusKey, paused, animateId, onSelect }: Props) {
  useObservable(enforcement.version);
  const n = enforcement.nets;
  const dests = useMemo(() => [
    { id: "scheduling", net: n.scheduling, y: 0, title: "Clinic scheduling" },
    { id: "insurance", net: n.insurance, y: 160, title: "Care insurance desk" },
    { id: "transport", net: n.transport, y: 320, title: "Ride desk" },
    { id: "overreach", net: n.transportOverreach, y: 480, title: "Ride desk (over-asking)", fixture: true },
  ], [n]);

  const { nodes, edges } = useMemo(() => {
    const lastEvent = animateId ? events.find((e) => e.id === animateId) : undefined;
    const states = dests.map((d) => ({ d, st: destState(events, d.net) }));
    const totals = states.reduce((a, { st }) => ({ allowed: a.allowed + st.allowed, blocked: a.blocked + st.blocked, delivered: a.delivered + st.delivered, requests: a.requests + st.count }), { allowed: 0, blocked: 0, delivered: 0, requests: 0 });
    const sel = (id: string) => selection?.kind === "node" && selection.id === id;
    const pickNode = (id: string) => onSelect({ kind: "node", id });
    const dim = (key?: string) => !!focusKey && key !== focusKey;

    const nodes: Node<NodeData>[] = [
      { id: "coord", type: "flow", position: { x: 0, y: 190 }, draggable: false, data: { kind: "coordinator", id: "coord", title: "Coordinator", selected: sel("coord"), dim: !!focusKey, onPick: pickNode } },
      { id: "gate", type: "flow", position: { x: 370, y: 0 }, draggable: false, data: { kind: "gate", id: "gate", title: "Boundary", selected: sel("gate"), dim: false, gate: totals, onPick: pickNode } },
      { id: "passport", type: "flow", position: { x: 0, y: 520 }, draggable: false, data: { kind: "passport", id: "passport", title: "Passport", fieldCount: Object.keys(enforcement.vault.store.get()).length, selected: sel("passport"), dim: !!focusKey, onPick: pickNode } },
      ...states.map(({ d, st }): Node<NodeData> => ({
        id: d.id, type: "flow", position: { x: 760, y: d.y }, draggable: false,
        data: {
          kind: "peer", id: d.id, title: d.title, origin: d.net.origin, fixture: d.fixture, state: st,
          received: enforcement.inboxes.get(idKey(d.net))!.store.get().reduce((a, x) => a + Object.keys(x.fields).length, 0),
          selected: selection?.kind === "dest" && selection.key === st.key, dim: dim(st.key),
          onPick: () => onSelect({ kind: "dest", key: st.key }),
        },
      })),
    ];

    const deleg = events.filter((e) => e.kind === "delegation");
    const refused = events.filter((e) => e.kind === "delegation_refused");
    const helperReqs = events.filter((e) => e.from?.network === n.helper.network && e.requestId);
    const showHelper = deleg.length > 0 || refused.length > 0 || helperReqs.length > 0;
    const helperGrants = enforcement.engine.listGrants().filter((g) => idKey(g.principal) === idKey(n.helper));
    if (showHelper) nodes.push({ id: "helper", type: "flow", position: { x: 0, y: 360 }, draggable: false, data: { kind: "delegate", id: "helper", title: "Scheduling helper", sub: helperGrants.length ? `${helperGrants.length} delegated grant(s). Only what its parent passed down.` : "No delegated grant", selected: sel("helper"), dim: !!focusKey, onPick: pickNode } });
    const helperLast = helperReqs.at(-1);
    const traceFor = (key: string, statuses: EventStatus[]) => (lastEvent && lastEvent.to && idKey(lastEvent.to) === key && statuses.includes(lastEvent.status) ? lastEvent.id : undefined);
    const edges: Edge<EdgeData>[] = [
      {
        id: "e-request", source: "coord", target: "gate", type: "lane", focusable: false,
        data: { lane: "request", status: totals.requests ? "requested" : "none", label: totals.requests ? `Requests ×${totals.requests}` : undefined, dim: !!focusKey, onPick: () => onSelect({ kind: "node", id: "gate" }), traceId: lastEvent && lastEvent.status === "requested" ? lastEvent.id : undefined },
      },
      {
        id: "e-release", source: "passport", target: "gate", targetHandle: "p", type: "lane", focusable: false,
        data: { lane: "release", status: totals.delivered ? "delivered" : "none", label: totals.delivered ? `Released ×${totals.delivered}` : undefined, dim: !!focusKey, onPick: () => onSelect({ kind: "node", id: "passport" }), traceId: lastEvent && lastEvent.status === "delivered" ? lastEvent.id : undefined },
      },
      ...(showHelper ? [
        { id: "e-deleg", source: "coord", sourceHandle: "d", target: "helper", type: "lane", focusable: false, data: { lane: "delegation", status: refused.length && !deleg.length ? "denied" : "approved", label: deleg.length ? `Delegated ×${deleg.length}${refused.length ? ` · ${refused.length} refused` : ""}` : `${refused.length} refused`, dim: !!focusKey, onPick: () => onSelect({ kind: "node", id: "helper" }), traceId: events.at(-1)?.kind === "delegation" ? events.at(-1)!.id : undefined } } as Edge<EdgeData>,
        ...(helperReqs.length ? [{ id: "e-helper-gate", source: "helper", target: "gate", targetHandle: "d", type: "lane", focusable: false, data: { lane: "request", status: helperLast!.status, label: `Helper: ${STATE_WORD[helperLast!.status]}`, dim: !!focusKey, onPick: () => onSelect({ kind: "node", id: "helper" }), traceId: events.at(-1)?.id === helperLast!.id && ["requested", "approved", "delivered"].includes(helperLast!.status) ? helperLast!.id : undefined } } as Edge<EdgeData>] : []),
      ] : []),
      ...states.map(({ d, st }): Edge<EdgeData> => ({
        id: `e-${d.id}`, source: "gate", target: d.id, type: "lane", focusable: false,
        data: {
          lane: "decision", status: st.status, dim: dim(st.key),
          label: st.status === "none" ? undefined : `${STATE_WORD[st.status]}${st.count > 1 ? ` · ${st.count} requests` : ""}`,
          onPick: () => onSelect({ kind: "dest", key: st.key }),
          traceId: traceFor(st.key, ["approved", "delivered"]),
        },
      })),
    ];
    return { nodes, edges };
  }, [events, selection, focusKey, animateId, dests, onSelect]);

  return (
    <>
    <div className={`flow-canvas${paused ? " paused" : ""}`} role="region" aria-label="Live information flow diagram. The request timeline below has the same information as text.">
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        fitView fitViewOptions={{ padding: 0.08 }} minZoom={0.35} maxZoom={1.5}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
        zoomOnScroll={false} panOnScroll={false} preventScrolling={false}
        proOptions={{ hideAttribution: false }}
      >
        <Background gap={28} size={1} color="var(--grid)" />
      </ReactFlow>
    </div>
    <ul className="canvas-legend" aria-label="Legend">
        <li><i className="lg req" />Requested</li><li><i className="lg ok" />Allowed (decision)</li><li><i className="lg dl" />Delivered (recipient confirmed)</li><li><i className="lg no" />Blocked</li><li><i className="lg off" />Revoked / expired</li>
      </ul>
    </>
  );
}
