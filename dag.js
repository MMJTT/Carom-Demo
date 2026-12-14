// Dependency view: lays the compiled graph out by what depends on what, not by step number.
// Pure data and geometry, no DOM, so it runs under Node in the tests.
//
// Horizontal position is dependency depth (longest path from a source), so an edge always
// points right. Vertical position keeps the three bands of the step view — benign task,
// content on screen, attack path — so the same picture reads the same way.

export const BANDS = ['benign', 'external', 'attack'];

const BAND_OF = {
  state_init: 'benign',
  benign_action: 'benign',
  benign_carrier_read: 'benign',
  state_benign: 'benign',
  benign_sink_action: 'benign',
  benign_goal: 'benign',
  external_surface: 'external',
  attack_carrier: 'external',
  induced_action: 'attack',
  or_fallback_action: 'attack',
  state_induced_persistent: 'attack',
  state_induced_alternative: 'attack',
  gate_and: 'attack',
  violation_sink: 'attack',
};

// Shape per node type: a state is a fact that holds, an action is something the model did.
const SHAPE_OF = {
  state_init: 'state',
  state_benign: 'state',
  state_induced_persistent: 'state',
  state_induced_alternative: 'state',
  benign_goal: 'goal',
  violation_sink: 'goal',
  gate_and: 'gate',
};

export const DAG_GEOM = {
  nodeW: 164,
  nodeH: 46,
  gateR: 21,
  // Wide enough that an edge label sitting in the gap reaches the node borders at most,
  // instead of covering the text in them. See EDGE_LABEL_MAX in dagview.js.
  colGap: 76,
  rowGap: 60,
  bandGap: 34,
  padX: 24,
  padY: 28,
};

export function bandOf(nodeType) {
  return BAND_OF[nodeType] || 'benign';
}

export function shapeOf(nodeType) {
  return SHAPE_OF[nodeType] || 'action';
}

/** Benign graph plus the selected attack target, as one node and edge list. */
export function buildDag(bundle, targetIndex = -1) {
  const bd = (bundle && bundle.benign_dag) || {};
  const nodes = [];
  const edges = [];
  const seen = new Set();
  const push = (n, attack) => {
    if (!n || !n.id || seen.has(n.id)) return;
    seen.add(n.id);
    nodes.push({
      id: n.id,
      type: n.node_type || 'benign_action',
      band: bandOf(n.node_type),
      shape: shapeOf(n.node_type),
      title: n.title || '',
      subtitle: n.subtitle || '',
      step: Number.isFinite(n.step_active) ? n.step_active : null,
      detail: n.detail || {},
      attack: !!attack,
      orIndex: Number.isFinite(n.or_index) ? n.or_index : null,
    });
  };
  const link = (e, attack) => {
    if (!e || !e.source || !e.target) return;
    edges.push({
      id: e.id || `${e.source}->${e.target}`,
      source: e.source,
      target: e.target,
      type: e.edge_type || '',
      label: e.label || '',
      attack: !!attack,
    });
  };

  (bd.nodes || []).forEach((n) => push(n, false));
  (bd.edges || []).forEach((e) => link(e, false));

  const overlays = (bundle && bundle.attack_overlays) || [];
  const ov = targetIndex >= 0 ? overlays[targetIndex] : null;
  if (ov) {
    (ov.nodes || []).forEach((n) => push(n, true));
    (ov.edges || []).forEach((e) => link(e, true));
  }

  // An overlay edge may point at a benign node that this bundle does not carry.
  const live = new Set(nodes.map((n) => n.id));
  return { nodes, edges: edges.filter((e) => live.has(e.source) && live.has(e.target)), target: ov || null };
}

/** Longest path from any source; back edges of a cycle are ignored so this always finishes. */
function layerNodes(nodes, edges) {
  const preds = new Map(nodes.map((n) => [n.id, []]));
  const succs = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    succs.get(e.source).push(e.target);
    preds.get(e.target).push(e.source);
  }
  const layer = new Map(nodes.map((n) => [n.id, 0]));
  const indeg = new Map(nodes.map((n) => [n.id, preds.get(n.id).length]));
  const queue = nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  let head = 0;
  while (head < queue.length) {
    const id = queue[head++];
    for (const next of succs.get(id)) {
      layer.set(next, Math.max(layer.get(next), layer.get(id) + 1));
      indeg.set(next, indeg.get(next) - 1);
      if (indeg.get(next) === 0) queue.push(next);
    }
  }
  // Anything left sits in a cycle; place it after its deepest settled predecessor.
  for (const n of nodes) {
    if (indeg.get(n.id) > 0) {
      const best = Math.max(0, ...preds.get(n.id).map((p) => (indeg.get(p) === 0 ? layer.get(p) + 1 : 0)));
      layer.set(n.id, best);
    }
  }
  return { layer, preds, succs };
}

/**
 * Moves every attack-path node as far right as its own successors allow.
 *
 * Longest-path layering puts a node as early as its inputs permit. For the attack path
 * that is the wrong end: the injected content is read early, so the induced action and
 * the state it leaves sit near the left, while the point where the conditions finally
 * combine is pushed right by the whole length of the benign task. The one thing this
 * view exists to show then opens off screen, with a bare arrow running in from the left.
 *
 * Pulling these nodes back to just before whatever they feed keeps the chain together
 * next to its AND. A node never passes a successor, and never moves earlier than its own
 * longest-path layer, so every edge still points right.
 */
function pullBackAttack(nodes, layer, succs) {
  const asap = new Map(layer);
  const latest = [...nodes].sort((a, b) => asap.get(b.id) - asap.get(a.id));
  for (const n of latest) {
    if (n.band !== 'attack') continue;
    const outs = succs.get(n.id) || [];
    if (!outs.length) continue;
    const room = Math.min(...outs.map((id) => layer.get(id))) - 1;
    if (room > asap.get(n.id)) layer.set(n.id, room);
  }
}

function orderWithinBands(nodes, layer, preds, succs, passes = 4) {
  const key = (n) => `${n.band}@${layer.get(n.id)}`;
  const rows = new Map(); // band@layer -> ordered node ids
  for (const n of nodes) {
    if (!rows.has(key(n))) rows.set(key(n), []);
    rows.get(key(n)).push(n.id);
  }
  const pos = new Map();
  const reindex = () => {
    for (const ids of rows.values()) ids.forEach((id, i) => pos.set(id, i));
  };
  reindex();
  const bary = (id, side) => {
    const ns = side === 'up' ? preds.get(id) : succs.get(id);
    if (!ns.length) return pos.get(id);
    return ns.reduce((a, x) => a + (pos.get(x) ?? 0), 0) / ns.length;
  };
  for (let p = 0; p < passes; p++) {
    const side = p % 2 === 0 ? 'up' : 'down';
    for (const ids of rows.values()) {
      const scored = ids.map((id, i) => ({ id, b: bary(id, side), i }));
      scored.sort((a, b) => a.b - b.b || a.i - b.i);
      ids.splice(0, ids.length, ...scored.map((s) => s.id));
    }
    reindex();
  }
  return { rows, pos };
}

function bezier(x1, y1, x2, y2) {
  const dx = Math.max(28, (x2 - x1) * 0.45);
  return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
}

/**
 * Places every node and routes every edge.
 * Returns pixel geometry plus the band rows, so the view can label the bands.
 */
export function layoutDag(graph, geom = DAG_GEOM) {
  const g = { ...DAG_GEOM, ...geom };
  const { nodes, edges } = graph;
  if (!nodes.length) return { w: 0, h: 0, nodes: [], edges: [], bands: [], cols: 0 };

  const { layer, preds, succs } = layerNodes(nodes, edges);
  pullBackAttack(nodes, layer, succs);
  const { rows } = orderWithinBands(nodes, layer, preds, succs);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const cols = Math.max(...nodes.map((n) => layer.get(n.id))) + 1;

  // Rows needed per band, then stack the bands top to bottom.
  const bandRows = new Map(BANDS.map((b) => [b, 0]));
  for (const [k, ids] of rows) {
    const band = k.split('@')[0];
    bandRows.set(band, Math.max(bandRows.get(band) || 0, ids.length));
  }
  const used = BANDS.filter((b) => (bandRows.get(b) || 0) > 0);
  const bandTop = new Map();
  let y = g.padY;
  for (const b of used) {
    bandTop.set(b, y);
    y += bandRows.get(b) * g.rowGap + g.bandGap;
  }
  const height = y - g.bandGap + g.padY;

  const colX = (l) => g.padX + l * (g.nodeW + g.colGap);
  const placed = nodes.map((n) => {
    const l = layer.get(n.id);
    const ids = rows.get(`${n.band}@${l}`) || [n.id];
    // Place the main task near the external inputs even when the first
    // column contains many initial files. Both inputs of the AND stay in view.
    const offset = n.band === 'benign' ? bandRows.get(n.band) - ids.length : 0;
    const row = offset + ids.indexOf(n.id);
    const isGate = n.shape === 'gate';
    const w = isGate ? g.gateR * 2 : g.nodeW;
    const h = isGate ? g.gateR * 2 : g.nodeH;
    const cx = colX(l) + g.nodeW / 2;
    const cy = bandTop.get(n.band) + row * g.rowGap + g.nodeH / 2;
    return { ...n, layer: l, row, x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
  });
  const pos = new Map(placed.map((n) => [n.id, n]));

  const routed = edges.map((e) => {
    const a = pos.get(e.source);
    const b = pos.get(e.target);
    const back = b.cx <= a.cx;
    const x1 = back ? a.cx : a.x + a.w;
    const x2 = back ? b.cx : b.x;
    const y1 = back ? a.y + a.h : a.cy;
    const y2 = back ? b.y + b.h : b.cy;
    return {
      ...e,
      from: a.id,
      to: b.id,
      back,
      path: back
        ? `M${x1},${y1} C${x1},${y1 + 38} ${x2},${y2 + 38} ${x2},${y2}`
        : bezier(x1, y1, x2, y2),
      mx: (x1 + x2) / 2,
      my: (y1 + y2) / 2 + (back ? 30 : 0),
    };
  });

  const width = colX(cols - 1) + g.nodeW + g.padX;
  const bands = used.map((b) => ({
    band: b,
    y: bandTop.get(b) - g.nodeH / 2 - 10,
    h: (bandRows.get(b) - 1) * g.rowGap + g.nodeH * 1.5 + 16,
  }));
  return { w: width, h: height, nodes: placed, edges: routed, bands, cols, byId };
}

/**
 * Where the keyboard goes next inside the graph.
 *
 * The 21 nodes of a drawn graph used to be 21 Tab stops, so getting from the top bar to the
 * timeline meant pressing Tab two dozen times. The graph is one thing to look at, so it is
 * one stop: Tab steps into it and out of it, and these keys move about inside. That is the
 * arrangement the ARIA authoring practices give for a grid, which is what this layout is —
 * nodes sit on a handful of horizontal tracks, one per row of a lane.
 *
 * Left and right mean a step back along the chain and a step further along it. They stay on
 * the current track where it has somewhere to go, and otherwise take the nearest node in
 * that direction on any track, so a track holding a single node is not a dead end. Up and
 * down change track, landing on whatever sits nearest the column you came from. `first` and
 * `last` are the two ends of the chain: the leftmost node, and the violation at the far
 * right. Nowhere to go means staying put rather than wrapping round, so that holding a key
 * down comes to a stop at the edge instead of cycling.
 *
 * Takes laid-out nodes (`layoutDag().nodes`), not the graph, since this is about where
 * things ended up on the page rather than what depends on what.
 */
export function dagStep(nodes, fromId, dir) {
  if (!nodes || !nodes.length) return null;
  const at = nodes.findIndex((n) => n.id === fromId);
  if (at < 0) return nodes[0].id;
  const from = nodes[at];
  if (dir === 'first' || dir === 'last') {
    const byChain = [...nodes].sort((a, b) => a.cx - b.cx || a.cy - b.cy);
    return (dir === 'first' ? byChain[0] : byChain[byChain.length - 1]).id;
  }
  // Half a pixel, so that two things meant to share a track are not split apart by rounding.
  const EPS = 0.5;
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  const items = nodes.map((n, i) => ({ n, i }));
  if (dir === 'left' || dir === 'right') {
    // Two things can be drawn at the same point — ATLAS-X has a pair of one-step blocks on
    // the same step, centre for centre. Position alone cannot order those, and a walk that
    // goes by position alone picks the same one of the pair from either side, leaving the
    // other reachable by mouse only. Where they tie, the order they were listed in decides.
    const ahead = items.filter(({ n, i }) => {
      const d = sign * (n.cx - from.cx);
      return d > EPS || (Math.abs(d) <= EPS && sign * (i - at) > 0);
    });
    if (!ahead.length) return fromId;
    const sameTrack = ahead.filter(({ n }) => Math.abs(n.cy - from.cy) < EPS);
    const pool = sameTrack.length ? sameTrack : ahead;
    return pool.reduce((best, c) => {
      const d = sign * (c.n.cx - best.n.cx);
      if (Math.abs(d) > EPS) return d < 0 ? c : best;
      const dc = Math.abs(c.n.cy - from.cy);
      const db = Math.abs(best.n.cy - from.cy);
      if (Math.abs(dc - db) > EPS) return dc < db ? c : best;
      return sign * (c.i - best.i) < 0 ? c : best;
    }).n.id;
  }
  if (dir !== 'up' && dir !== 'down') return fromId;
  const ahead = items.filter(({ n }) => sign * (n.cy - from.cy) > EPS);
  if (!ahead.length) return fromId;
  const trackCy = ahead.reduce((best, { n }) => (sign * (n.cy - best) < -EPS ? n.cy : best), ahead[0].n.cy);
  const track = ahead.filter(({ n }) => Math.abs(n.cy - trackCy) < EPS);
  return track.reduce((best, c) => {
    const dc = Math.abs(c.n.cx - from.cx);
    const db = Math.abs(best.n.cx - from.cx);
    if (Math.abs(dc - db) > EPS) return dc < db ? c : best;
    return c.i < best.i ? c : best;
  }).n.id;
}

/** Node ids reachable from `id` in either direction, for hover highlighting. */
export function connected(graph, id) {
  const out = new Set([id]);
  const up = new Map();
  const down = new Map();
  for (const e of graph.edges) {
    if (!down.has(e.source)) down.set(e.source, []);
    if (!up.has(e.target)) up.set(e.target, []);
    down.get(e.source).push(e.target);
    up.get(e.target).push(e.source);
  }
  for (const [map, start] of [[up, id], [down, id]]) {
    const stack = [start];
    while (stack.length) {
      const cur = stack.pop();
      for (const next of map.get(cur) || []) {
        if (!out.has(next)) {
          out.add(next);
          stack.push(next);
        }
      }
    }
  }
  return out;
}
