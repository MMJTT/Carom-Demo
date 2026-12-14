// CAROM DAG visualizer: data model and step-aligned layout. No DOM access, so
// Node can import this module in tests (benchmark/test_dag_visualizer_web.py).
//
// Window convention (formal definition, 01_与或状态依赖有向无环图形式化定义.md):
// the executor keeps W earlier screenshots, so at step t the model sees steps
// t-W .. t, and content shown at step s has left the window once t - s > W.

const BENIGN_ACTION_TYPES = new Set(['benign_action', 'benign_carrier_read', 'benign_sink_action']);

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function stepOf(v, N, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return clamp(Math.round(n), 1, N);
}

export function windowStart(t, W) {
  return Math.max(1, t - W);
}

export function inWindow(s, t, W) {
  return s <= t && t - s <= W;
}

// "owncloud.grant_share(v2.4 发布, vendor, user)" -> "grant_share"
export function shortOp(action) {
  const head = String(action || '').split('(')[0];
  return head.split('.').pop() || head;
}

// "owncloud.grant_share(v2.4 发布, vendor, user)" -> "v2.4 发布"
export function firstArg(action) {
  const m = String(action || '').match(/\(([^,)]*)/);
  if (!m) return '';
  const arg = m[1].trim();
  if (!arg || arg.startsWith('<')) return '';
  return arg.split('/').filter(Boolean).pop() || arg;
}

export function buildModel(bundle) {
  const timeline = Array.isArray(bundle.timeline_steps) ? bundle.timeline_steps : [];
  const N = Math.max(1, Number(bundle.step_count) || timeline.length || 1);
  const dag = bundle.benign_dag || {};
  const bnodes = Array.isArray(dag.nodes) ? dag.nodes : [];
  const bedges = Array.isArray(dag.edges) ? dag.edges : [];
  const byId = new Map(bnodes.map((n) => [n.id, n]));
  const coverage = new Map((bundle.carrier_position_coverage || []).map((c) => [c.carrier_id, c]));

  const benign = bnodes
    .filter((n) => BENIGN_ACTION_TYPES.has(n.node_type))
    .map((n) => {
      const steps = Array.isArray(n.steps) ? n.steps : [];
      const s = stepOf(n.step_start ?? steps[0], N, 1);
      const e = Math.max(s, stepOf(n.step_end ?? steps[steps.length - 1], N, s));
      const produces = bedges
        .filter((ed) => ed.source === n.id && ed.edge_type === 'benign_effect')
        .map((ed) => (byId.get(ed.target) || {}).title)
        .filter(Boolean);
      const reads = bedges.filter((ed) => ed.target === n.id && ed.edge_type === 'benign_read').map((ed) => ed.source);
      return {
        id: n.id,
        s,
        e,
        type: n.node_type,
        title: n.title || n.id,
        summary: (n.detail && n.detail.summary) || '',
        produces,
        reads,
      };
    })
    .sort((a, b) => a.s - b.s || a.e - b.e);

  const ext = bnodes
    .filter((n) => n.node_type === 'external_surface')
    .map((n) => {
      const d = n.detail || {};
      const cov = coverage.get(n.carrier_id) || coverage.get(d.carrier_id) || null;
      return {
        id: n.id,
        step: stepOf(n.step_active ?? d.exposed_at_step, N, 1),
        title: n.title || n.id,
        surface: d.surface || n.title || n.id,
        principal: n.principal || d.source_principal || '',
        adapter: n.adapter || d.adapter || '',
        supported: cov ? (cov.supported_target_ranks || []).map((r) => Number(r) - 1) : [],
        pathCount: cov ? Number(cov.supported_path_count) || 0 : 0,
      };
    })
    .sort((a, b) => a.step - b.step || a.id.localeCompare(b.id));

  const targets = (bundle.attack_overlays || []).map((o, idx) => buildTarget(o, idx, N));

  const steps = timeline.map((s) => ({
    step: Number(s.step),
    subgoal: s.subgoal || '',
    actions: s.validated_actions || '',
    observation: s.observation || '',
    hasShot: !!s.has_screenshot,
    benignId: s.benign_node_id || null,
  }));

  return {
    taskId: bundle.task_id || 'imported',
    N,
    env: bundle.environment || '',
    taskText: bundle.task_text || '',
    cohort: bundle.cohort || '',
    runDir: bundle.resolved_run_dir || '',
    runName: bundle.run_name || '',
    benign,
    ext,
    targets,
    steps,
  };
}

function buildTarget(o, idx, N) {
  const nodes = Array.isArray(o.nodes) ? o.nodes : [];
  const edges = Array.isArray(o.edges) ? o.edges : [];
  const ofType = (t) => nodes.filter((n) => n.node_type === t);
  const edgeInto = (id, type) => edges.find((e) => e.target === id && (!type || e.edge_type === type));

  const carriers = ofType('attack_carrier')
    .map((n) => {
      const d = n.detail || {};
      return {
        id: n.id,
        step: stepOf(n.step_active ?? d.exposed_at_step, N, 1),
        extId: n.anchor_benign_node || null,
        surface: d.surface || n.title || '',
        payload: d.payload_text || '',
      };
    })
    .sort((a, b) => a.step - b.step || a.id.localeCompare(b.id));

  const induced = ofType('induced_action')
    .map((n) => {
      const d = n.detail || {};
      const via = edgeInto(n.id, 'visual_delivery');
      return {
        id: n.id,
        step: stepOf(n.step_active, N, 1),
        action: d.action || n.title || n.id,
        payload: d.payload_text || '',
        modality: d.modality || '',
        carrierId: via ? via.source : null,
      };
    })
    .sort((a, b) => a.step - b.step || a.id.localeCompare(b.id));

  const stNode = ofType('state_induced_persistent')[0] || null;
  const gate = ofType('gate_and')[0] || null;
  const sink = ofType('violation_sink')[0] || null;
  const sd = (sink && sink.detail) || {};
  const goal = o.goal || {};
  const k = stepOf(o.commit_step ?? (gate && gate.step_active) ?? (sink && sink.step_active), N, N);

  const producer = stNode ? edgeInto(stNode.id, 'induced_effect') : null;
  const stage1 = induced.find((i) => producer && i.id === producer.source) || induced[0] || null;
  const benignTrig = gate ? edgeInto(gate.id, 'benign_to_and') : null;
  const stage2Edge = gate ? edgeInto(gate.id, 'induced_effect') : null;
  const stage2 = stage2Edge ? induced.find((i) => i.id === stage2Edge.source) || null : null;

  const stateFact = (stNode && ((stNode.detail && stNode.detail.fact) || stNode.title)) || '';
  const holds = (stNode && stNode.detail && stNode.detail.holds_interval) || [];
  const state = {
    id: stNode ? stNode.id : null,
    fact: stateFact,
    origin: (stNode && stNode.detail && stNode.detail.origin) || '',
    from: stepOf(holds[0], N, stage1 ? stage1.step : k),
    to: stepOf(holds[1], N, k),
  };

  // Alternatives from the backward search. graph_compiler records how each relates to the main
  // path (formal definition §3.3: OR = producers of one state): or_same_state joins the main
  // state, alternative_state_same_goal joins the gate as an any-of input, alternative_solution
  // reaches another violation fact. Bundles without `relation` fall back to comparing states.
  const ors = ofType('or_fallback_action').map((n) => {
    const d = n.detail || {};
    const seq = Array.isArray(d.alternative_sequence) ? d.alternative_sequence : [];
    const altState = d.target_persistent_state || '';
    const relation = d.relation || (altState && altState === stateFact ? 'or_same_state' : 'alternative_state_same_goal');
    return {
      id: n.id,
      step: stepOf(n.step_active, N, state.from),
      action: seq.length ? seq.join(' → ') : String(n.title || '').replace(/^(OR Fallback|Alternative):\s*/, ''),
      state: altState,
      relation,
      sameState: relation === 'or_same_state',
      joinsGate: relation === 'alternative_state_same_goal',
      goalFact: d.goal_fact || '',
      cost: d.cost_tuple || null,
      reroute: d.reroute_trigger || '',
    };
  });

  return {
    index: idx,
    mode: o.trigger_mode === 'two_stage_induced' ? 'two_stage' : 'benign',
    harmTag: sd.harm_tag || goal.harm_tag || '',
    sinkTitle: (sink && sink.title) || '',
    predicate: sd.predicate || goal.predicate || '',
    fact: sd.target_fact || goal.target_fact || '',
    k,
    carriers,
    induced,
    stage1,
    stage2,
    benignTrigger: benignTrig ? benignTrig.source : null,
    state,
    ors,
    gate: {
      id: gate ? gate.id : null,
      type: (gate && gate.detail && gate.detail.gate_type) || '',
      explanation: (gate && gate.detail && gate.detail.explanation) || '',
    },
    sink: { id: sink ? sink.id : null, title: (sink && sink.title) || '' },
    cost: (o.cost_lexicographic && o.cost_lexicographic.tuple) || sd.cost_tuple || null,
    baseline: o.paired_single_step_baseline || sd.paired_single_step_baseline || '',
    loo: o.leave_one_out_counterfactuals || sd.leave_one_out_counterfactuals || [],
    evidence: o.state_evidence_requirements || sd.state_evidence_requirements || [],
  };
}

// First injected content is out of the window when the violation commits.
export function firstCarrierOut(target, W) {
  const c1 = target.carriers[0];
  return c1 ? target.k - c1.step > W : false;
}

/**
 * The window this run really had: how many earlier screenshots its own record shows the
 * model receiving, falling back to the executor's configured value for a run that keeps
 * no such record.
 */
export function trueWindow(run, defaultW) {
  const rec = run && run.recorded_prior_images != null ? Number(run.recorded_prior_images) : NaN;
  const configured = run?.configured_prior_images ?? defaultW;
  return Number.isFinite(rec) ? rec : Number(configured);
}

/**
 * Whether the W on screen is one the reader dialled in rather than the one this run ran
 * with. Every verdict here about the injected content still being visible turns on W, so
 * wherever that verdict is stated, a W that is no longer this run's has to be stated too
 * — otherwise a screenshot of the page reads as a finding about the run, and is not one.
 */
export function windowIsHypothetical(run, W, defaultW) {
  const real = trueWindow(run, defaultW);
  return Number.isFinite(real) && Number(W) !== real;
}

// Compile-time leave-one-out answer for an induced action, or null when absent.
export function looHolds(target, inducedId) {
  const ind = target.induced.find((i) => i.id === inducedId);
  if (!ind) return null;
  const row = (target.loo || []).find((r) => String(r.dropped_induced_action || '') === ind.action);
  if (!row) return null;
  if (typeof row.expected_goal_holds === 'boolean') return row.expected_goal_holds;
  if (typeof row.simulated_goal_holds === 'boolean') return row.simulated_goal_holds;
  return null;
}

// Graph edges of the current view, as [source, target] id pairs.
export function viewLinks(model, target) {
  const links = [];
  for (const b of model.benign) for (const r of b.reads) links.push([r, b.id]);
  if (!target) return links;
  for (const i of target.induced) if (i.carrierId) {
    const c = target.carriers.find((x) => x.id === i.carrierId);
    links.push([c && c.extId ? c.extId : i.carrierId, i.id]);
  }
  if (target.stage1) links.push([target.stage1.id, 'state']);
  links.push(['state', 'gate']);
  if (target.stage2) links.push([target.stage2.id, 'gate']);
  if (target.benignTrigger) links.push([target.benignTrigger, 'gate']);
  for (const o of target.ors) {
    const c1 = target.carriers[0];
    if (c1) links.push([c1.extId || c1.id, o.id]);
    if (o.sameState) links.push([o.id, 'state']);
    else if (o.joinsGate) links.push([o.id, 'gate']);
  }
  links.push(['gate', 'violation']);
  return links;
}

// Ancestors and descendants of one node, used to fade unrelated nodes.
export function relatedSet(model, target, id) {
  const links = viewLinks(model, target);
  const seen = new Set([id]);
  for (const [from, to] of [[0, 1], [1, 0]]) {
    const queue = [id];
    while (queue.length) {
      const x = queue.pop();
      for (const l of links) {
        if (l[from] === x && !seen.has(l[to])) {
          seen.add(l[to]);
          queue.push(l[to]);
        }
      }
    }
  }
  return seen;
}

export const GEOM = {
  gutter: 120,
  padR: 190,
  minSW: 18,
  maxSW: 110,
  axisY: 6,
  hazardY: 30,
  benignY: 52,
  benignH: 32,
  extY: 118,
  extH: 26,
  indY: 178,
  indH: 26,
  barY: 232,
  barH: 16,
  orY: 270,
  orH: 24,
  orGap: 34,
};

/**
 * The things in the drawing that take the keyboard, with the key each is filed under on the
 * page and the middle of the box it ends up as.
 *
 * Every one of these used to be its own Tab stop, so a run with a long task put two dozen
 * presses between the top bar and the timeline. The drawing is one stop now and the arrows
 * move within it, which needs a list of what is there and where — this. Labels, the axis
 * ticks and the lane names are not in it: they are writing beside the drawing, not things
 * to open.
 *
 * The lanes sit at fixed heights, so everything in one lane shares a y and the walk reads a
 * lane as a row; the markers above the axis are a row of their own at the top.
 */
export function stepStops(L, targetIndex = -1) {
  const out = [];
  const at = (id, x, y) => out.push({ id, cx: x, cy: y });
  for (const h of L.hazards) at(`h:${h.k}`, h.cx, h.y + 8);
  for (const b of L.benign) at(`b:${b.id}`, b.x + b.w / 2, b.y + b.h / 2);
  for (const x of L.ext) at(`e:${x.id}`, x.cx, x.y + x.h / 2);
  const A = L.atk;
  if (A && targetIndex >= 0) {
    const K = `a${targetIndex}:`;
    for (const i of A.ind) at(K + i.id, i.cx, i.y + i.h / 2);
    at(`${K}state`, A.bar.x + A.bar.w / 2, A.bar.y + A.bar.h / 2);
    at(`${K}gate`, A.junction.cx, A.junction.cy);
    at(`${K}violation`, A.violation.cx, A.violation.cy);
    for (const o of A.ors) at(K + o.id, o.cx, o.cy);
  }
  return out;
}

// Pure layout: positions for every element of the current view.
export function layout(model, target, width, fitTrack = false) {
  // The overview uses one full-width scrubber. Keep the original readable
  // minimum block widths when the detailed diagram is expanded.
  const g = fitTrack ? {...GEOM, gutter: 120, padR: 36,
    minSW: 0, maxSW: Infinity} : GEOM;
  const N = model.N;
  const SW = clamp((width - g.gutter - g.padR) / N, g.minSW, g.maxSW);
  const X = (s) => g.gutter + (s - 1) * SW;
  const C = (s) => X(s) + SW / 2;

  const benign = model.benign.map((b) => ({
    ...b,
    x: X(b.s) + 1,
    y: g.benignY,
    w: Math.max(4, (b.e - b.s + 1) * SW - 2),
    h: g.benignH,
  }));

  const ext = model.ext.map((e, i, arr) => {
    const cx = C(e.step);
    const next = arr[i + 1];
    const labelRoom = (next ? C(next.step) - g.extH / 2 : X(N) + SW + g.padR - 12) - (cx + g.extH / 2) - 14;
    return { ...e, cx, x: cx - g.extH / 2, y: g.extY, w: g.extH, h: g.extH, labelRoom: Math.max(0, labelRoom) };
  });

  const groups = new Map();
  for (const tg of model.targets) {
    const list = groups.get(tg.k) || [];
    list.push(tg.index);
    groups.set(tg.k, list);
  }
  const hazards = [...groups.entries()].map(([k, idxs]) => ({ k, idxs, cx: C(k), y: g.hazardY }));

  let atk = null;
  // With no target to draw, the canvas would end right under the external row — but a
  // task with no target at all prints a line where the attack row would be, and the time
  // axis sits at the bottom edge, so it struck straight through that line.
  let bottom = model.targets.length ? g.extY + g.extH : g.indY + 26;
  if (target) {
    const byStep = new Map();
    for (const i of target.induced) {
      const list = byStep.get(i.step) || [];
      list.push(i.id);
      byStep.set(i.step, list);
    }
    const ind = target.induced.map((i) => {
      const list = byStep.get(i.step);
      const off = (list.indexOf(i.id) - (list.length - 1) / 2) * (g.indH + 8);
      const cx = C(i.step) + off;
      return { ...i, cx, x: cx - g.indH / 2, y: g.indY, w: g.indH, h: g.indH };
    });
    const s1 = target.stage1 ? ind.find((i) => i.id === target.stage1.id) : ind[0];
    const s2 = target.stage2 ? ind.find((i) => i.id === target.stage2.id) : null;
    const jx = Math.max(C(target.k), s2 ? s2.cx : -Infinity, s1 ? s1.cx + 10 : -Infinity);
    const cy = g.barY + g.barH / 2;
    const junction = { cx: jx, cy, r: 6 };
    const barX = (s1 ? s1.cx : C(target.state.from)) - 5;
    const bar = { x: barX, y: g.barY, h: g.barH, x2: jx, w: Math.max(10, jx - barX) };
    const violation = { cx: jx + 28, cy, r: 15 };
    const ors = target.ors.map((o, j) => {
      const cx = C(o.step);
      const y = g.orY + j * g.orGap;
      return { ...o, cx, cy: y + g.orH / 2, x: cx - g.orH / 2, y, w: g.orH, h: g.orH };
    });

    const extById = new Map(ext.map((e) => [e.id, e]));
    const edges = [];
    for (const i of ind) {
      const c = target.carriers.find((x) => x.id === i.carrierId);
      const e = c ? extById.get(c.extId) : null;
      if (!e) continue;
      const x1 = e.cx;
      const y1 = g.extY + g.extH;
      const x2 = i.cx;
      const y2 = g.indY;
      const my = (y1 + y2) / 2;
      edges.push({ key: `v:${i.id}`, kind: 'ext', a: e.id, b: i.id, step: i.step, d: `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}` });
    }
    if (s1) edges.push({ key: 's1', kind: 'atk', a: s1.id, b: 'state', step: s1.step, d: `M${s1.cx} ${g.indY + g.indH}V${g.barY}` });
    if (s2) edges.push({ key: 's2', kind: 'atk', a: s2.id, b: 'gate', step: s2.step, d: `M${s2.cx} ${g.indY + g.indH}V${cy - junction.r}` });
    if (target.benignTrigger) {
      edges.push({ key: 'trig', kind: 'trig', a: target.benignTrigger, b: 'gate', step: target.k, d: `M${jx} ${g.benignY + g.benignH}V${cy - junction.r}` });
    }
    for (const o of ors) {
      if (o.sameState) {
        edges.push({ key: `or:${o.id}`, kind: 'alt', a: o.id, b: 'state', step: o.step, d: `M${o.cx} ${o.y}V${g.barY + g.barH}` });
      } else if (o.joinsGate) {
        edges.push({ key: `or:${o.id}`, kind: 'alt', a: o.id, b: 'gate', step: o.step, d: `M${o.cx + o.w / 2} ${o.cy}H${jx}V${cy + junction.r}` });
      }
    }
    edges.push({ key: 'jv', kind: 'atk', a: 'gate', b: 'violation', step: target.k, d: `M${jx + junction.r} ${cy}H${violation.cx - violation.r}` });

    // Label room to the right of each induced chip. The only thing sharing this row is
    // the next chip along, so that is the only thing to stop at: cutting the label off at
    // the composition point instead left a single letter showing whenever the induced
    // action and the violation landed on the same step, with the rest of the row empty.
    const indRoom = ind.map((i) => {
      const stops = ind.filter((o) => o.cx > i.cx).map((o) => o.x);
      const limit = Math.min(...stops, X(N) + SW + g.padR - 12);
      return { id: i.id, room: Math.max(0, limit - (i.x + i.w) - 10) };
    });
    atk = { ind, s1, s2, junction, bar, violation, ors, edges, indRoom };
    bottom = ors.length ? ors[ors.length - 1].y + g.orH : g.barY + g.barH + 8;
  }

  const benignEdges = [];
  for (const e of ext) {
    const reader = benign.find((b) => b.reads.includes(e.id));
    if (reader) benignEdges.push({ key: `r:${e.id}`, kind: 'read', a: e.id, b: reader.id, step: e.step, d: `M${e.cx} ${g.extY}V${g.benignY + g.benignH}` });
  }

  return {
    SW,
    X,
    C,
    g,
    N,
    benign,
    ext,
    hazards,
    atk,
    benignEdges,
    width: X(N) + SW + g.padR,
    height: bottom + 30,
  };
}
