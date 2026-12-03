// Tiny helper for authoring level grids readably.
export function grid(w: number, h: number) {
  const g: string[][] = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  const api = {
    rect(x0: number, y0: number, x1: number, y1: number, ch: string) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch;
      return api;
    },
    set(x: number, y: number, ch: string) {
      g[y][x] = ch;
      return api;
    },
    get(x: number, y: number) {
      return g[y]?.[x] ?? '.';
    },
    rows() {
      return g.map((r) => r.join(''));
    },
  };
  return api;
}
