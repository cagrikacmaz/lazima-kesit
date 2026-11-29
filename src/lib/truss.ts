// Parametric pitched truss. Units are metres; y points up.
// Used by the preloader and, later, by the section diagrams, so the drawn
// geometry always follows the same numbers.

export type MemberKind = 'bottom' | 'top' | 'post' | 'web';

export interface Member {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: MemberKind;
  /** draw order key: lower draws first */
  order: number;
}

export interface TrussSpec {
  span: number;
  rise: number;
  panels: number; // even
  heel?: number; // height of the top chord at the supports
  pattern?: 'pratt' | 'howe';
}

export interface Truss {
  span: number;
  rise: number;
  members: Member[];
  nodes: { x: number; y: number }[];
}

export function truss({ span, rise, panels, heel = 0, pattern = 'pratt' }: TrussSpec): Truss {
  const n = panels % 2 ? panels + 1 : panels;
  const half = span / 2;
  const top = (x: number) => heel + (rise - heel) * (1 - Math.abs(x - half) / half);
  const xs = Array.from({ length: n + 1 }, (_, i) => (i * span) / n);

  const members: Member[] = [];
  members.push({ x1: 0, y1: 0, x2: span, y2: 0, kind: 'bottom', order: 0 });
  members.push({ x1: 0, y1: top(0), x2: half, y2: rise, kind: 'top', order: 1 });
  members.push({ x1: span, y1: top(span), x2: half, y2: rise, kind: 'top', order: 1 });
  if (heel > 0) {
    members.push({ x1: 0, y1: 0, x2: 0, y2: heel, kind: 'post', order: 2 });
    members.push({ x1: span, y1: 0, x2: span, y2: heel, kind: 'post', order: 2 });
  }

  // Posts from the centre outwards so the drawing grows from the ridge.
  for (let i = 1; i < n; i++) {
    const d = Math.abs(i - n / 2);
    members.push({ x1: xs[i], y1: 0, x2: xs[i], y2: top(xs[i]), kind: 'post', order: 3 + d * 0.5 });
  }

  // Web diagonals, symmetric about the ridge.
  for (let i = 0; i < n; i++) {
    const left = i < n / 2;
    const a = xs[i];
    const b = xs[i + 1];
    const downToCentre = pattern === 'pratt';
    let m: Member;
    if (left === downToCentre) {
      // from top at a to bottom at b
      m = { x1: a, y1: top(a), x2: b, y2: 0, kind: 'web', order: 0 };
    } else {
      m = { x1: a, y1: 0, x2: b, y2: top(b), kind: 'web', order: 0 };
    }
    // without a heel the end diagonals collapse onto the bottom chord
    if (m.y1 === 0 && m.y2 === 0) continue;
    const d = Math.abs(i + 0.5 - n / 2);
    m.order = 6 + (n / 2 - d) * 0.35;
    members.push(m);
  }

  const nodes = [
    ...xs.map((x) => ({ x, y: 0 })),
    ...xs.slice(1, -1).map((x) => ({ x, y: top(x) })),
    ...(heel > 0 ? [{ x: 0, y: heel }, { x: span, y: heel }] : []),
  ];

  members.sort((p, q) => p.order - q.order);
  return { span, rise, members, nodes };
}

/** Maps truss metres to SVG user units (y down), with padding. */
export function toSvg(t: Truss, scale = 100, pad = 0) {
  const w = t.span * scale + pad * 2;
  const h = t.rise * scale + pad * 2;
  const X = (x: number) => +(x * scale + pad).toFixed(2);
  const Y = (y: number) => +((t.rise - y) * scale + pad).toFixed(2);
  return {
    viewBox: `0 0 ${w.toFixed(0)} ${h.toFixed(0)}`,
    w,
    h,
    members: t.members.map((m) => ({ ...m, x1: X(m.x1), y1: Y(m.y1), x2: X(m.x2), y2: Y(m.y2) })),
    nodes: t.nodes.map((p) => ({ x: X(p.x), y: Y(p.y) })),
  };
}
