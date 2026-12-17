import type {
  StDagInsertionSite,
  StDagInsertionSiteOptions,
  StDagInsertionSitesInput,
} from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagGraph } from "../types/st-dag.ts";
import { getEdgeId } from "./editing.ts";

const EPSILON = 1e-6;
const DEFAULT_MARKER_SIZE = 24;

interface Segment {
  horizontal: boolean;
  /** 水平段为 y，垂直段为 x */
  fixed: number;
  start: number;
  end: number;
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
      });
    } else if (Math.abs(from.x - to.x) < EPSILON && Math.abs(from.y - to.y) >= EPSILON) {
      segments.push({
        horizontal: false,
        fixed: from.x,
        start: Math.min(from.y, to.y),
        end: Math.max(from.y, to.y),
      });
    }
  }
  return segments;
}

/** 找出只属于该边的子段中长度最长的一段；无独占子段时返回 null。 */
function longestExclusivePiece(
  segments: Segment[],
  blockers: Segment[],
): { segment: Segment; start: number; end: number } | null {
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
}

function polylineMidpoint(points: XYPosition[]): PolylineAnchor | null {
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    total += Math.hypot(
      points[index].x - points[index - 1].x,
      points[index].y - points[index - 1].y,
    );
  }
  if (total < EPSILON) return null;
  const half = total / 2;
  let walked = 0;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (walked + length >= half) {
      const ratio = length < EPSILON ? 0 : (half - walked) / length;
      return {
        point: { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio },
        length: total,
      };
    }
    walked += length;
  }
  return { point: points[points.length - 1], length: total };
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
  return polylineMidpoint(prefix);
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
    const piece = longestExclusivePiece(entry.segments, blockers);
    if (!piece) continue;
    const length = piece.end - piece.start;
    if (length + EPSILON < markerSize) continue;
    const middle = (piece.start + piece.end) / 2;
    const point = piece.segment.horizontal
      ? { x: middle, y: piece.segment.fixed }
      : { x: piece.segment.fixed, y: middle };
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
    if (outEntries.length > 1) {
      const anchor = commonPrefixAnchor(outEntries.map((entry) => entry.points));
      if (anchor && anchor.length + EPSILON >= markerSize) {
        sites.push({
          kind: "node-out",
          nodeId: node.id,
          point: anchor.point,
          edgeIds: outEntries.map((entry) => entry.edgeId),
        });
      }
    }
    const inEntries = incoming.get(node.id) ?? [];
    if (inEntries.length > 1) {
      const anchor = commonPrefixAnchor(inEntries.map((entry) => [...entry.points].reverse()));
      if (anchor && anchor.length + EPSILON >= markerSize) {
        sites.push({
          kind: "node-in",
          nodeId: node.id,
          point: anchor.point,
          edgeIds: inEntries.map((entry) => entry.edgeId),
        });
      }
    }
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
