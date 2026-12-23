import type {
  StDagEditOutcome,
  StDagInsertionSite,
  StDagInsertionSiteOptions,
  StDagInsertionSitesInput,
} from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagEdge, StDagGraph } from "../types/st.ts";
import {
  getEdgeId,
  moveNodeAfterNode,
  moveNodeBeforeNode,
  moveNodeToEdge,
  moveNodeToParallelAnchor,
  moveNodeToParallelBranch,
} from "./editing.ts";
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

function routeEntries(graph: StDagGraph, routes: ReadonlyMap<string, XYPosition[]>): RouteEntry[] {
  return graph.edges.flatMap((edge): RouteEntry[] => {
    const edgeId = getEdgeId(edge);
    const points = routes.get(edgeId);
    if (!points || points.length < 2) return [];
    return [{ edgeId, points, segments: toSegments(points) }];
  });
}

function edgeSiteCandidates(
  entries: RouteEntry[],
  markerSize: number,
  allRoutes: ReadonlyMap<string, XYPosition[]>,
): StDagInsertionSite[] {
  const allSegments = Array.from(allRoutes, ([edgeId, points]) => ({
    edgeId,
    segments: toSegments(points),
  }));
  const sites: StDagInsertionSite[] = [];
  for (const entry of entries) {
    const blockers = allSegments
      .filter((item) => item.edgeId !== entry.edgeId)
      .flatMap((item) => item.segments);
    // 进入目标节点的末段沿布局主轴；优先在此落点，短于标记直径时才退到最长独占子段
    const approach = entry.segments[entry.segments.length - 1];
    const pick = (preferredHorizontal?: boolean) => {
      const candidate = longestExclusivePiece(entry.segments, blockers, preferredHorizontal);
      return candidate && candidate.end - candidate.start + EPSILON >= markerSize
        ? candidate
        : null;
    };
    const piece = pick(approach?.horizontal) ?? pick();
    if (!piece) continue;
    const middle = (piece.start + piece.end) / 2;
    const coordinate = middle;
    const point = piece.segment.horizontal
      ? { x: coordinate, y: piece.segment.fixed }
      : { x: piece.segment.fixed, y: coordinate };
    sites.push({ kind: "edge", edgeId: entry.edgeId, point });
  }
  return sites;
}

function nodePortCandidates(
  graph: StDagGraph,
  entries: RouteEntry[],
  markerSize: number,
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

    if (junctionHelper && outAnchor && inAnchor) {
      // 隐藏 junction 同时扇入/扇出时只保留一个间隙目标，避免左右两侧 + 重复
      const outOk = outAnchor.length + EPSILON >= markerSize;
      const inOk = inAnchor.length + EPSILON >= markerSize;
      if (outOk && inOk) {
        sites.push({
          kind: "node-out",
          nodeId: node.id,
          point: {
            x: (outAnchor.point.x + inAnchor.point.x) / 2,
            y: (outAnchor.point.y + inAnchor.point.y) / 2,
          },
          edgeIds: outEntries.map((entry) => entry.edgeId),
        });
        continue;
      }
      if (outOk || inOk) {
        // 只有一侧可用时走常规逻辑，保留可用侧
      } else {
        continue;
      }
    }

    if (outAnchor && outAnchor.length + EPSILON >= markerSize) {
      const distance = outAnchor.length / 2;
      sites.push({
        kind: "node-out",
        nodeId: node.id,
        point: polylinePointAt(outAnchor.points, distance),
        edgeIds: outEntries.map((entry) => entry.edgeId),
      });
    }
    if (inAnchor && inAnchor.length + EPSILON >= markerSize) {
      // 反向折线从节点指向前驱，与边流向相反
      const distance = inAnchor.length / 2;
      sites.push({
        kind: "node-in",
        nodeId: node.id,
        point: polylinePointAt(inAnchor.points, distance),
        edgeIds: inEntries.map((entry) => entry.edgeId),
      });
    }
  }
  return sites;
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

function groupSlots(
  graph: StDagGraph,
  routes: ReadonlyMap<string, XYPosition[]>,
  sourceId: string,
  group: string[][],
  sinkId: string,
  variant: "group" | "serial",
): StDagInsertionSite[] {
  const lanes: number[] = [];
  let horizontal = true;
  let trunk = 0;
  let split = 0;
  let merge = 0;

  for (const path of group) {
    if (path.length === 0) return [];
    const inRoute = routeForPair(graph, routes, sourceId, path[0]);
    const outRoute = routeForPair(graph, routes, path[path.length - 1], sinkId);
    if (!inRoute || inRoute.length < 2 || !outRoute || outRoute.length < 2) return [];
    horizontal = Math.abs(inRoute[0].y - inRoute[1].y) < EPSILON;
    trunk = horizontal ? inRoute[0].y : inRoute[0].x;
    if (group.length === 1) {
      // 串行单节点：在边中点分叉/汇合，预览成围绕节点的并行分支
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
    const lane = inRoute.length >= 4 ? (horizontal ? inRoute[2].y : inRoute[2].x) : trunk;
    lanes.push(lane);
  }
  if (lanes.length === 0) return [];

  const sorted = [...lanes].sort((a, b) => a - b);
  const gap = sorted.length >= 2 ? Math.abs(sorted[1] - sorted[0]) : 64;
  const slotLanes: number[] = [sorted[0] - gap];
  for (let i = 0; i < sorted.length - 1; i++) slotLanes.push((sorted[i] + sorted[i + 1]) / 2);
  slotLanes.push(sorted[sorted.length - 1] + gap);

  if (Math.abs(merge - split) < EPSILON) return [];

  return slotLanes.map((slotLane, slotIndex) => {
    const point = horizontal
      ? { x: (split + merge) / 2, y: slotLane }
      : { x: slotLane, y: (split + merge) / 2 };
    const slotRole = (slotIndex === 0 || slotIndex === slotLanes.length - 1 ? "edge" : "middle") as
      | "edge"
      | "middle";
    const baseLane = slotIndex === 0 ? sorted[0] : sorted[sorted.length - 1];
    const previewPath =
      slotRole === "middle"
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
    return {
      kind: "branch-slot" as const,
      sourceId,
      sinkId,
      point,
      previewPath,
      branchIndex: slotIndex,
      variant,
      slotRole,
    };
  });
}

function serialNodeSlots(
  graph: StDagGraph,
  routes: ReadonlyMap<string, XYPosition[]>,
  anchorId: string,
  inEdges: StDagEdge[],
  outEdges: StDagEdge[],
): StDagInsertionSite[] {
  const inRoute = routeForPair(graph, routes, inEdges[0].source, anchorId);
  const outRoute = routeForPair(graph, routes, anchorId, outEdges[0].target);
  if (!inRoute || inRoute.length < 2 || !outRoute || outRoute.length < 2) return [];
  const horizontal = Math.abs(inRoute[0].y - inRoute[1].y) < EPSILON;
  // 干线 y/x 取锚点端口侧，避免多入时误用某条分支的 lane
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

  return slotLanes.map((slotLane, slotIndex) => {
    const point = horizontal
      ? { x: (split + merge) / 2, y: slotLane }
      : { x: slotLane, y: (split + merge) / 2 };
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
      kind: "branch-slot" as const,
      sourceId: inEdges[0].source,
      sinkId: outEdges[0].target,
      anchorNodeId: anchorId,
      point,
      previewPath,
      branchIndex: slotIndex,
      variant: "serial" as const,
      slotRole: "edge" as const,
    };
  });
}

function branchSlotCandidates(
  graph: StDagGraph,
  routes: ReadonlyMap<string, XYPosition[]>,
): StDagInsertionSite[] {
  const built = buildLayoutStructure(graph);
  if (!built.ok) return [];
  const sites: StDagInsertionSite[] = [];
  const steps = built.structure.steps;

  let prevTails: string[] = [];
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
      sites.push(...groupSlots(graph, routes, sourceId, step, sinkId, "group"));
    }
    const tails: string[] = [];
    for (const path of step) if (path.length > 0) tails.push(path[path.length - 1]);
    prevTails = tails.length > 0 ? tails : prevTails;
  }

  for (let i = 1; i < steps.length - 1; i++) {
    const step = steps[i];
    if (typeof step !== "string") continue;
    const node = graph.nodes.find((n) => n.id === step);
    if (!node || node.interactive === false || node.type === "junction") continue;
    const inEdges = graph.edges.filter((e) => e.target === step);
    const outEdges = graph.edges.filter((e) => e.source === step);
    if (inEdges.length === 0 || outEdges.length === 0) continue;
    if (inEdges.length > 1 && outEdges.length > 1) continue;
    sites.push(...serialNodeSlots(graph, routes, step, inEdges, outEdges));
  }

  return sites;
}

function resolveMarkerSize(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_MARKER_SIZE;
  }
  return value;
}

/**
 * 从认证布局快照计算可拖入新节点的目标位置。
 *
 * - 边目标位于该边独占子段（不与其他逻辑边共线重叠）的中点；
 * - 扇出/扇入端口位于该节点所有出道/入道公共干线的中点；
 * - 不满足独占/公共段或可用长度不足的目标不返回；
 * - 目标中心间距小于 markerSize 时，按稳定顺序保留先出现的，省略其余。
 */
export function getInsertionSites(
  input: StDagInsertionSitesInput,
  options: StDagInsertionSiteOptions = {},
): StDagInsertionSite[] {
  const markerSize = resolveMarkerSize(options.markerSize);
  const entries = routeEntries(input.graph, input.edgeRoutes);
  const candidates = [
    ...edgeSiteCandidates(entries, markerSize, input.edgeRoutes),
    ...nodePortCandidates(input.graph, entries, markerSize),
  ];
  if (options.branchSlots) {
    candidates.push(...branchSlotCandidates(input.graph, input.edgeRoutes));
  }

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

/** 目标稳定 key：边目标按 edgeId，端口目标按 kind + nodeId，分支槽按组与序号。 */
export function getInsertionSiteKey(site: StDagInsertionSite): string {
  if (site.kind === "edge") return `edge:${site.edgeId}`;
  if (site.kind === "branch-slot")
    return `branch:${site.sourceId}:${site.sinkId}:${site.branchIndex}`;
  return `${site.kind}:${site.nodeId}`;
}

function sameGraph(first: StDagGraph, second: StDagGraph): boolean {
  if (first.nodes.length !== second.nodes.length || first.edges.length !== second.edges.length) {
    return false;
  }
  const nodeSignature = (graph: StDagGraph) =>
    graph.nodes
      .map((node) => node.id)
      .sort()
      .join("|");
  if (nodeSignature(first) !== nodeSignature(second)) return false;
  const edgeSignature = (graph: StDagGraph) =>
    graph.edges
      .map((edge) => `${edge.source}->${edge.target}`)
      .sort()
      .join("|");
  return edgeSignature(first) === edgeSignature(second);
}

function moveOutcomeForTarget(
  graph: StDagGraph,
  nodeId: string,
  site: StDagInsertionSite,
): StDagEditOutcome {
  if (site.kind === "edge") return moveNodeToEdge(graph.nodes, graph.edges, nodeId, site.edgeId);
  if (site.kind === "node-out") {
    return moveNodeAfterNode(graph.nodes, graph.edges, nodeId, site.nodeId);
  }
  if (site.kind === "branch-slot") {
    if (site.anchorNodeId) {
      return moveNodeToParallelAnchor(graph.nodes, graph.edges, nodeId, site.anchorNodeId);
    }
    return moveNodeToParallelBranch(graph.nodes, graph.edges, nodeId, site.sourceId, site.sinkId);
  }
  return moveNodeBeforeNode(graph.nodes, graph.edges, nodeId, site.nodeId);
}

/**
 * 从认证布局快照计算节点移动的可用目标。
 *
 * - 排除被拖节点自身端口；
 * - 入边映射到源节点出端口（无端口时按“插到源节点后”处理），再做同图/可行性过滤；
 * - 并行组内节点：排除其分支边界边（前后边）与相邻槽位（放回原位的槽位）；
 * - 串行节点：保留出边，排除自身串行锚点槽位；
 * - 其余目标按编辑事务预检过滤（失败或同图则排除）。
 */
export function getMoveTargets(
  input: StDagInsertionSitesInput,
  nodeId: string,
  options: StDagInsertionSiteOptions = {},
): StDagInsertionSite[] {
  const { graph } = input;
  if (!graph.nodes.some((node) => node.id === nodeId)) return [];
  const sites = getInsertionSites(input, options);
  const edgeById = new Map(graph.edges.map((edge) => [getEdgeId(edge), edge]));

  const built = buildLayoutStructure(graph);
  let movedGroup: {
    sourceId: string;
    sinkId: string;
    branchIndex: number;
    branchSize: number;
  } | null = null;
  if (built.ok) {
    let prevTails: string[] = [];
    for (let i = 0; i < built.structure.steps.length; i++) {
      const step = built.structure.steps[i];
      if (typeof step === "string") {
        prevTails = [step];
        continue;
      }
      const sourceId = prevTails[0];
      let sinkId: string | undefined;
      for (let j = i + 1; j < built.structure.steps.length; j++) {
        const next = built.structure.steps[j];
        if (typeof next === "string") {
          sinkId = next;
          break;
        }
      }
      if (sourceId && sinkId) {
        for (let bi = 0; bi < step.length; bi++) {
          if (step[bi].includes(nodeId)) {
            movedGroup = { sourceId, sinkId, branchIndex: bi, branchSize: step[bi].length };
            break;
          }
        }
      }
      const tails: string[] = [];
      for (const path of step) if (path.length > 0) tails.push(path[path.length - 1]);
      prevTails = tails.length > 0 ? tails : prevTails;
      if (movedGroup) break;
    }
  }

  const outEdgeCount = graph.edges.filter((edge) => edge.source === nodeId).length;
  const hasPort = (kind: "node-out" | "node-in", targetId: string) =>
    sites.some((site) => site.kind === kind && site.nodeId === targetId);

  const mapped = sites.flatMap((site): StDagInsertionSite[] => {
    if (site.kind === "edge") {
      const edge = edgeById.get(site.edgeId);
      if (!edge) return [];
      // 入边：映射到源节点出端口（无端口时按“插到源节点后”处理）
      if (edge.target === nodeId) {
        if (hasPort("node-out", edge.source)) return [];
        return [
          { kind: "node-out", nodeId: edge.source, edgeIds: [site.edgeId], point: site.point },
        ];
      }
      // 出边：并行组内节点的出边属于分支边界，不作为落点；串行扇出节点保留
      if (edge.source === nodeId) {
        if (movedGroup) return [];
        if (outEdgeCount > 1) return [site];
        return [];
      }
      return [site];
    }
    if (site.kind === "branch-slot") {
      // 自身串行锚点槽位
      if (site.anchorNodeId === nodeId) return [];
      // 单节点分支：相邻槽位（放回原位）无意义；多节点分支可移到相邻槽位
      if (
        movedGroup &&
        movedGroup.branchSize === 1 &&
        site.sourceId === movedGroup.sourceId &&
        site.sinkId === movedGroup.sinkId &&
        (site.branchIndex === movedGroup.branchIndex ||
          site.branchIndex === movedGroup.branchIndex + 1)
      ) {
        return [];
      }
      return [site];
    }
    if (site.nodeId === nodeId) return [];
    return [site];
  });

  return mapped.filter((site) => {
    if (site.kind === "edge") {
      const edge = edgeById.get(site.edgeId);
      // 串行扇出节点的出边保留显示
      if (edge && edge.source === nodeId && outEdgeCount > 1) return true;
    }
    if (site.kind === "branch-slot") {
      // 被拖节点所在组的非相邻槽位：保留显示
      if (
        movedGroup &&
        site.sourceId === movedGroup.sourceId &&
        site.sinkId === movedGroup.sinkId
      ) {
        const adjacent =
          movedGroup.branchSize === 1 &&
          (site.branchIndex === movedGroup.branchIndex ||
            site.branchIndex === movedGroup.branchIndex + 1);
        return !adjacent;
      }
      // 被拖节点作为组源/汇的组槽位：保留显示
      if (site.sourceId === nodeId || site.sinkId === nodeId) return true;
      // 其他槽位按预检过滤
    }
    const outcome = moveOutcomeForTarget(graph, nodeId, site);
    return outcome.ok && !sameGraph(graph, { nodes: outcome.nodes, edges: outcome.edges });
  });
}
