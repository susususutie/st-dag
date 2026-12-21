/** jsdom 没有 DataTransfer，用最小实现验证拖拽 payload 与 drag image。 */
export class FakeDataTransfer {
  effectAllowed = "none";
  dropEffect = "none";
  readonly dragImageCalls: Array<{ image: Element; x: number; y: number }> = [];
  private readonly data = new Map<string, string>();

  get types(): string[] {
    return [...this.data.keys()];
  }

  setData(type: string, value: string): void {
    this.data.set(type, value);
  }

  getData(type: string): string {
    return this.data.get(type) ?? "";
  }

  clearData(type?: string): void {
    if (type === undefined) {
      this.data.clear();
      return;
    }
    this.data.delete(type);
  }

  setDragImage(image: Element, x: number, y: number): void {
    this.dragImageCalls.push({ image, x, y });
  }
}

/** 用 MouseEvent 携带 clientX/clientY，避免 jsdom 缺少 DragEvent 导致坐标丢失 */
export function dragEvent(
  type: string,
  dataTransfer: FakeDataTransfer,
  init: MouseEventInit = {},
): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
  return event;
}
