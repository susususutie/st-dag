import type {
  StDagDropEndpoint,
  StDagInsertionSite,
  StDagInsertionSiteOptions,
  StDagInsertionSitesInput,
} from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagEdge, StDagGraph } from "../types/st.ts";
import { getEdgeId } from "./editing.ts";
import { buildLayoutStructure } from "./layout/structure.ts";

const EPSILON = 1e-6;
const DEFAULT_MARKER_SIZE = 24;

interface Segment {
  horizontal: boolean;
  /** 水平段为 y，垂直段为 x */
  fixed: number;
  start: number;
  end: number;
  /** 坐标值是否沿路由方向递增，用于把 offset 解释为沿流向偏移 */
  positive: boolean;
}

interface RouteEntry {
  edgeId: string;
  points: XYPosition[];
  segments: Segment[];
}

function toSegments(points: XYPosition[]): Segment[] {
  const segments: Segment[] = [];
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    if (Math.abs(from.y - to.y) < EPSILON && Math.abs(from.x - to.x) >= EPSILON) {
      segments.push({
        horizontal: true,
        fixed: from.y,
        start: Math.min(from.x, to.x),
        end: Math.max(from.x, to.x),
        positive: to.x > from.x,
      });
    } else if (Math.abs(from.x - to.x) < EPSILON && Math.abs(from.y - to.y) >= EPSILON) {
      segments.push({
        horizontal: false,
        fixed: from.x,
        start: Math.min(from.y, to.y),
        end: Math.max(from.y, to.y),
        positive: to.y > from.y,
      });
    }
  }
  return segments;
}

/**
 * 找出只属于该边的子段中长度最长的一段；无独占子段时返回 null。
 * preferredHorizontal 用于优先落在布局主轴方向的子段上：分叉/汇合的总线垂直于主轴，
 * 不承载目标标记。
 */
function longestExclusivePiece(
  segments: Segment[],
  blockers: Segment[],
  preferredHorizontal?: boolean,
): { segment: Segment; start: number; end: number } | null {
  if (preferredHorizontal !== undefined) {
    const preferred = longestExclusivePiece(
      segments.filter((segment) => segment.horizontal === preferredHorizontal),
      blockers,
    );
    if (preferred) return preferred;
  }
  let best: { segment: Segment; start: number; end: number } | null = null;
  for (const segment of segments) {
    let remaining: Array<[number, number]> = [[segment.start, segment.end]];
    for (const blocker of blockers) {
      if (blocker.horizontal !== segment.horizontal) continue;
      if (Math.abs(blocker.fixed - segment.fixed) >= EPSILON) continue;
      const next: Array<[number, number]> = [];
      for (const [start, end] of remaining) {
        if (blocker.end <= start + EPSILON || blocker.start >= end - EPSILON) {
          next.push([start, end]);
          continue;
        }
        if (blocker.start > start + EPSILON) next.push([start, blocker.start]);
        if (blocker.end < end - EPSILON) next.push([blocker.end, end]);
      }
      remaining = next;
    }
    for (const [start, end] of remaining) {
      const length = end - start;
      if (length < EPSILON) continue;
      const bestLength = best ? best.end - best.start : 0;
      if (length > bestLength + EPSILON) best = { segment, start, end };
    }
  }
  return best;
}

function samePoint(first: XYPosition, second: XYPosition): boolean {
  return Math.abs(first.x - second.x) < EPSILON && Math.abs(first.y - second.y) < EPSILON;
}

function normalizePoints(points: XYPosition[]): XYPosition[] {
  const result: XYPosition[] = [];
  for (const point of points) {
    const last = result[result.length - 1];
    if (!last || !samePoint(last, point)) result.push({ x: point.x, y: point.y });
  }
  return result;
}

interface PolylineAnchor {
  point: XYPosition;
  length: number;
  points: XYPosition[];
}

function polylinePointAt(points: XYPosition[], distance: number): XYPosition {
  if (distance <= 0) return { ...points[0] };
  let walked = 0;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (walked + length >= distance) {
      const ratio = length < EPSILON ? 0 : (distance - walked) / length;
      return {
        x: from.x + (to.x - from.x) * ratio,
        y: from.y + (to.y - from.y) * ratio,
      };
    }
    walked += length;
  }
  return { ...points[points.length - 1] };
}

function polylineLength(points: XYPosition[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    total += Math.hypot(
      points[index].x - points[index - 1].x,
      points[index].y - points[index - 1].y,
    );
  }
  return total;
}

/** 多条路线公共前缀折线的中点；没有公共前缀时返回 null。 */
function commonPrefixAnchor(routes: XYPosition[][]): PolylineAnchor | null {
  const normalized = routes.map(normalizePoints).filter((points) => points.length >= 2);
  if (normalized.length < 2) return null;
  let prefix = normalized[0];
  for (let index = 1; index < normalized.length; index++) {
    const route = normalized[index];
    let matched = 0;
    while (
      matched < prefix.length &&
      matched < route.length &&
      samePoint(prefix[matched], route[matched])
    ) {
      matched += 1;
    }
    if (matched < 2) return null;
    prefix = prefix.slice(0, matched);
  }
  const length = polylineLength(prefix);
  if (length < EPSILON) return null;
  return { points: prefix, length, point: polylinePointAt(prefix, length / 2) };
}

function routeForPair(
  graph: StDagGraph,
  routes: ReadonlyMap<string, XYPosition[]>,
  source: string,
  target: string,
): XYPosition[] | undefined {
  const edge = graph.edges.find((e) => e.source === source && e.target === target);
  if (!edge) return undefined;
  return routes.get(getEdgeId(edge));
}

function routeEntries(graph: StDagGraph, routes: ReadonlyMap<string, XYPosition[]>): RouteEntry[] {
  return graph.edges.flatMap((edge): RouteEntry[] => {
    const edgeId = getEdgeId(edge);
    const points = routes.get(edgeId);
    if (!points || points.length < 2) return [];
    return [{ edgeId, points, segments: toSegments(points) }];
  });
}

function groupEndpoint(index: number): StDagDropEndpoint {
  return { type: "group", index };
}

function portEndpoint(direction: "in" | "out"): StDagDropEndpoint {
  return { type: "port", direction };
}

interface AxisInfo {
  nodeIndex: Map<string, number>;
  groupIndex: Map<number, number>;
  sourceId?: string;
  sinkId?: string;
}

function endpointKey(endpoint: StDagDropEndpoint, axis: AxisInfo): string {
  if (typeof endpoint === "string") {
    if (endpoint === axis.sourceId) return "Source";
    if (endpoint === axis.sinkId) return "Target";
    const index = axis.nodeIndex.get(endpoint);
    return index === undefined ? "[?]" : `[${index}]`;
  }
  if (endpoint.type === "group") {
    const index = axis.groupIndex.get(endpoint.index) ?? endpoint.index;
    return `[${index}]`;
  }
  return endpoint.direction === "out" ? "fork" : "join";
}

function mainSiteKey(from: StDagDropEndpoint, to: StDagDropEndpoint, axis: AxisInfo): string {
  return `main:${endpointKey(from, axis)}->${endpointKey(to, axis)}`;
}

interface GroupInfo {
  sourceId: string;
  sinkId: string;
  groupIndex: number;
  stepIndex: number;
  axisIndex: number;
  branchIds: string[][];
}

function collectGroups(
  graph: StDagGraph,
  built?: ReturnType<typeof buildLayoutStructure>,
): GroupInfo[] {
  const structure = built ?? buildLayoutStructure(graph);
  if (!structure.ok) return [];
  const groups: GroupInfo[] = [];
  const steps = structure.structure.steps;
  let prevTails: string[] = [];
  let groupIndex = 0;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (typeof step === "string") {
      prevTails = [step];
      continue;
    }
    const sourceId = prevTails[0];
    let sinkId: string | undefined;
    for (let j = i + 1; j < steps.length; j++) {
      const next = steps[j];
      if (typeof next === "string") {
        sinkId = next;
        break;
      }
    }
    if (sourceId && sinkId) {
      groupIndex += 1;
      groups.push({ sourceId, sinkId, groupIndex, stepIndex: i, axisIndex: 0, branchIds: step });
    }
    const tails: string[] = [];
    for (const path of step) if (path.length > 0) tails.push(path[path.length - 1]);
    prevTails = tails.length > 0 ? tails : prevTails;
  }
  return groups;
}

function buildAxisInfo(
  graph: StDagGraph,
  built: ReturnType<typeof buildLayoutStructure>,
  groups: GroupInfo[],
): AxisInfo {
  const nodeIndex = new Map<string, number>();
  const groupIndex = new Map<number, number>();
  if (!built.ok) return { nodeIndex, groupIndex };
  let axis = 0;
  let groupPos = 0;
  for (const step of built.structure.steps) {
    if (typeof step === "string") {
      const node = graph.nodes.find((item) => item.id === step);
      if (node && node.type === "junction" && node.interactive === false) continue;
      nodeIndex.set(step, axis);
      axis += 1;
      continue;
    }
    groupPos += 1;
    groupIndex.set(groupPos, axis);
    axis += 1;
  }
  for (const group of groups) {
    group.axisIndex = groupIndex.get(group.groupIndex) ?? group.groupIndex;
  }
  return {
    nodeIndex,
    groupIndex,
    sourceId: built.structure.source,
    sinkId: built.structure.sink,
  };
}

function edgeIdBetween(graph: StDagGraph, source: string, target: string): string | undefined {
  const edge = graph.edges.find((item) => item.source === source && item.target === target);
  return edge ? getEdgeId(edge) : undefined;
}

interface BranchEdgeInfo {
  group: GroupInfo;
  branchIndex: number;
  segmentIndex: number;
  fromLabel: string;
  toLabel: string;
}

function buildBranchEdgeInfos(graph: StDagGraph, groups: GroupInfo[]): Map<string, BranchEdgeInfo> {
  const map = new Map<string, BranchEdgeInfo>();
  for (const group of groups) {
    for (let branchIndex = 0; branchIndex < group.branchIds.length; branchIndex++) {
      const path = group.branchIds[branchIndex];
      if (!path || path.length === 0) continue;
      const firstEdge = edgeIdBetween(graph, group.sourceId, path[0]);
      if (firstEdge) {
        map.set(firstEdge, {
          group,
          branchIndex,
          segmentIndex: 0,
          fromLabel: "fork",
          toLabel: "[n0]",
        });
      }
      for (let index = 0; index + 1 < path.length; index++) {
        const edgeId = edgeIdBetween(graph, path[index], path[index + 1]);
        if (edgeId) {
          map.set(edgeId, {
            group,
            branchIndex,
            segmentIndex: index + 1,
            fromLabel: `[n${index}]`,
            toLabel: `[n${index + 1}]`,
          });
        }
      }
      const last = path[path.length - 1];
      const endEdge = edgeIdBetween(graph, last, group.sinkId);
      if (endEdge) {
        map.set(endEdge, {
          group,
          branchIndex,
          segmentIndex: path.length,
          fromLabel: `[n${path.length - 1}]`,
          toLabel: "join",
        });
      }
    }
  }
  return map;
}

function computeEdgePoint(
  entry: RouteEntry,
  markerSize: number,
  allSegments: Array<{ edgeId: string; segments: Segment[] }>,
): XYPosition | null {
  const blockers = allSegments
    .filter((item) => item.edgeId !== entry.edgeId)
    .flatMap((item) => item.segments);
  const approach = entry.segments[entry.segments.length - 1];
  const pick = (preferredHorizontal?: boolean) => {
    const candidate = longestExclusivePiece(entry.segments, blockers, preferredHorizontal);
    return candidate && candidate.end - candidate.start + EPSILON >= markerSize ? candidate : null;
  };
  const piece = pick(approach?.horizontal) ?? pick();
  if (!piece) return null;
  const middle = (piece.start + piece.end) / 2;
  return piece.segment.horizontal
    ? { x: middle, y: piece.segment.fixed }
    : { x: piece.segment.fixed, y: middle };
}

interface OrderedSite {
  site: StDagInsertionSite;
  order: number[];
}

function compareOrder(first: number[], second: number[]): number {
  const length = Math.max(first.length, second.length);
  for (let index = 0; index < length; index++) {
    const diff = (first[index] ?? 0) - (second[index] ?? 0);
    if (Math.abs(diff) > EPSILON) return diff;
  }
  return 0;
}

function edgeCandidates(
  entries: RouteEntry[],
  markerSize: number,
  allRoutes: ReadonlyMap<string, XYPosition[]>,
  edgeById: ReadonlyMap<string, StDagEdge>,
  branchEdgeInfos: ReadonlyMap<string, BranchEdgeInfo>,
  axis: AxisInfo,
): { main: StDagInsertionSite[]; inner: OrderedSite[] } {
  const allSegments = Array.from(allRoutes, ([edgeId, points]) => ({
    edgeId,
    segments: toSegments(points),
  }));
  const main: StDagInsertionSite[] = [];
  const inner: OrderedSite[] = [];
  for (const entry of entries) {
    const edge = edgeById.get(entry.edgeId);
    if (!edge) continue;
    const point = computeEdgePoint(entry, markerSize, allSegments);
    if (!point) continue;
    const info = branchEdgeInfos.get(entry.edgeId);
    if (info) {
      inner.push({
        site: {
          key: `inner:[${info.group.axisIndex}]:[b${info.branchIndex}]:${info.fromLabel}->${info.toLabel}`,
          kind: "branch",
          endpoints: { from: edge.source, to: edge.target },
          mainIndex: info.group.axisIndex,
          between: [info.branchIndex, info.branchIndex],
          relation: { scope: "branch-inner", edgeIds: [entry.edgeId] },
          point,
          previewPath: [],
        },
        order: [info.group.stepIndex, info.branchIndex, info.segmentIndex],
      });
      continue;
    }
    main.push({
      key: mainSiteKey(edge.source, edge.target, axis),
      kind: "main",
      endpoints: { from: edge.source, to: edge.target },
      relation: { edgeIds: [entry.edgeId], scope: "edge" },
      point,
    });
  }
  return { main, inner };
}

function nodePortCandidates(
  graph: StDagGraph,
  entries: RouteEntry[],
  markerSize: number,
  groups: GroupInfo[],
  axis: AxisInfo,
): StDagInsertionSite[] {
  const edgeById = new Map(graph.edges.map((edge) => [getEdgeId(edge), edge]));
  const outgoing = new Map<string, RouteEntry[]>();
  const incoming = new Map<string, RouteEntry[]>();
  for (const entry of entries) {
    const edge = edgeById.get(entry.edgeId);
    if (!edge) continue;
    const outList = outgoing.get(edge.source);
    if (outList) outList.push(entry);
    else outgoing.set(edge.source, [entry]);
    const inList = incoming.get(edge.target);
    if (inList) inList.push(entry);
    else incoming.set(edge.target, [entry]);
  }
  const forkGroupBySource = new Map<string, GroupInfo>();
  const joinGroupBySink = new Map<string, GroupInfo>();
  for (const group of groups) {
    if (!forkGroupBySource.has(group.sourceId)) forkGroupBySource.set(group.sourceId, group);
    if (!joinGroupBySink.has(group.sinkId)) joinGroupBySink.set(group.sinkId, group);
  }

  const sites: StDagInsertionSite[] = [];
  for (const node of graph.nodes) {
    const outEntries = outgoing.get(node.id) ?? [];
    const inEntries = incoming.get(node.id) ?? [];
    const outAnchor =
      outEntries.length > 1 ? commonPrefixAnchor(outEntries.map((entry) => entry.points)) : null;
    const inAnchor =
      inEntries.length > 1
        ? commonPrefixAnchor(inEntries.map((entry) => [...entry.points].reverse()))
        : null;
    const junctionHelper = node.type === "junction" && node.interactive === false;
    const outGroup = forkGroupBySource.get(node.id);
    const inGroup = joinGroupBySink.get(node.id);

    if (junctionHelper && outAnchor && inAnchor) {
      const outOk = outAnchor.length + EPSILON >= markerSize;
      const inOk = inAnchor.length + EPSILON >= markerSize;
      if (outOk && inOk) {
        const from = inGroup ? groupEndpoint(inGroup.groupIndex) : portEndpoint("in");
        const to = outGroup ? groupEndpoint(outGroup.groupIndex) : portEndpoint("out");
        sites.push({
          key: mainSiteKey(from, to, axis),
          kind: "main",
          endpoints: { from, to },
          relation: {
            edgeIds: outEntries.map((entry) => entry.edgeId),
            scope: "port",
            anchorNodeId: node.id,
          },
          point: {
            x: (outAnchor.point.x + inAnchor.point.x) / 2,
            y: (outAnchor.point.y + inAnchor.point.y) / 2,
          },
        });
        continue;
      }
    }

    if (outAnchor && outAnchor.length + EPSILON >= markerSize) {
      const from: StDagDropEndpoint = node.id;
      const to: StDagDropEndpoint = outGroup
        ? groupEndpoint(outGroup.groupIndex)
        : portEndpoint("out");
      sites.push({
        key: mainSiteKey(from, to, axis),
        kind: "main",
        endpoints: { from, to },
        relation: {
          edgeIds: outEntries.map((entry) => entry.edgeId),
          scope: "port",
        },
        point: polylinePointAt(outAnchor.points, outAnchor.length / 2),
      });
    }
    if (inAnchor && inAnchor.length + EPSILON >= markerSize) {
      const from: StDagDropEndpoint = inGroup
        ? groupEndpoint(inGroup.groupIndex)
        : portEndpoint("in");
      const to: StDagDropEndpoint = node.id;
      sites.push({
        key: mainSiteKey(from, to, axis),
        kind: "main",
        endpoints: { from, to },
        relation: {
          edgeIds: inEntries.map((entry) => entry.edgeId),
          scope: "port",
        },
        point: polylinePointAt(inAnchor.points, inAnchor.length / 2),
      });
    }
  }
  return sites;
}

function groupSlotCandidates(
  graph: StDagGraph,
  routes: ReadonlyMap<string, XYPosition[]>,
  group: GroupInfo,
): { sides: OrderedSite[]; middles: OrderedSite[] } {
  const { sourceId, sinkId, axisIndex, stepIndex, branchIds } = group;
  const lanes: number[] = [];
  let horizontal = true;
  let split = 0;
  let merge = 0;

  for (const path of branchIds) {
    if (path.length === 0) return { sides: [], middles: [] };
    const inRoute = routeForPair(graph, routes, sourceId, path[0]);
    const outRoute = routeForPair(graph, routes, path[path.length - 1], sinkId);
    if (!inRoute || inRoute.length < 2 || !outRoute || outRoute.length < 2) {
      return { sides: [], middles: [] };
    }
    horizontal = Math.abs(inRoute[0].y - inRoute[1].y) < EPSILON;
    if (branchIds.length === 1) {
      split = horizontal
        ? (inRoute[0].x + inRoute[inRoute.length - 1].x) / 2
        : (inRoute[0].y + inRoute[inRoute.length - 1].y) / 2;
      merge = horizontal
        ? (outRoute[0].x + outRoute[outRoute.length - 1].x) / 2
        : (outRoute[0].y + outRoute[outRoute.length - 1].y) / 2;
    } else {
      split = horizontal ? inRoute[1].x : inRoute[1].y;
      merge = horizontal ? outRoute[outRoute.length - 2].x : outRoute[outRoute.length - 2].y;
    }
    const lane =
      inRoute.length >= 4
        ? horizontal
          ? inRoute[2].y
          : inRoute[2].x
        : horizontal
          ? inRoute[0].y
          : inRoute[0].x;
    lanes.push(lane);
  }
  if (lanes.length === 0) return { sides: [], middles: [] };

  const sorted = [...lanes].sort((a, b) => a - b);
  const gap = sorted.length >= 2 ? Math.abs(sorted[1] - sorted[0]) : 64;
  const slotLanes: number[] = [sorted[0] - gap];
  for (let i = 0; i < sorted.length - 1; i++) slotLanes.push((sorted[i] + sorted[i + 1]) / 2);
  slotLanes.push(sorted[sorted.length - 1] + gap);

  if (Math.abs(merge - split) < EPSILON) return { sides: [], middles: [] };

  const sides: OrderedSite[] = [];
  const middles: OrderedSite[] = [];
  for (let slotIndex = 0; slotIndex < slotLanes.length; slotIndex++) {
    const slotLane = slotLanes[slotIndex];
    const point = horizontal
      ? { x: (split + merge) / 2, y: slotLane }
      : { x: slotLane, y: (split + merge) / 2 };
    const left = slotIndex - 1;
    const right = slotIndex;
    const between: [number | null, number | null] = [
      left >= 0 ? left : null,
      right < sorted.length ? right : null,
    ];
    const side =
      between[0] === null ? "cross-start" : between[1] === null ? "cross-end" : "cross-middle";
    const baseLane = between[0] === null ? sorted[0] : sorted[sorted.length - 1];
    const previewPath =
      side === "cross-middle"
        ? horizontal
          ? [
              { x: split, y: slotLane },
              { x: merge, y: slotLane },
            ]
          : [
              { x: slotLane, y: split },
              { x: slotLane, y: merge },
            ]
        : horizontal
          ? [
              { x: split, y: baseLane },
              { x: split, y: slotLane },
              { x: merge, y: slotLane },
              { x: merge, y: baseLane },
            ]
          : [
              { x: baseLane, y: split },
              { x: slotLane, y: split },
              { x: slotLane, y: merge },
              { x: baseLane, y: merge },
            ];
    const key =
      between[0] === null
        ? `side:[${axisIndex}]:start`
        : between[1] === null
          ? `side:[${axisIndex}]:end`
          : `between:[${axisIndex}]:[b${between[0]}]->[b${between[1]}]`;
    const site: StDagInsertionSite = {
      key,
      kind: "branch",
      endpoints: { from: sourceId, to: sinkId },
      mainIndex: axisIndex,
      between,
      relation: { scope: side },
      point,
      previewPath,
    };
    if (side === "cross-middle") {
      middles.push({ site, order: [stepIndex, between[0] ?? 0, between[1] ?? 0] });
    } else {
      sides.push({ site, order: [stepIndex, side === "cross-start" ? 0 : 1] });
    }
  }
  return { sides, middles };
}

function serialNodeSlotCandidates(
  graph: StDagGraph,
  routes: ReadonlyMap<string, XYPosition[]>,
  anchorId: string,
  inEdges: StDagEdge[],
  outEdges: StDagEdge[],
  stepIndex: number,
  axisIndex: number,
): OrderedSite[] {
  const inRoute = routeForPair(graph, routes, inEdges[0].source, anchorId);
  const outRoute = routeForPair(graph, routes, anchorId, outEdges[0].target);
  if (!inRoute || inRoute.length < 2 || !outRoute || outRoute.length < 2) return [];
  const horizontal = Math.abs(inRoute[0].y - inRoute[1].y) < EPSILON;
  const trunk = horizontal ? inRoute[inRoute.length - 1].y : inRoute[inRoute.length - 1].x;
  const inAxis = (p: XYPosition) => (horizontal ? p.x : p.y);
  const inSpan = Math.abs(inAxis(inRoute[inRoute.length - 1]) - inAxis(inRoute[0]));
  const outSpan = Math.abs(inAxis(outRoute[outRoute.length - 1]) - inAxis(outRoute[0]));
  const inDir = Math.sign(inAxis(inRoute[inRoute.length - 1]) - inAxis(inRoute[0])) || 1;
  const outDir = Math.sign(inAxis(outRoute[outRoute.length - 1]) - inAxis(outRoute[0])) || 1;
  const extend = Math.min(inSpan, outSpan) / 4;
  const split = inAxis(inRoute[inRoute.length - 1]) - inDir * extend;
  const merge = inAxis(outRoute[0]) + outDir * extend;
  const gap = 64;
  const slotLanes = [trunk - gap, trunk + gap];
  if (Math.abs(merge - split) < EPSILON) return [];

  return slotLanes.map((slotLane, slotIndex): OrderedSite => {
    const point = horizontal
      ? { x: (split + merge) / 2, y: slotLane }
      : { x: slotLane, y: (split + merge) / 2 };
    const side = slotIndex === 0 ? "cross-start" : "cross-end";
    const between: [number | null, number | null] = slotIndex === 0 ? [null, 0] : [0, null];
    const previewPath = horizontal
      ? [
          { x: split, y: trunk },
          { x: split, y: slotLane },
          { x: merge, y: slotLane },
          { x: merge, y: trunk },
        ]
      : [
          { x: trunk, y: split },
          { x: slotLane, y: split },
          { x: slotLane, y: merge },
          { x: trunk, y: merge },
        ];
    return {
      site: {
        key: `side:[${axisIndex}]:${slotIndex === 0 ? "start" : "end"}`,
        kind: "branch",
        endpoints: { from: inEdges[0].source, to: outEdges[0].target },
        mainIndex: axisIndex,
        between,
        relation: { scope: side, anchorNodeId: anchorId },
        point,
        previewPath,
      },
      order: [stepIndex, slotIndex],
    };
  });
}

function mainSortKey(
  site: StDagInsertionSite,
  stepByNode: ReadonlyMap<string, number>,
  stepByGroup: ReadonlyMap<number, number>,
): number {
  if (site.kind !== "main") return Number.MAX_SAFE_INTEGER;
  const endpointOrder = (endpoint: StDagDropEndpoint): number => {
    if (typeof endpoint === "string") return stepByNode.get(endpoint) ?? -1;
    if (endpoint.type === "group") return stepByGroup.get(endpoint.index) ?? -1;
    return -1;
  };
  return Math.max(endpointOrder(site.endpoints.from), endpointOrder(site.endpoints.to));
}

function resolveMarkerSize(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_MARKER_SIZE;
  }
  return value;
}

/**
 * 全量落点（唯一模型）。输出按分组顺序排列：
 * 1. main 主轴点位（沿主轴结构顺序）
 * 2. branch 节点/并行组两侧槽位（start/end）
 * 3. branch 并行分支之间槽位（i>j）
 * 4. branch 分支内点位（fork->节点 / 节点->join / 节点->节点）
 */
export function getInsertionSites(
  input: StDagInsertionSitesInput,
  options: StDagInsertionSiteOptions = {},
): StDagInsertionSite[] {
  const markerSize = resolveMarkerSize(options.markerSize);
  const built = buildLayoutStructure(input.graph);
  const groups = collectGroups(input.graph, built);
  const axis = buildAxisInfo(input.graph, built, groups);
  const stepByNode = new Map<string, number>();
  const stepByGroup = new Map<number, number>();
  if (built.ok) {
    built.structure.steps.forEach((step, index) => {
      if (typeof step === "string") stepByNode.set(step, index);
    });
  }
  for (const group of groups) stepByGroup.set(group.groupIndex, group.stepIndex);

  const edgeById = new Map(input.graph.edges.map((edge) => [getEdgeId(edge), edge]));
  const branchEdgeInfos = buildBranchEdgeInfos(input.graph, groups);
  const entries = routeEntries(input.graph, input.edgeRoutes);
  const { main: mainEdges, inner } = edgeCandidates(
    entries,
    markerSize,
    input.edgeRoutes,
    edgeById,
    branchEdgeInfos,
    axis,
  );
  const mainPorts = nodePortCandidates(input.graph, entries, markerSize, groups, axis);
  const mainSites = [...mainEdges, ...mainPorts].sort(
    (first, second) =>
      mainSortKey(first, stepByNode, stepByGroup) - mainSortKey(second, stepByNode, stepByGroup),
  );

  const sides: OrderedSite[] = [];
  const middles: OrderedSite[] = [];
  if (options.branchSlots) {
    for (const group of groups) {
      const slots = groupSlotCandidates(input.graph, input.edgeRoutes, group);
      sides.push(...slots.sides);
      middles.push(...slots.middles);
    }
    if (built.ok) {
      for (let i = 1; i < built.structure.steps.length - 1; i++) {
        const step = built.structure.steps[i];
        if (typeof step !== "string") continue;
        const node = input.graph.nodes.find((item) => item.id === step);
        if (!node || node.interactive === false || node.type === "junction") continue;
        const inEdges = input.graph.edges.filter((edge) => edge.target === step);
        const outEdges = input.graph.edges.filter((edge) => edge.source === step);
        if (inEdges.length === 0 || outEdges.length === 0) continue;
        if (inEdges.length > 1 && outEdges.length > 1) continue;
        sides.push(
          ...serialNodeSlotCandidates(
            input.graph,
            input.edgeRoutes,
            step,
            inEdges,
            outEdges,
            i,
            axis.nodeIndex.get(step) ?? 0,
          ),
        );
      }
    }
  }
  sides.sort((first, second) => compareOrder(first.order, second.order));
  middles.sort((first, second) => compareOrder(first.order, second.order));
  inner.sort((first, second) => compareOrder(first.order, second.order));

  const candidates = [
    ...mainSites,
    ...sides.map((item) => item.site),
    ...middles.map((item) => item.site),
    ...inner.map((item) => item.site),
  ];

  const accepted: StDagInsertionSite[] = [];
  for (const site of candidates) {
    const collides = accepted.some(
      (existing) =>
        Math.hypot(existing.point.x - site.point.x, existing.point.y - site.point.y) <
        markerSize - EPSILON,
    );
    if (!collides) accepted.push(site);
  }
  return accepted;
}

/** 目标稳定 key：直接使用 site.key */
export function getInsertionSiteKey(site: StDagInsertionSite): string {
  return site.key;
}

export function getMoveTargets(
  input: StDagInsertionSitesInput,
  nodeId: string,
  options: StDagInsertionSiteOptions = {},
): StDagInsertionSite[] {
  const { graph } = input;
  if (!graph.nodes.some((node) => node.id === nodeId)) return [];
  const sites = getInsertionSites(input, options);
  const groups = collectGroups(graph);
  let movedGroup: {
    sourceId: string;
    sinkId: string;
    branchIndex: number;
    branchSize: number;
  } | null = null;
  for (const group of groups) {
    for (let branchIndex = 0; branchIndex < group.branchIds.length; branchIndex++) {
      if (group.branchIds[branchIndex].includes(nodeId)) {
        movedGroup = {
          sourceId: group.sourceId,
          sinkId: group.sinkId,
          branchIndex,
          branchSize: group.branchIds[branchIndex].length,
        };
        break;
      }
    }
    if (movedGroup) break;
  }

  return sites.filter((site) => {
    if (site.kind === "main") {
      const { from, to } = site.endpoints;
      if (typeof from === "string" && from === nodeId) return false;
      if (typeof to === "string" && to === nodeId) return false;
      if (site.relation.scope === "port" && site.relation.anchorNodeId === nodeId) return false;
      return true;
    }
    if (site.relation.scope === "branch-inner") {
      if (!movedGroup) return true;
      return site.endpoints.from !== nodeId && site.endpoints.to !== nodeId;
    }
    if (site.relation.anchorNodeId === nodeId) return false;
    if (
      movedGroup &&
      site.endpoints.from === movedGroup.sourceId &&
      site.endpoints.to === movedGroup.sinkId &&
      movedGroup.branchSize === 1 &&
      (site.between[0] === movedGroup.branchIndex || site.between[1] === movedGroup.branchIndex)
    ) {
      return false;
    }
    return true;
  });
}
