/** happy-dom 没有 DataTransfer，用最小实现验证外部拖入 payload 与 dropEffect。 */
export class FakeDataTransfer {
  effectAllowed = "none";
  dropEffect = "none";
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
}

export function dragEvent(
  type: string,
  dataTransfer: FakeDataTransfer,
  init: MouseEventInit = {},
): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
  return event;
}
