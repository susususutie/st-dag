import { describe, expect, it } from "vite-plus/test";
import type { Site } from "../../types/canvas.ts";
import { DEFAULT_SITE_SIZE, resolveDropTargetEnabled, resolveSiteSize } from "../drop-targets.ts";

const SCOPES: Array<Site["relation"]["scope"]> = [
  "edge",
  "port",
  "branch-inner",
  "start",
  "middle",
  "end",
];

function makeSite(scope: Site["relation"]["scope"]): Site {
  const base = { key: scope, endpoints: { from: "a", to: "b" }, point: { x: 0, y: 0 } };
  if (scope === "edge" || scope === "port") {
    return { ...base, kind: "main", relation: { edgeIds: [], scope } };
  }
  return {
    ...base,
    kind: "branch",
    mainIndex: 0,
    between: [0, 0],
    relation: { scope },
    previewPath: [],
  };
}

function matchedScopes(enabled: Parameters<typeof resolveDropTargetEnabled>[0]): string[] {
  const resolved = resolveDropTargetEnabled(enabled);
  return SCOPES.filter((scope) => resolved.matches(makeSite(scope), "insert"));
}

describe("resolveDropTargetEnabled", () => {
  it("缺省等同 serial，覆盖主轴与分支内串行点位", () => {
    expect(matchedScopes(undefined)).toEqual(["edge", "port", "branch-inner"]);
    expect(matchedScopes("serial")).toEqual(["edge", "port", "branch-inner"]);
    expect(resolveDropTargetEnabled(undefined).branchSlots).toBe(false);
  });

  it("布尔与数组配置按 scope 映射过滤，并决定是否生成分支槽位", () => {
    expect(matchedScopes(true)).toEqual(SCOPES);
    expect(resolveDropTargetEnabled(true).branchSlots).toBe(true);
    expect(matchedScopes(false)).toEqual([]);
    expect(resolveDropTargetEnabled(false).branchSlots).toBe(false);
    expect(matchedScopes(["branch-edge"])).toEqual(["start", "end"]);
    expect(resolveDropTargetEnabled(["branch-edge"]).branchSlots).toBe(true);
    expect(matchedScopes(["branch-middle"])).toEqual(["middle"]);
    expect(resolveDropTargetEnabled(["branch-middle"]).branchSlots).toBe(true);
    expect(matchedScopes(["serial", "branch-middle"])).toEqual([
      "edge",
      "port",
      "branch-inner",
      "middle",
    ]);
  });

  it("函数形式保留逐 Site 与 mode 精细控制", () => {
    const site = makeSite("middle");
    const resolved = resolveDropTargetEnabled(
      (target, mode) => target.relation.scope === "middle" && mode === "move",
    );
    expect(resolved.branchSlots).toBe(true);
    expect(resolved.matches(site, "move")).toBe(true);
    expect(resolved.matches(site, "insert")).toBe(false);
    expect(resolved.matches(makeSite("edge"), "move")).toBe(false);
  });
});

describe("resolveSiteSize", () => {
  it("非法或缺省值回退默认 24，合法正数保持原值", () => {
    expect(resolveSiteSize(undefined)).toBe(DEFAULT_SITE_SIZE);
    expect(resolveSiteSize(0)).toBe(DEFAULT_SITE_SIZE);
    expect(resolveSiteSize(-10)).toBe(DEFAULT_SITE_SIZE);
    expect(resolveSiteSize(Number.NaN)).toBe(DEFAULT_SITE_SIZE);
    expect(resolveSiteSize(Number.POSITIVE_INFINITY)).toBe(DEFAULT_SITE_SIZE);
    expect(resolveSiteSize(32)).toBe(32);
  });
});
