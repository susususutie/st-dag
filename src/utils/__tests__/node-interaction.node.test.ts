import { describe, expect, it } from "vite-plus/test";
import { isNodeDragBlockedTarget, isNodeSelectionBlockedTarget } from "../node-interaction.ts";

type Attrs = Record<string, string | true>;

class FakeElement {
  constructor(
    public readonly tag: string,
    public readonly attrs: Attrs = {},
    public parent: FakeElement | null = null,
  ) {}

  getAttribute(name: string): string | null {
    const v = this.attrs[name];
    if (v === true) return "";
    return typeof v === "string" ? v : null;
  }

  matches(selector: string): boolean {
    // supports tag, [attr], [attr='x'], tag[attr], [attr]:not([attr='false']), comma-separated
    return selector.split(",").some((part) => this.matchesOne(part.trim()));
  }

  private matchesOne(selector: string): boolean {
    if (selector.includes(":not(")) {
      // handle [contenteditable]:not([contenteditable='false'])
      const [base, notPart] = selector.split(":not(");
      const notSel = notPart.slice(0, -1);
      return this.matchesOne(base) && !this.matchesOne(notSel);
    }
    if (selector.startsWith("[")) {
      const m = selector.match(/^\[([^=\]]+)(?:=['"]([^'"]*)['"])?\]$/);
      if (!m) return false;
      const [, name, value] = m;
      if (!(name in this.attrs)) return false;
      if (value === undefined) return true;
      return this.getAttribute(name) === value;
    }
    const m = selector.match(/^([a-z]+)(\[.+\])?$/);
    if (!m) return false;
    const [, tag, attr] = m;
    if (this.tag !== tag) return false;
    if (!attr) return true;
    return this.matchesOne(attr);
  }

  closest(selector: string): FakeElement | null {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let cur: FakeElement | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parent;
    }
    return null;
  }

  contains(node: unknown): boolean {
    let cur = node as FakeElement | null;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parent;
    }
    return false;
  }
}

function tree() {
  const root = new FakeElement("div", { "data-node-id": "n1" });
  const plain = new FakeElement("span", {}, root);
  const button = new FakeElement("button", {}, root);
  const buttonInner = new FakeElement("span", {}, button);
  const link = new FakeElement("a", { href: "#" }, root);
  const input = new FakeElement("input", {}, root);
  const roleButton = new FakeElement("div", { role: "button" }, root);
  const noSelect = new FakeElement("div", { "data-st-no-select": true }, root);
  const noDrag = new FakeElement("div", { "data-st-no-drag": true }, root);
  const handle = new FakeElement("span", { "data-st-drag-handle": true }, root);
  const contentEditable = new FakeElement("div", { contenteditable: "true" }, root);
  const contentEditableOff = new FakeElement("div", { contenteditable: "false" }, root);
  const nestedDraggable = new FakeElement("div", { draggable: "true" }, root);
  const nestedDraggableInner = new FakeElement("span", {}, nestedDraggable);
  return {
    root,
    plain,
    button,
    buttonInner,
    link,
    input,
    roleButton,
    noSelect,
    noDrag,
    handle,
    contentEditable,
    contentEditableOff,
    nestedDraggable,
    nestedDraggableInner,
  };
}

describe("isNodeSelectionBlockedTarget", () => {
  it("非元素目标或根外目标不阻止选中", () => {
    const { root, plain } = tree();
    const outside = new FakeElement("button", {});
    expect(isNodeSelectionBlockedTarget(null, root as unknown as Element)).toBe(false);
    expect(
      isNodeSelectionBlockedTarget({} as unknown as EventTarget, root as unknown as Element),
    ).toBe(false);
    expect(
      isNodeSelectionBlockedTarget(outside as unknown as EventTarget, root as unknown as Element),
    ).toBe(false);
    expect(
      isNodeSelectionBlockedTarget(plain as unknown as EventTarget, root as unknown as Element),
    ).toBe(false);
  });

  it("交互控件/禁选区/拖拽手柄阻止选中", () => {
    const t = tree();
    const root = t.root as unknown as Element;
    for (const el of [
      t.button,
      t.buttonInner,
      t.link,
      t.input,
      t.roleButton,
      t.noSelect,
      t.handle,
      t.contentEditable,
    ]) {
      expect(isNodeSelectionBlockedTarget(el as unknown as EventTarget, root), el.tag).toBe(true);
    }
    // contenteditable=false 不命中 contenteditable 选择器
    expect(isNodeSelectionBlockedTarget(t.contentEditableOff as unknown as EventTarget, root)).toBe(
      false,
    );
  });
});

describe("isNodeDragBlockedTarget", () => {
  it("普通内容不阻止拖拽", () => {
    const { root, plain } = tree();
    expect(
      isNodeDragBlockedTarget(plain as unknown as EventTarget, root as unknown as Element),
    ).toBe(false);
  });

  it("交互控件/禁拖区/拖拽手柄阻止整节点拖拽", () => {
    const t = tree();
    const root = t.root as unknown as Element;
    for (const el of [t.button, t.link, t.input, t.noDrag, t.handle, t.roleButton]) {
      expect(isNodeDragBlockedTarget(el as unknown as EventTarget, root), el.tag).toBe(true);
    }
  });

  it("嵌套 draggable 子元素阻止整节点拖拽，根自身 draggable 不阻止", () => {
    const t = tree();
    const root = t.root as unknown as Element;
    expect(isNodeDragBlockedTarget(t.nestedDraggable as unknown as EventTarget, root)).toBe(true);
    expect(isNodeDragBlockedTarget(t.nestedDraggableInner as unknown as EventTarget, root)).toBe(
      true,
    );
    // 根自身可拖拽时不应被自己的 draggable 属性拦截
    t.root.attrs["draggable"] = "true";
    expect(isNodeDragBlockedTarget(t.plain as unknown as EventTarget, root)).toBe(false);
  });
});
