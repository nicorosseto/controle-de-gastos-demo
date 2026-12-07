export const emptyState = () => ({
  periods: [],
  entries: [],
  categories: [],
  repasses: [],
  operations: [],
});
export class MemoryStorage {
  constructor(state = emptyState()) {
    this.state = structuredClone(state);
  }
  async read() {
    return structuredClone(this.state);
  }
  async commit(state, { beforeWrite, onDispatch } = {}) {
    await beforeWrite?.();
    await onDispatch?.();
    this.state = structuredClone(state);
  }
}
