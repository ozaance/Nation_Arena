export type Handler<T> = (data: T) => void;
export class Emitter<M extends Record<string, unknown>> {
  private h: { [K in keyof M]?: Handler<M[K]>[] } = {};
  private any: ((type: keyof M, data: unknown) => void)[] = [];
  on<K extends keyof M>(type: K, fn: Handler<M[K]>) { (this.h[type] ??= []).push(fn); return () => { this.h[type] = this.h[type]!.filter((f) => f !== fn); }; }
  onAny(fn: (type: keyof M, data: unknown) => void) { this.any.push(fn); return () => { this.any = this.any.filter((f) => f !== fn); }; }
  emit<K extends keyof M>(type: K, data: M[K]) {
    this.h[type]?.forEach((f) => f(data));
    this.any.forEach((f) => f(type, data));
  }
}
