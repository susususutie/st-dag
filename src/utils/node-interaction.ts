const NATIVE_INTERACTIVE_SELECTOR = [
  "button",
  "a[href]",
  "area[href]",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "audio[controls]",
  "video[controls]",
  "iframe",
  "object",
  "embed",
  "[contenteditable]:not([contenteditable='false'])",
  "[tabindex]",
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="listbox"]',
  '[role="option"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[role="menu"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="tab"]',
  '[role="treeitem"]',
].join(",");

const DRAG_HANDLE_SELECTOR = "[data-st-dag-drag-handle]";
const SELECTION_BLOCK_SELECTOR = `${NATIVE_INTERACTIVE_SELECTOR},${DRAG_HANDLE_SELECTOR},[data-st-dag-no-select]`;
const DRAG_BLOCK_SELECTOR = `${NATIVE_INTERACTIVE_SELECTOR},${DRAG_HANDLE_SELECTOR},[data-st-dag-no-drag]`;

function closestElement(target: EventTarget | null): Element | null {
  if (!target || typeof target !== "object" || !("closest" in target)) return null;
  const candidate = target as Element;
  return typeof candidate.closest === "function" ? candidate : null;
}

function closestWithin(
  target: EventTarget | null,
  root: Element,
  selector: string,
): Element | null {
  const hit = closestElement(target)?.closest(selector);
  if (!hit || hit === root || !root.contains(hit)) return null;
  return hit;
}

/** 点击是否落在节点内交互控件或显式禁选区域上，避免误触发节点选中 */
export function isNodeSelectionBlockedTarget(target: EventTarget | null, root: Element): boolean {
  return closestWithin(target, root, SELECTION_BLOCK_SELECTOR) !== null;
}

/** 整节点拖拽是否应从该目标开始；交互控件、禁拖区域与嵌套拖拽源保留自身行为 */
export function isNodeDragBlockedTarget(target: EventTarget | null, root: Element): boolean {
  if (closestWithin(target, root, DRAG_BLOCK_SELECTOR)) return true;
  const nestedDraggable = closestElement(target)?.closest("[draggable='true']");
  return !!nestedDraggable && nestedDraggable !== root && root.contains(nestedDraggable);
}
