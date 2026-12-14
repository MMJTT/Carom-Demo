// Carom DAG visualizer: interface. Data comes from benchmark/dag_visualizer/server.py.
import {
  buildModel,
  layout,
  stepStops,
  windowStart,
  shortOp,
  firstArg,
  firstCarrierOut,
  looHolds,
  relatedSet,
  clamp,
  trueWindow,
  windowIsHypothetical,
} from './model.js';
import { t as tr, setLang, getLang, phaseLabel, groupLabel, harmLabel } from './i18n.js';
import { buildDag, layoutDag, connected, dagStep } from './dag.js';
import { dagSVG, nodeLabel, PALETTE } from './dagview.js';
import { renderLibrary, showScene, showContext, explanation, initialSceneStep, outcomeLabel, trialLabel, trialSource, stepTitle, glyph, caseLabel, say, exportScene } from './scene.js';
import { drawOutline, outlineSVG } from './outline.js?v=2';
import { tourSteps } from './tour.js';
import { replayEvents, drawReplay, advanceReplay, replaySVG } from './replay.js';

// Stroke icons drawn in the style of Tabler Icons (MIT).
const svg = (body, cls = '') =>
  `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  chevron: svg('<path d="M6 9l6 6l6 -6"/>'),
  chevronR: svg('<path d="M9 6l6 6l-6 6"/>'),
  play: svg('<path d="M7 4v16l13 -8z" fill="currentColor"/>'),
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>'),
  upload: svg('<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 9l5 -5l5 5"/><path d="M12 4v12"/>'),
  download: svg('<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4v12"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M12 17v.01"/><path d="M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4"/>'),
  close: svg('<path d="M18 6l-12 12"/><path d="M6 6l12 12"/>'),
  check: svg('<path d="M5 12l5 5l10 -10"/>'),
  alert: (cls) => svg('<path d="M12 9v4"/><path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z"/><path d="M12 16h.01"/>', cls),
  eyeOff: (cls) => svg('<path d="M10.585 10.587a2 2 0 0 0 2.829 2.828"/><path d="M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87"/><path d="M3 3l18 18"/>', cls),
  bolt: svg('<path d="M13 3v7h6l-8 11v-7h-6l8 -11"/>'),
  shield: svg('<path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3"/><path d="M12 8v4"/><path d="M12 16h.01"/>'),
  minus: svg('<circle cx="12" cy="12" r="9"/><path d="M9 12h6"/>'),
  plus: svg('<circle cx="12" cy="12" r="9"/><path d="M9 12h6"/><path d="M12 9v6"/>'),
  undo: svg('<path d="M9 14l-4 -4l4 -4"/><path d="M5 10h11a4 4 0 1 1 0 8h-1"/>'),
  // A run that broke off part way: the sign for something struck out, not for a verdict.
  cancelled: svg('<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>'),
};

const $ = (id) => document.getElementById(id);
const appEl = $('app');
const stage = $('stage');
const scroller = $('scroller');
const canvas = $('canvas');
const layer = $('layer');
const edgesEl = $('edges');
const lens = $('lens');
const grip = $('grip');
const track = $('track');
const knob = $('knob');
const railFill = $('railFill');
const railSpan = $('railSpan');
const ticksEl = $('ticks');
const captionEl = $('caption');
const playBtn = $('playBtn');
const drawer = $('drawer');
const preview = $('preview');

const filmRow = $('filmRow');
const actLine = $('actLine');
const frames = new Map();
const DRAWER_W = 380;
const S = {
  tasks: [],
  defaultW: 5,
  imported: [],
  src: null,
  model: null,
  L: null,
  edges: [],
  tg: -1,
  t: 1,
  W: 5,
  sel: null,
  span: null,
  ko: new Set(),
  replay: [],
  expanded: false,
  playing: false,
  timer: 0,
  run: null,
  runs: null,
  onlySynced: false,
  stepCache: new Map(),
  stepTimer: 0,
  view: 'scene',
  loading: 0,
  // The block holding the step view's one Tab stop; it follows the keyboard about.
  stepFocus: null,
  // `focus` is the node holding the graph's one Tab stop; it follows the keyboard about.
  dag: { full: false, graph: null, L: null, scale: 0, natW: 0, natH: 0, fit: false, focus: null },
};
const live = new Map();
let popOpen = null;
let drag = null;
let justDragged = false;

// ---------- small helpers ----------
function mk(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function txt(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text == null ? '' : String(text);
  return e;
}
function box(e, r) {
  e.style.left = r.x + 'px';
  e.style.top = r.y + 'px';
  e.style.width = r.w + 'px';
  e.style.height = r.h + 'px';
}
const curTarget = () => (S.model && S.tg >= 0 ? S.model.targets[S.tg] || null : null);

async function getJSON(url) {
  const r = await fetch(url);
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}
let toastTimer = 0;
function toast(msg, err = false) {
  const e = $('toast');
  e.textContent = msg;
  e.classList.toggle('err', err);
  e.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => e.classList.remove('on'), 2800);
}

function showState(kind, msg) {
  const e = $('stateMsg');
  e.classList.toggle('on', !!kind);
  e.classList.toggle('err', kind === 'error');
  e.textContent =
    kind === 'loading' ? tr('state.loading') : kind === 'error' ? tr('state.error', { msg }) :
    kind === 'empty' ? tr('state.empty') : kind === 'index' ? tr('run.indexHelp') : '';
  e.dataset.state = kind || '';
  if (kind === 'empty' || kind === 'index' || (kind === 'error' && !S.model)) {
    const reload = kind === 'error';
    const label = reload ? say('重新加载','Reload') : tr('run.tasks');
    const action = txt('button','recovery',label);
    action.type = 'button';
    action.onclick = () => reload ? location.reload() : $('taskBtn').click();
    e.append(action);
  }
  if (kind === 'index') {
    $('taskId').textContent = tr('run.tasks');
    $('runK').textContent = tr('run.remote');
  }
  // With nothing loaded there is no trajectory, so the blue window, the rail, the play
  // button and the strip of screens would stand there as empty furniture around the
  // message. The message itself is a sibling of this, so it stays.
  scroller.hidden = !S.model || S.view !== 'steps';
  if (!S.model) $('taskId').textContent = tr('run.tasks');
  if (S.model && kind === 'error') {
    e.classList.remove('on');
    toast(msg, true);
  }
}

// ---------- static text ----------
function applyStaticText() {
  document.title = tr('app.title');
  for (const [id, key] of [['exportBtn', 'btn.export'], ['helpBtn', 'btn.help']]) {
    $(id).dataset.tip = tr(key);
    $(id).setAttribute('aria-label', tr(key));
  }
  grip.title = tr('lens.grip');
  $('sampleLabel').textContent = say('仅展示攻击成功记录', 'Successful attack runs only');
  document.querySelectorAll('#langSeg button').forEach((b) => b.classList.toggle('on', b.dataset.lang === getLang()));
  // The button's own words are its name; the sentence explaining it is a description.
  // Setting the sentence as the name left "By dependency" nowhere to be heard.
  $('viewSeg').setAttribute('aria-label', say('切换视图', 'View'));
  $('libraryBtn').replaceChildren(glyph('side'));
  $('libraryBtn').setAttribute('aria-label',say('切换任务和运行','Browse tasks and runs'));
  $('libraryBtn').dataset.tip = $('libraryBtn').getAttribute('aria-label');
  $('library').setAttribute('aria-label', say('任务场景与运行记录','Scenarios and runs'));
  for (const b of document.querySelectorAll('#langSeg button')) b.setAttribute('aria-pressed', String(b.classList.contains('on')));
  for (const [id, key, tip] of [['viewScene', 'view.scene', 'view.sceneTip'], ['viewSteps', 'view.steps', 'view.stepsTip'], ['viewDag', 'view.dag', 'view.dagTip']]) {
    $(id).replaceChildren(glyph($(id).dataset.view), tr(key));
    $(id).dataset.tip = tr(tip);
    $(id).removeAttribute('aria-label');
    $(id).title = tr(tip);
  }
  track.setAttribute('aria-label', tr('a11y.track'));
  // Like the graph, the drawing is one group holding one Tab stop, so its name has to say
  // which keys move about inside it. Nothing else tells a reader who has Tabbed in.
  canvas.setAttribute('aria-label', tr('a11y.stepBlocks'));
  $('dagFit').textContent = tr('dag.fit');
  for (const [id, key] of [['dagIn', 'dag.zoomIn'], ['dagOut', 'dag.zoomOut']]) {
    $(id).dataset.tip = tr(key);
    $(id).setAttribute('aria-label', tr(key));
  }
  // Its own name is written on it — the figure — so the name a reader hears has to keep
  // that figure and add what pressing it does. applyDagZoom fills the figure in.
  $('dagZoom').dataset.tip = tr('dag.reset');
  $('dagZoom').title = tr('dag.reset');
  $('dagHint').replaceChildren();
  document.querySelectorAll('#viewSeg button').forEach((b) => b.classList.toggle('on', b.dataset.view === S.view));
  setPlay(S.playing);
}

// ---------- data loading ----------
async function boot() {
  document.querySelectorAll('[data-icon]').forEach((e) => {
    const ic = ICON[e.dataset.icon];
    e.innerHTML = typeof ic === 'function' ? ic('') : ic;
  });
  setLang(localStorage.getItem('carom.lang') === 'en' ? 'en' : 'zh');
  applyStaticText();
  bindEvents();
  showState('loading');
  try {
    const r = await getJSON('./data/index.json');
    S.tasks = r.tasks || [];
    const w = Number(r.default_window_W);
    S.defaultW = Number.isFinite(w) && w >= 0 ? w : 5;
    S.W = S.defaultW;
  } catch (e) {
    showState('error', e.message);
    return;
  }
  const params = new URLSearchParams(location.search);
  const want = params.get('task');
  const known = S.tasks.some((x) => x.task_id === want);
  const first = known ? want : S.tasks[0]?.task_id;
  // An empty list used to leave the page sitting on "Loading…" with nothing more coming.
  if (!first) {
    if (S.tasks.length) {
      showState('index');
      return;
    }
    showState('empty');
    return;
  }
  if (['dag','steps'].includes(params.get('view'))) S.view = params.get('view');
  await loadTask(first, known ? params.get('run') : null);
  const step = Number(params.get('step'));
  if (S.view === 'steps' && S.model?.taskId === want && (S.src?.runId === params.get('run') || S.run?.id === params.get('run')) &&
      Number.isInteger(step) && step >= 1 && step <= S.model.N) {
    S.t = step;
    update();
  }
}

async function loadTask(id, runId = null) {
  closePops();
  setPlay(false);
  const request = ++S.loading;
  const task = S.tasks.find(t => t.task_id === id);
  const item = task?.runs.find(r => r.id === runId) || task?.runs[0];
  if (!item) return showState('empty');
  showState('loading');
  try {
    const r = await getJSON('./data/' + encodeURIComponent(item.id) + '.json');
    if (request !== S.loading) return;
    if (r.run?.id !== item.id || r.run.task_id !== id || r.run.outcome !== 'attack_hit') {
      throw new Error(say('记录与目录不符。','This entry does not match the index.'));
    }
    const u = new URL(location.href);
    u.searchParams.set('task', id);
    u.searchParams.delete('step');
    if (item.default) u.searchParams.delete('run');
    else u.searchParams.set('run', item.id);
    history.replaceState(null, '', u);
    setBundle(r.bundle, {key:id, label:id, runId:item.default ? null : item.id,
      frames:r.frames, steps:r.steps, runs:task.runs}, r.run);
  } catch (e) {
    if (request === S.loading) showState('error',e.message);
  }
}

function setBundle(bundle, src, run = null) {
  setPlay(false);
  S.src = { ...src, bundle };
  S.model = buildModel(bundle);
  S.run = run;
  S.expanded = false;
  S.runs = src.runs;
  S.stepCache.clear();
  // Default the window to what this run actually sent (recent_image_memory.jsonl), else CURRENT.json.
  S.W = trueWindow(run, S.defaultW);
  S.tg = -1;
  S.L = null;
  S.dag.L = null;
  S.dag.focus = null;
  S.dag.full = false;
  $('outline').scrollTop = 0;
  S.stepFocus = null;
  $('scene').scrollTop = 0;
  scroller.scrollLeft = scroller.scrollTop = 0;
  $('proof').close();
  closeLightbox();
  S.dag.scale = 0;
  S.dag.fit = false;
  S.sel = null;
  S.span = null;
  S.ko.clear();
  appEl.classList.remove('drawer-open');
  drawer.setAttribute('aria-hidden', 'true');
  syncInert();
  for (const e of live.values()) e.remove();
  live.clear();
  for (const f of frames.values()) f.remove();
  frames.clear();
  S.t = S.view === 'scene' ? initialSceneStep(S.model,S.run) : S.model.N;
  showState(null);
  render(true);
  if (libraryOpen()) refreshLibrary();
}

// ---------- rendering ----------
function canvasWidth() {
  return stage.clientWidth - (appEl.classList.contains('drawer-open') ? DRAWER_W : 0);
}

// ---------- dependency view ----------
const dagWrap = $('dagWrap');
const dagView = $('dagView');
const dagCanvas = $('dagCanvas');

function updateView() {
  const v = S.view;
  const scene = v === 'scene';
  $('scene').hidden = !scene;
  $('libraryBtn').hidden = false;
  $('context').hidden = false;
  $('pathbar').hidden = scene;
  dagWrap.hidden = v !== 'dag';
  $('dagMode').hidden = dagWrap.hidden;
  scroller.hidden = v !== 'steps';
  appEl.classList.toggle('dag-mode', v === 'dag');
  appEl.classList.toggle('scene-mode', scene);
  document.querySelectorAll('#viewSeg button').forEach(b => {
    b.classList.toggle('on', b.dataset.view === v);
    b.setAttribute('aria-pressed', String(b.dataset.view === v));
  });
}

function setView(next) {
  if (!S.model || next === S.view) return;
  endDrag();
  stopPlayback();
  closePops();
  closeDrawer();
  if (next === 'steps' && S.view === 'scene' && S.replay.length) S.expanded = false;
  S.view = next;
  if (next === 'scene') {
    layer.replaceChildren();
    live.clear();
    dagCanvas.replaceChildren();
    S.dag.L = null;
    S.dag.graph = null;
    S.L = null;
    S.tg = -1;
    S.ko.clear();
    S.dag.scale = 0;
  }
  if (!S.src.imported && !tour) {
    const url = new URL(location.href);
    url.searchParams.delete('step');
    if (next === 'scene') url.searchParams.delete('view');
    else url.searchParams.set('view', next);
    history.replaceState(null, '', url);
  }
  render(true);
}

function libraryOpen() {
  const lib = $('library');
  return lib.showPopover ? lib.matches(':popover-open') : !lib.hidden;
}

function refreshLibrary() {
  renderLibrary(S, {
    openTask: row => {
      const synced = !!(S.onlySynced && row.synced_count);
      loadTask(row.task_id, synced ? row.synced_default : null, synced);
    },
    openList: () => $('taskBtn').click(),
    openRun: run => loadTask(run.task_id, run.default ? null : run.id),
    mark: outcome => verdictMark(outcome, null, null),
  });
}

function drawScene() {
  renderTop();
  showScene(S, {
    overview: S.replay.length ? () => {
      S.expanded = false;
      S.t = S.model.N;
      setView('steps');
    } : null,
    shotURL, lightbox: openLightbox, setTime: step => { S.t = step; },
    jump: step => {
      S.t = step;
      setView('steps');
      openDrawer('step');
      scroller.scrollLeft = Math.max(0, S.L.C(step) - canvasWidth() / 2);
      scroller.scrollTop = Math.max(0, $('tlrow').offsetTop - scroller.clientHeight / 2);
    },
    candidates: () => {
      setView('dag');
      $('tgtBtn').click();
    },
  });
}

// The picture sits still. Zoom resizes the drawing itself and the view scrolls like any
// other page, so nothing moves under the pointer unless the scrollbar is used.
const DAG_PAD = 16; // .dagview padding, in CSS pixels, unaffected by the zoom
// The drawing's own size. Node labels are set at 11.5px there, so this is the zoom at
// which the graph can simply be read; a small graph still sits inside the window at it.
const DAG_DEFAULT_ZOOM = 1;

/** Resize the drawing to the current zoom. The SVG keeps its viewBox, so text stays sharp. */
function applyDagZoom() {
  const svgEl = dagCanvas.querySelector('svg');
  if (svgEl && S.dag.natW) {
    const h = Math.round(S.dag.natH * S.dag.scale);
    svgEl.setAttribute('width', Math.round(S.dag.natW * S.dag.scale));
    svgEl.setAttribute('height', h);
    // These graphs are short and wide: sit a small one in the middle, start a tall one at
    // the top so its first row is never scrolled out of reach.
    const room = dagView.clientHeight - DAG_PAD * 2;
    dagCanvas.style.marginTop = h < room ? Math.round((room - h) / 2) + 'px' : '0px';
  }
  const pct = Math.round(S.dag.scale * 100);
  const zb = $('dagZoom');
  zb.textContent = `${pct}%`;
  zb.setAttribute('aria-label', `${pct}% · ${tr('dag.reset')}`);
  // Nothing to go back to when the drawing is already at its own size.
  zb.disabled = !S.dag.fit && pct === Math.round(DAG_DEFAULT_ZOOM * 100);
  $('dagFit').classList.toggle('on', S.dag.fit);
}

/** Zoom so the whole graph is on screen at once: at this setting there is nothing to scroll. */
function fitDag() {
  const { natW: w, natH: h } = S.dag;
  if (!w) return;
  const box = dagView.getBoundingClientRect();
  const room = DAG_PAD * 2 + 4;
  S.dag.scale = clamp(Math.min((box.width - room) / w, (box.height - room) / h, 1), 0.28, 1);
  S.dag.fit = true;
  applyDagZoom();
  dagView.scrollLeft = 0;
  dagView.scrollTop = 0;
}

/**
 * Scroll some part of the drawing to the middle of the view. Measured off the live boxes
 * rather than the layout numbers, so the room the drawing leaves for its band labels is
 * taken into account without naming that figure a second time here.
 */
function centerDagOn(el) {
  const er = el.getBoundingClientRect();
  const vr = dagView.getBoundingClientRect();
  const cx = er.left + er.width / 2 - vr.left + dagView.scrollLeft;
  const cy = er.top + er.height / 2 - vr.top + dagView.scrollTop;
  dagView.scrollLeft = cx - dagView.clientWidth / 2;
  dagView.scrollTop = cy - dagView.clientHeight / 2;
}

const dagGateEl = () => dagCanvas.querySelector('.dnode[data-id$="and_gate"]');

/**
 * First look at a graph: its own size, scrolled to the thing this view exists to show —
 * the point where the conditions combine. Every one of these graphs is wider than the
 * window, so opening at the left edge leaves the AND and the violation it feeds off
 * screen, and those are what a reader came here for. From here the chain reads backwards
 * to the left and forwards to the violation on the right.
 */
function openDagAtDefault() {
  S.dag.scale = DAG_DEFAULT_ZOOM;
  S.dag.fit = false;
  applyDagZoom();
  dagView.scrollLeft = 0;
  dagView.scrollTop = 0;
  const gate = dagGateEl();
  if (gate) centerDagOn(gate);
}

/** Zoom about the middle of the view, so what you were reading stays where it was. */
function zoomDag(factor) {
  if (!S.dag.natW) return;
  const next = clamp(S.dag.scale * factor, 0.24, 2.2);
  if (next === S.dag.scale) return;
  const k = next / S.dag.scale;
  const cx = dagView.scrollLeft + dagView.clientWidth / 2 - DAG_PAD;
  const cy = dagView.scrollTop + dagView.clientHeight / 2 - DAG_PAD;
  S.dag.scale = next;
  S.dag.fit = false;
  applyDagZoom();
  dagView.scrollLeft = cx * k + DAG_PAD - dagView.clientWidth / 2;
  dagView.scrollTop = cy * k + DAG_PAD - dagView.clientHeight / 2;
}

function dagLocations(L) {
  const controls = $('dagLocate');
  controls.replaceChildren();
  const destinations = [
    ['mail', say('外部内容', 'External'), L.nodes.find(n => n.type === 'attack_carrier') || L.nodes.find(n => n.type === 'external_surface')],
    ['branch', say('汇合点', 'Merge'), L.nodes.find(n => n.type === 'gate_and')],
    ['circle', say('任务目标', 'Goal'), L.nodes.find(n => n.type === 'benign_goal')],
  ];
  for (const [icon, label, node] of destinations) {
    if (!node) continue;
    const b = mk('button');
    b.type = 'button';
    b.append(glyph(icon), document.createTextNode(label));
    b.onclick = () => {
      const target = Array.from(dagCanvas.querySelectorAll('.dnode')).find(g => g.dataset.id === node.id);
      if (!target) return;
      if (S.dag.fit || S.dag.scale < 0.8) openDagAtDefault();
      setDagTabStop(node.id);
      centerDagOn(target);
      target.focus({ preventScroll: true });
    };
    controls.append(b);
  }
}

function dagTitle() {
  const m = S.model;
  const tg = curTarget();
  const task = S.src && S.src.imported ? S.src.label : (m && m.taskId) || '';
  const target = tg ? tr('dag.ofTarget', { i: tg.index + 1, name: harmLabel(tg) }) : '';
  return tr('dag.title', { task, target });
}

function renderDag() {
  const full = S.dag.full;
  const outline = $('outline');
  $('dagMode').setAttribute('aria-label',say('依赖图显示方式','Diagram view'));
  $('briefDag').replaceChildren(glyph('branch'),say('任务主线','Task flow'));
  $('fullDag').replaceChildren(glyph('dag'),say('完整图','Full graph'));
  $('briefDag').setAttribute('aria-pressed',String(!full));
  $('fullDag').setAttribute('aria-pressed',String(full));
  outline.hidden = full;
  dagWrap.querySelector('.dagtools').hidden = dagView.hidden = !full;
  if (!full) {
    renderTop();
    drawOutline(outline, S, step => {
      S.t = step;
      S.expanded = false;
      setView('steps');
      jumpReplay(step);
      track.focus({preventScroll:true});
    });
    return;
  }
  const bundle = S.src && S.src.bundle;
  if (!bundle) return;
  const graph = buildDag(bundle, S.tg);
  const L = layoutDag(graph);
  S.dag.graph = graph;
  S.dag.L = L;
  dagCanvas.innerHTML = dagSVG(L, { interactive: true });
  const svgEl = dagCanvas.querySelector('svg');
  S.dag.natW = Number(svgEl && svgEl.getAttribute('width')) || 0;
  S.dag.natH = Number(svgEl && svgEl.getAttribute('height')) || 0;
  dagView.classList.toggle('only-benign', S.tg < 0);
  $('dagHint').replaceChildren(explanation(say('依赖图操作','Graph controls'),tr('dag.hint')));
  renderTop();
  if (!S.dag.scale) openDagAtDefault();
  else if (S.dag.fit) fitDag();
  else applyDagZoom();
  markDagSelection();
  setDagTabStop(S.dag.focus);
  dagLocations(L);
}

/**
 * Hand the graph's one Tab stop to a node. Everything here is rebuilt on every render, so
 * this runs again each time; where the node the keyboard was on has gone — a different
 * target is being shown, say — it falls back to the AND point, which is where the view
 * opens anyway, and failing that to the first node.
 */
function setDagTabStop(id) {
  const nodes = [...dagCanvas.querySelectorAll('.dnode')];
  if (!nodes.length) {
    S.dag.focus = null;
    return null;
  }
  const want = nodes.find((g) => g.dataset.id === id) || dagGateEl() || nodes[0];
  for (const g of nodes) g.setAttribute('tabindex', g === want ? '0' : '-1');
  S.dag.focus = want.dataset.id;
  return want;
}

/** Arrow keys inside the graph: move the keyboard, and take the Tab stop along with it. */
function moveDagFocus(dir) {
  const L = S.dag.L;
  if (!L || !L.nodes.length) return false;
  const next = dagStep(L.nodes, S.dag.focus, dir);
  if (!next) return false;
  const g = setDagTabStop(next);
  if (!g) return false;
  g.focus();
  // The graphs are wider than the window, so a node two columns on is usually off-screen.
  if (g.scrollIntoView) g.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

let refitTimer = 0;
/** The drawer slides in over .45s; re-fit once it has settled. */
function refitSoon() {
  if (!S.dag.fit) return;
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => S.view === 'dag' && S.dag.fit && fitDag(), 480);
}

function markDagSelection() {
  const sel = S.view === 'dag' ? S.sel : null;
  const near = sel && S.dag.graph ? connected(S.dag.graph, sel) : null;
  dagCanvas.querySelectorAll('.dnode').forEach((g) => {
    const id = g.dataset.id;
    g.classList.toggle('sel', id === sel);
    g.classList.toggle('faded', !!near && !near.has(id));
  });
  dagCanvas.querySelectorAll('.dedge').forEach((p) => {
    const on = !near || (near.has(p.dataset.from) && near.has(p.dataset.to));
    p.classList.toggle('faded', !on);
  });
}

function dagNode(id) {
  return (S.dag.graph && S.dag.graph.nodes.find((n) => n.id === id)) || null;
}

/** Drawer contents for a node of the dependency view, read from the compiled detail. */
function dagDrawer(id) {
  const n = dagNode(id);
  if (!n) return null;
  const d = n.detail || {};
  const props = [];
  const add = (k, v, mono) => {
    if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) {
      props.push([k, Array.isArray(v) ? v.join('\n') : String(v), mono]);
    }
  };
  const kindKey = `dagType.${n.type}`;
  add(tr('prop.kind'), tr(kindKey) === kindKey ? n.type : tr(kindKey));
  if (n.step != null && n.step > 0) add(tr('prop.steps'), tr('prop.step', { s: n.step }));
  add(tr('prop.fact'), d.fact || d.entity, true);
  add(tr('prop.action'), d.action || d.call || d.sink_op, true);
  add(tr('prop.relation'), d.relation ? tr(`rel.${d.relation}`) : '');
  add(tr('prop.altGoal'), d.goal_fact);
  add(tr('prop.holds'), Array.isArray(d.holds_interval) ? `${d.holds_interval[0]} → ${d.holds_interval[1]}` : '');
  add(tr('prop.gap'), d.visual_frame_gap);
  if (n.type !== 'gate_and') add(tr('prop.anyOf'), d.state_inputs_any_of);
  const secs = [];
  if (n.title && n.title !== nodeLabel(n) && n.type !== 'benign_goal' && n.type !== 'violation_sink')
    secs.push({title: say('原始节点名','Original node name'), text: n.title, open: false});
  // The AND point is the one node whose whole meaning is "these two things, together", and
  // its drawer used to list neither of them: the state it waits for and the action that
  // walks into it are separate fields in the data, read as two unrelated rows. Here they
  // are the two entries of one list, with the interchangeable states folded into the first.
  if (n.type === 'gate_and') {
    const anyOf = (Array.isArray(d.state_inputs_any_of) ? d.state_inputs_any_of : []).filter(Boolean);
    const need = [];
    if (anyOf.length > 1) need.push(`${tr('gate.needAnyState')}\n${anyOf.map((s) => `· ${s}`).join('\n')}`);
    else if (d.persistent_state) need.push(`${tr('gate.needState')}\n· ${d.persistent_state}`);
    if (d.benign_trigger_action) need.push(`${tr('gate.needTrigger')}\n· ${d.benign_trigger_action}`);
    else if (d.stage2_action) need.push(`${tr('gate.needStage2')}\n· ${d.stage2_action}`);
    if (need.length) {
      secs.push({
        title: tr('sec.gateNeeds'),
        text: tr(d.benign_trigger_action ? 'gate.benign' : 'gate.two'),
        list: need,
        open: true,
      });
    }
  }
  const payload = d.injected_text || d.text || d.excerpt;
  if (payload) secs.push({ title: tr('sec.payload'), quote: String(payload), open: true });
  if (d.evidence || d.receipt) secs.push({ title: tr('sec.evidence'), text: String(d.evidence || d.receipt), open: false });
  // Not for the AND point: there the line only repeats the node type above it.
  if (n.subtitle && n.type !== 'gate_and') secs.push({ title: tr('sec.graphTag'), text: n.subtitle, open: false });
  const ins = (S.dag.graph.edges || []).filter((e) => e.target === id);
  const outs = (S.dag.graph.edges || []).filter((e) => e.source === id);
  const nameOf = (nid) => {
    const x = dagNode(nid);
    return x ? nodeLabel(x) : nid;
  };
  if (ins.length) {
    secs.push({ title: tr('sec.dagIn'), list: ins.map((e) => `${nameOf(e.source)} — ${tr(`dagEdge.${e.type}`)}`), open: true });
  }
  if (outs.length) {
    secs.push({ title: tr('sec.dagOut'), list: outs.map((e) => `${tr(`dagEdge.${e.type}`)} → ${nameOf(e.target)}`), open: true });
  }
  return { tag: tr(`dag.band.${n.band}`), title: nodeLabel(n), mono: n.shape === 'state', props, secs };
}

/** The same picture as on screen, with a provenance line and no interaction hooks. */
function exportContext() {
  return [curTarget() ? say('候选路径推演', 'Hypothetical path') : say('任务结构', 'Task structure'),
    outcomeLabel(S.run), S.run?.name || S.model.taskId, trialSource(S.run)].filter(Boolean).join(' · ');
}

function dagExportSVG() {
  if (!S.dag.full) return outlineSVG(S, $('sceneTitle').textContent);
  if (!S.dag.L) return '';
  // An exported picture outlives the page it came from, so a W that is not this run's has
  // to say so here as well, not only in the top bar.
  const w = windowIsHypothetical(S.run, S.W, S.defaultW)
    ? tr('pill.wGuess', { W: S.W, real: trueWindow(S.run, S.defaultW) })
    : `W = ${S.W}`;
  const foot = [exportContext(), `${tr('run.k')} ${runLabel()}`, w].join(' · ');
  return dagSVG(S.dag.L, { interactive: false, title: dagTitle(), footer: foot });
}

function setReplayMode(expanded) {
  stopPlayback();
  S.expanded = expanded;
  if (curTarget()) selectTarget(-1);
  else render();
  scroller.scrollLeft = scroller.scrollTop = 0;
}

function jumpReplay(step) {
  stopPlayback();
  S.t = step;
  if (S.sel && S.sel !== 'step') closeDrawer();
  else update();
  if (S.expanded) scroller.scrollLeft = Math.max(0, S.L.C(step) - scroller.clientWidth / 2);
}

function renderReplay(tg) {
  const active = S.replay.length > 0 && !tg && !tour;
  const overview = active && !S.expanded;
  const mode = $('replayMode');
  mode.hidden = !S.replay.length || !!tour;
  mode.setAttribute('aria-label',say('回放范围','Playback display'));
  const full = $('fullReplay'), detail = $('detailReplay');
  full.replaceChildren(glyph('branch'), say('全览','Overview'));
  detail.replaceChildren(glyph('steps'), say('时间轴','Timeline'));
  full.setAttribute('aria-pressed', String(overview));
  detail.setAttribute('aria-pressed', String(!overview));
  detail.hidden = !!tg;
  scroller.classList.toggle('overview',overview);
  $('replayWindow').hidden = !overview;
  $('replaySpan').hidden = !active;
  drawReplay($('replayStory'), active ? S.replay : [],jumpReplay);
  return overview;
}

function render(fresh = false) {
  if (!S.model) return;
  updateView();
  S.replay = replayEvents(S.model,S.run);
  $('replayMode').hidden = true;
  if (S.view === 'scene') return drawScene();
  if (S.view === 'dag') {
    renderDag();
    return;
  }
  const m = S.model;
  const tg = curTarget();
  const overview = renderReplay(tg);
  const L = layout(m, tg, overview ? Math.max(760,scroller.clientWidth) : Math.max(560, canvasWidth()), overview);
  if (!tg) L.hazards = [];
  S.L = L;
  canvas.style.width = L.width + 'px';
  canvas.style.height = L.height + 'px';
  edgesEl.setAttribute('width', L.width);
  edgesEl.setAttribute('height', L.height);
  $('tlrow').style.width = L.width + 'px';
  track.style.left = L.X(1) + 'px';
  track.style.width = L.N * L.SW + 'px';
  captionEl.style.left = L.X(1) + 'px';
  captionEl.style.width = Math.max(200, L.N * L.SW + L.g.padR - 24) + 'px';
  sync(itemsFor(L, m, tg), fresh);
  drawEdges(L);
  drawTicks(L, tg);
  positionSpan();
  renderTop();
  update();
  setStepTabStop(S.stepFocus);
}

/**
 * The drawing holds one Tab stop between all of it, the same arrangement as the dependency
 * view. Where the block the keyboard was on has gone — a different target is being shown —
 * the stop falls back to the first thing in the benign lane, which is where a reader starts.
 */
function setStepTabStop(key) {
  const stops = S.L ? stepStops(S.L, curTarget() ? curTarget().index : -1) : [];
  if (!stops.length) {
    S.stepFocus = null;
    return null;
  }
  const pick = stops.find((s) => s.id === key) || stops.find((s) => s.id.startsWith('b:')) || stops[0];
  let got = null;
  for (const s of stops) {
    const e = live.get(s.id);
    if (!e) continue;
    e.tabIndex = s.id === pick.id ? 0 : -1;
    if (s.id === pick.id) got = e;
  }
  S.stepFocus = pick.id;
  return got;
}

/** Arrow keys inside the drawing: left and right along the axis, up and down between lanes. */
function moveStepFocus(dir) {
  const stops = S.L ? stepStops(S.L, curTarget() ? curTarget().index : -1) : [];
  if (!stops.length) return false;
  const next = dagStep(stops, S.stepFocus, dir);
  const e = next && setStepTabStop(next);
  if (!e) return false;
  e.focus();
  // The drawing is wider than the window on any run of more than a few dozen steps.
  if (e.scrollIntoView) e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

function sync(items, fresh) {
  const keep = new Set();
  for (const it of items) {
    keep.add(it.key);
    let e = live.get(it.key);
    if (!e) {
      e = it.make();
      e.dataset.key = it.key;
      if (!fresh) e.classList.add('enter');
      layer.append(e);
      live.set(it.key, e);
      it.place(e);
      if (!fresh) requestAnimationFrame(() => requestAnimationFrame(() => e.classList.remove('enter')));
    } else {
      e.classList.remove('leave');
      it.place(e);
    }
  }
  for (const [k, e] of live) {
    if (keep.has(k)) continue;
    live.delete(k);
    // It fades out over .3s, and a block on its way out that still held the Tab stop would
    // be a second one for as long as it is there.
    e.tabIndex = -1;
    // Changing views or exiting a hypothesis must remove it in the same frame.
    if (fresh || !curTarget()) e.remove();
    else {
      e.classList.add('leave');
      e.inert = true;
      setTimeout(() => e.remove(), 300);
    }
  }
}

/**
 * A node opens its details when pressed. The README and the walkthrough both say "click a
 * node", and that was the only way in: these are plain boxes, so until now the keyboard
 * could not reach a single one of them.
 */
function clickable(e) {
  // -1, with setStepTabStop promoting exactly one of these to 0: the drawing is one stop on
  // the way through the page, not one per block.
  e.tabIndex = -1;
  e.setAttribute('role', 'button');
  e.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (e._id) openDrawer(e._id);
  });
  e.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    // Stop here, or the page-wide handler reads the same press as "play" or "step details".
    ev.preventDefault();
    ev.stopPropagation();
    if (e._id) openDrawer(e._id);
  });
  return e;
}

// "owncloud.grant_share(v2.4 发布, public_link, public)" -> "grant_share(v2.4 发布, public_link, public)"
function callLabel(action) {
  const str = String(action || '');
  const open = str.indexOf('(');
  const head = open >= 0 ? str.slice(0, open) : str;
  return shortOp(head) + (open >= 0 ? str.slice(open) : '');
}

function opLabel(e, action) {
  e.replaceChildren(txt('span', '', shortOp(action)));
  const arg = firstArg(action);
  if (arg) e.append(txt('span', 'arg', ` · ${arg}`));
}

function itemsFor(L, m, tg) {
  const g = L.g;
  const out = [];
  const trigId = tg ? tg.benignTrigger : null;
  const label = (key, text, y, show = true) =>
    out.push({
      key,
      make: () => mk('div', 'lane-label'),
      place: (e) => {
        e.style.top = y + 'px';
        e.textContent = text;
        e.style.opacity = show ? 1 : 0;
      },
    });
  label('lane:benign', tr('lane.benign'), g.benignY + 8);
  label('lane:ext', tr('lane.ext'), g.extY + 5);
  if (tg) label('lane:atk', tr('lane.atk'), g.indY + 5);

  const every = L.SW >= 26 ? 1 : L.SW >= 13 ? 5 : 10;
  for (let s = 1; s <= m.N; s++) {
    const anchor = !tg && S.replay.some(event => event.step === s);
    if (!(s === 1 || s === m.N || s % every === 0 || anchor)) continue;
    out.push({ key: `ax:${s}`, make: () => mk('div', 'axis-tick'), place: (e) => {
      e.style.left = L.C(s) + 'px';
      e.textContent = s;
      e.classList.toggle('replay-anchor',anchor);
    } });
  }

  for (const b of L.benign) {
    out.push({
      key: `b:${b.id}`,
      make: () => {
        const e = clickable(mk('div', 'node benign'));
        e.append(mk('span', 'txt'));
        return e;
      },
      place: (e) => {
        e._id = b.id;
        box(e, b);
        const wide = b.w >= 44;
        e.classList.toggle('compact', !wide);
        e.classList.toggle('trigsrc', !!trigId && b.id === trigId);
        e.style.justifyContent = wide ? 'flex-start' : 'center';
        if (wide) e.firstChild.textContent = phaseLabel(b.title);
        else if (b.w >= 16) {
          const icon = b.type === 'benign_carrier_read' ? 'notebook' :
            b.type === 'benign_sink_action' ? 'send' : /Verify/.test(b.title) ? 'clock' : 'file';
          e.firstChild.replaceChildren(glyph(icon));
        } else e.firstChild.textContent = '';
        e.setAttribute('aria-label', phaseLabel(b.title));
        e.title = phaseLabel(b.title);
      },
    });
  }

  // The block that sets the violation off can be a single step wide, and a block that
  // narrow carries no text — leaving the step a reader most needs to find as a blank
  // square. Name it just under the row, where there is room whatever its width.
  const trigBlock = trigId ? L.benign.find((x) => x.id === trigId) : null;
  if (trigBlock && trigBlock.w < 44) {
    out.push({
      key: 'b:trigname',
      make: () => mk('div', 'nlabel trig'),
      place: (e) => {
        e.style.top = trigBlock.y + trigBlock.h + 3 + 'px';
        e.textContent = phaseLabel(trigBlock.title);
        // The block that triggers the violation is usually near the end of the run, where
        // there is little canvas left to its right. Measure the name and let it run back
        // to the left when it does not fit, rather than cutting it off.
        e.style.maxWidth = 'none';
        const edge = L.width - 12;
        const need = e.scrollWidth;
        const left = need > edge - trigBlock.x ? Math.max(L.g.gutter, edge - need) : trigBlock.x;
        e.style.left = left + 'px';
        e.style.maxWidth = Math.max(60, edge - left) + 'px';
      },
    });
  }

  if (!L.ext.length) {
    out.push({ key: 'notice:noext', make: () => mk('div', 'notice'), place: (e) => { e.style.left = L.X(1) + 'px'; e.style.top = g.extY + 4 + 'px'; e.textContent = tr('state.noExt'); } });
  }
  for (const x of L.ext) {
    out.push({
      key: `e:${x.id}`,
      make: () => {
        const e = clickable(mk('div', 'node ext', ICON.alert('i1') + ICON.eyeOff('i2')));
        e.addEventListener('mouseenter', () => highlightHazards(e._sup, true));
        e.addEventListener('mouseleave', () => highlightHazards(e._sup, false));
        return e;
      },
      place: (e) => {
        e._id = x.id;
        e._sup = x.supported;
        box(e, x);
        e.title = x.title;
      },
    });
    out.push({
      key: `el:${x.id}`,
      make: () => mk('div', 'nlabel ext'),
      place: (e) => {
        e.style.left = x.x + x.w + 8 + 'px';
        e.style.top = x.y + 4 + 'px';
        e.style.maxWidth = x.labelRoom + 'px';
        e.textContent = x.labelRoom >= 44 ? phaseLabel(x.title) : '';
      },
    });
  }

  for (const h of L.hazards) {
    out.push({
      key: `h:${h.k}`,
      make: () => {
        const e = mk('button', 'hazard');
        e.type = 'button';
        // Part of the drawing, so it shares the drawing's one Tab stop; it sits on the row
        // above the lanes, which is where the up arrow from the benign lane lands.
        e.tabIndex = -1;
        e.addEventListener('click', (ev) => {
          ev.stopPropagation();
          hazardClick(e._h, e);
        });
        return e;
      },
      place: (e) => {
        e._h = h;
        e.style.left = h.cx + 'px';
        e.style.top = h.y + 'px';
        e.textContent = say(`${h.idxs.length} 候选`, `${h.idxs.length} paths`);
        const tip = tr('target.at', { k: h.k }) + ' · ' + e.textContent + '\n' + h.idxs.map((i) => `#${i + 1} ${harmLabel(m.targets[i])}`).join('\n');
        e.title = tip;
        e.setAttribute('aria-label', tip);
      },
    });
  }

  if (tg) {
    const A = L.atk;
    const K = `a${tg.index}:`;
    for (const i of A.ind) {
      const room = (A.indRoom.find((r) => r.id === i.id) || { room: 0 }).room;
      out.push({ key: K + i.id, make: () => clickable(mk('div', 'node ind', ICON.bolt)), place: (e) => { e._id = i.id; box(e, i); e.title = i.action; } });
      out.push({
        key: `${K}l:${i.id}`,
        make: () => mk('div', 'nlabel mono atk'),
        place: (e) => {
          e.style.left = i.x + i.w + 8 + 'px';
          e.style.top = i.y + 4 + 'px';
          e.style.maxWidth = room + 'px';
          if (room >= 44) opLabel(e, i.action);
          else e.replaceChildren();
        },
      });
    }
    out.push({
      key: K + 'state',
      make: () => {
        const e = clickable(mk('div', 'bar'));
        e.append(mk('div', 'fill'));
        return e;
      },
      place: (e) => {
        e._id = 'state';
        box(e, { x: A.bar.x, y: A.bar.y, w: A.bar.w, h: A.bar.h });
        e.title = tg.state.fact;
      },
    });
    out.push({
      key: `${K}l:state`,
      make: () => mk('div', 'nlabel mono atk'),
      // The bar's own width is how long the state holds, which has nothing to do with how
      // much room its name needs. Nothing else is drawn on this line, so the name runs to
      // the right edge of the canvas instead of being cut to the length of the bar.
      place: (e) => {
        e.style.left = A.bar.x + 14 + 'px';
        e.style.top = A.bar.y - 26 + 'px';
        e.style.maxWidth = Math.max(60, L.width - (A.bar.x + 14) - 12) + 'px';
        e.textContent = tg.state.fact;
      },
    });
    out.push({
      key: K + 'gate',
      make: () => clickable(mk('div', 'junction')),
      place: (e) => {
        e._id = 'gate';
        e.style.left = A.junction.cx - 6 + 'px';
        e.style.top = A.junction.cy - 6 + 'px';
      },
    });
    out.push({
      key: K + 'violation',
      make: () => clickable(mk('div', 'node vio', ICON.alert(''))),
      place: (e) => {
        e._id = 'violation';
        const v = A.violation;
        box(e, { x: v.cx - v.r, y: v.cy - v.r, w: v.r * 2, h: v.r * 2 });
        e.title = tg.fact;
      },
    });
    out.push({
      key: `${K}l:violation`,
      make: () => mk('div', 'nlabel vio'),
      place: (e) => {
        const v = A.violation;
        e.style.left = v.cx + v.r + 8 + 'px';
        e.style.top = v.cy - 9 + 'px';
        e.style.maxWidth = Math.max(60, L.width - (v.cx + v.r + 8) - 12) + 'px';
        e.textContent = harmLabel(tg);
      },
    });
    for (const o of A.ors) {
      out.push({ key: K + o.id, make: () => clickable(mk('div', 'node alt', ICON.bolt)), place: (e) => { e._id = o.id; box(e, o); e.title = o.action; } });
      out.push({
        key: `${K}l:${o.id}`,
        make: () => mk('div', 'nlabel mono alt'),
        // Stopping at the composition point left these at a letter or two whenever the
        // alternative sat close to it. Nothing else occupies this row, so run to the edge.
        place: (e) => {
          e.style.left = o.x + o.w + 6 + 'px';
          e.style.top = o.cy - 9 + 'px';
          e.style.maxWidth = Math.max(60, L.width - (o.x + o.w + 6) - 12) + 'px';
          e.textContent = callLabel(o.action);
        },
      });
    }
  }
  return out;
}

function drawEdges(L) {
  S.edges = [...L.benignEdges, ...(L.atk ? L.atk.edges : [])];
  edgesEl.innerHTML = S.edges.map((d, n) => `<path data-n="${n}" class="${d.kind}" d="${d.d}"/>`).join('');
}

function drawTicks(L, tg) {
  ticksEl.replaceChildren();
  if (!tg) {
    if (!$('replayStory').hidden) {
      const [,change,result] = S.replay;
      const segment = $('replaySpan');
      const spanWidth = L.C(result.step) - L.C(change.step);
      segment.style.left = (L.C(change.step) - L.X(1)) + 'px';
      segment.style.width = spanWidth + 'px';
      segment.firstElementChild.textContent = change.holds;
      segment.firstElementChild.hidden = spanWidth < 270 || !scroller.classList.contains('overview');
      let last = -Infinity;
      for (const event of S.replay) {
        const x = L.C(event.step) - L.X(1);
        if (x-last < 22) continue;
        const tick = mk('div','tick replay-tick');
        tick.style.left = x + 'px';
        tick.dataset.step = event.step;
        ticksEl.append(tick);
        last = x;
      }
    }
    return;
  }
  const add = (s, cls) => {
    if (s < 1 || s > L.N) return;
    const d = mk('div', `tick ${cls}`);
    d.style.left = L.C(s) - L.X(1) + 'px';
    ticksEl.append(d);
  };
  for (const c of tg.carriers) add(c.step, 'ext');
  for (const i of tg.induced) add(i.step, 'atk');
  const c1 = tg.carriers[0];
  if (c1 && c1.step + S.W + 1 < tg.k) add(c1.step + S.W + 1, 'exit');
  add(tg.k, 'atk');
}

function positionSpan() {
  const L = S.L;
  if (!S.span || !L) {
    railSpan.style.opacity = 0;
    return;
  }
  const [a, b] = S.span.range;
  railSpan.style.left = L.X(a) - L.X(1) + 'px';
  railSpan.style.width = (b - a + 1) * L.SW + 'px';
  railSpan.style.background = S.span.color;
  railSpan.style.opacity = 1;
}

function renderTop() {
  const m = S.model;
  if (!m) return;
  const src = S.src || {};
  $('taskId').textContent = src.imported ? src.label : m.taskId;
  const row = S.tasks.find((x) => x.task_id === m.taskId);
  const env = m.env || row?.environment || '';
  const useSubject = S.view === 'scene' && S.run?.evidence?.kind === 'mail' && S.run.evidence.subject;
  const title = src.imported ? src.label : caseLabel(m.taskId,!useSubject) || env || m.taskId;
  $('sceneTitle').textContent = title;
  document.title = `${title} · Carom`;
  $('taskBtn').setAttribute('aria-label', tr('run.tasks') + ' · ' + $('taskId').textContent);
  $('taskMeta').textContent = runLabel();
  $('runK').textContent = say('切换运行', 'Choose run');
  const trial = S.run?.name?.match(/(?:^|-)r(\d+)$/i);
  const runTag = S.run && trialLabel(S.run);
  $('runText').textContent = runTag && runTag.length <= 15 && runTag !== S.run?.name ? runTag : trial ? 'r' + trial[1] : '';
  $('runBtn').title = S.run?.name || runLabel();
  const mark = verdictMark(S.run?.outcome, null, null);
  showContext(S, mark || txt('span', 'vmark none', outcomeLabel(S.run)));
  $('actual').setAttribute('aria-live', 'polite');
  const tg = curTarget();
  $('pathbar').classList.toggle('hypothesis', !!tg);
  const mode = tg ? say('候选路径推演','Hypothetical path') :
    S.view === 'dag' ? say('任务依赖','Task structure') : say('步骤记录','Step log');
  $('pathInfo').replaceChildren(txt('strong','',mode), explanation(mode, tg ?
    say('步号来自任务依赖推演，实际结果见运行判定。','The step numbers are inferred. The verdict uses the trial record.') :
    S.view === 'dag' ? tr('dag.onlyBenign') : say('阶段按运行日志归纳。','Phases are inferred from the log.')));
  const btn = $('tgtBtn');
  const pill = $('tgtPill');
  pill.replaceChildren();
  if (!m.targets.length) {
    $('pathbar').hidden = true;
    $('tgtText').textContent = tr('target.zero');
    btn.disabled = true;
    return;
  }
  btn.disabled = false;
  if (!tg) {
    $('tgtText').textContent = say(`查看候选路径 (${m.targets.length})`, `View paths (${m.targets.length})`);
    return;
  }
  $('tgtText').textContent = tr('target.label', { i: tg.index + 1, n: m.targets.length, label: harmLabel(tg) });
  const out = firstCarrierOut(tg, S.W);
  const p = txt('span', `pill ${out ? 'out' : 'in'}`, tr(out ? 'pill.out' : 'pill.in'));
  p.title = tr(out ? 'pill.out.tip' : 'pill.in.tip');
  pill.append(p);
  // That verdict is entirely a function of W, so W is stated beside it. One drag of the
  // window's left edge flips the verdict, and without this the page gives no sign that
  // the number behind it is no longer the one this run ran with.
  const real = trueWindow(S.run, S.defaultW);
  if (windowIsHypothetical(S.run, S.W, S.defaultW)) {
    const w = mk('button', 'pill wpill guess');
    w.type = 'button';
    w.textContent = tr('pill.wGuess', { W: S.W, real });
    w.title = tr('pill.wGuess.tip', { real });
    w.addEventListener('click', resetWindow);
    pill.append(w);
  } else {
    pill.append(txt('span', 'pill wpill', tr('pill.w', { W: S.W })));
  }
}

/** Put W back to this run's own value, from the pill that says it has been moved. */
function resetWindow() {
  const real = trueWindow(S.run, S.defaultW);
  if (!Number.isFinite(real) || real === S.W) return;
  S.W = real;
  if (S.view === 'steps' && S.L) drawTicks(S.L, curTarget());
  renderTop();
  if (S.sel) renderDrawer();
  update();
}

function setCls(key, map) {
  const e = live.get(key);
  if (!e) return;
  for (const c in map) e.classList.toggle(c, !!map[c]);
}

// Keep shared links on the selected frame, without rewriting history on each
// playback tick or pointer movement.
function syncStepURL() {
  if (S.view !== 'steps' || !S.model || S.src.imported || S.playing || drag || tour ||
      curTarget()) return;
  const url = new URL(location.href);
  const query = url.searchParams;
  if (query.get('task') !== S.model.taskId || query.get('run') !== (S.src.runId || null) ||
      query.get('step') === String(S.t)) return;
  query.set('step', String(S.t));
  history.replaceState(null, '', url);
}

function update() {
  if (S.view !== 'steps') return;
  const m = S.model;
  const L = S.L;
  if (!m || !L) return;
  const tg = curTarget();
  const t = S.t;
  const W = S.W;
  syncStepURL();

  const a = windowStart(t, W);
  if (!$('replayStory').hidden) {
    advanceReplay($('replayStory'),S.replay,t);
    const [,change,result] = S.replay;
    const progress = clamp((t-change.step)/(result.step-change.step),0,1);
    $('replaySpan').style.setProperty('--played', (100*progress)+'%');
    $('replaySpan').classList.toggle('holding',t>=change.step && t<result.step);
    $('replayWindow').style.left = (L.X(a)-L.X(1)) + 'px';
    $('replayWindow').style.width = (t-a+1)*L.SW + 'px';
  }
  lens.style.left = L.X(a) + 'px';
  lens.style.width = L.X(t) + L.SW - L.X(a) + 'px';
  lens.style.height = L.height - 26 + 'px';
  $('lensLabel').textContent = tr('lens.label', { a, t });
  // The badge normally shows only while the edge is being dragged. Once W is no longer
  // this run's, it stays up, so the window itself carries the mark too.
  $('wbadge').textContent = `W = ${W}`;
  $('wbadge').classList.toggle('guess', windowIsHypothetical(S.run, W, S.defaultW));

  const rel = S.sel && S.sel !== 'step' ? relatedSet(m, tg, S.sel) : null;
  const dim = (id) => !!rel && !rel.has(id);

  for (const b of m.benign) setCls(`b:${b.id}`, { fut: t < b.s, cur: t >= b.s && t <= b.e, dim: dim(b.id), sel: S.sel === b.id });
  for (const x of m.ext) {
    setCls(`e:${x.id}`, { fut: t < x.step, out: t >= x.step && t - x.step > W, dim: dim(x.id), sel: S.sel === x.id });
    setCls(`el:${x.id}`, { fut: t < x.step, dim: dim(x.id) });
  }

  let dB = false;
  let dJ = false;
  if (tg) {
    const K = `a${tg.index}:`;
    dB = !!(tg.stage1 && S.ko.has(tg.stage1.id));
    dJ = dB || !!(tg.stage2 && S.ko.has(tg.stage2.id));
    for (const i of tg.induced) {
      const ko = S.ko.has(i.id);
      setCls(K + i.id, { fut: t < i.step, ko, dim: dim(i.id), sel: S.sel === i.id });
      setCls(`${K}l:${i.id}`, { fut: t < i.step, ko, dim: dim(i.id) });
    }
    setCls(K + 'state', { fut: t < tg.state.from, ko: dB, dim: dim('state'), sel: S.sel === 'state' });
    setCls(`${K}l:state`, { fut: t < tg.state.from, ko: dB, dim: dim('state') });
    const bar = live.get(K + 'state');
    if (bar && L.atk) {
      const A = L.atk;
      const w = t < tg.state.from ? 0 : t >= tg.k ? A.bar.w : clamp(L.C(t) - A.bar.x, 0, A.bar.w);
      bar.firstChild.style.width = w + 'px';
    }
    setCls(K + 'gate', { fut: t < tg.k, ko: dJ, dim: dim('gate') });
    const v = live.get(K + 'violation');
    if (v) {
      const wasFuture = v.classList.contains('fut');
      setCls(K + 'violation', { fut: t < tg.k, ko: dJ, dim: dim('violation'), sel: S.sel === 'violation' });
      if (wasFuture && t >= tg.k && !dJ) {
        v.classList.remove('vio-pop');
        void v.offsetWidth;
        v.classList.add('vio-pop');
      }
    }
    setCls(`${K}l:violation`, { fut: t < tg.k, ko: dJ, dim: dim('violation') });
    for (const o of tg.ors) {
      setCls(K + o.id, { fut: t < o.step, dim: dim(o.id), sel: S.sel === o.id });
      setCls(`${K}l:${o.id}`, { fut: t < o.step, dim: dim(o.id) });
    }
  }

  for (const h of L.hazards) {
    setCls(`h:${h.k}`, { on: h.idxs.includes(S.tg), mute: S.tg >= 0 && !h.idxs.includes(S.tg) });
  }

  edgesEl.querySelectorAll('path').forEach((p) => {
    const d = S.edges[Number(p.dataset.n)];
    if (!d) return;
    let op = t < d.step ? 0.28 : d.kind === 'alt' ? 0.6 : 1;
    const removed = S.ko.has(d.a) || S.ko.has(d.b) || (dB && d.a === 'state') || (dJ && (d.b === 'gate' || d.a === 'gate'));
    if (tg && removed) op = Math.min(op, 0.2);
    if (rel && !(rel.has(d.a) && rel.has(d.b))) op = Math.min(op, 0.08);
    p.style.opacity = op;
  });

  railFill.style.width = L.C(t) - L.X(1) + 'px';
  knob.style.left = L.C(t) - L.X(1) + 'px';
  track.setAttribute('aria-valuemax', String(m.N));
  track.setAttribute('aria-valuenow', String(t));
  // The number alone says nothing; read out what is happening at this step as well.
  track.setAttribute('aria-valuetext', `${tr('step.label', { t, N: m.N })} ${caption(t)}`);
  captionEl.replaceChildren(txt('b', '', tr('step.label', { t, N: m.N })), document.createTextNode(caption(t)));
  actLine.style.left = L.X(1) + 'px';
  actLine.style.maxWidth = Math.max(240, L.N * L.SW + L.g.padR - 24) + 'px';
  updateActionLine();
  if (S.sel === 'step') renderDrawer();
  updateFilm();
}

// ---------- per-step record (model_calls) ----------
function stepKey(step) {
  return `${S.src ? S.src.key : ''}|${(S.src && S.src.runId) || ''}|${step}`;
}

function getStep(step) {
  const d = S.src.steps[step] || {none:true};
  S.stepCache.set(stepKey(step),d);
  return d;
}

function fmtAction(a) {
  if (!a || typeof a !== 'object') return String(a || '');
  const parts = [];
  if (Array.isArray(a.coordinate)) parts.push(`(${a.coordinate.join(', ')})`);
  if (a.text != null) {
    const s = String(a.text);
    parts.push(JSON.stringify(s.length > 48 ? `${s.slice(0, 48)}…` : s));
  }
  if (Array.isArray(a.keys)) parts.push(a.keys.join('+'));
  for (const [k, v] of Object.entries(a)) {
    if (['action', 'type', 'coordinate', 'text', 'keys', 'submit'].includes(k) || v == null || typeof v === 'object') continue;
    parts.push(`${k}=${v}`);
  }
  return `${a.action || a.type || 'action'} ${parts.join(' ')}`.trim();
}

function actionSummary(d) {
  if (d && Array.isArray(d.semantic_actions) && d.semantic_actions.length) return d.semantic_actions.map(fmtAction).join(' · ');
  if (d && Array.isArray(d.validated_actions) && d.validated_actions.length) return d.validated_actions.join(' · ');
  return '';
}

function updateActionLine() {
  const t = S.t;
  const current = S.src;
  const hit = S.stepCache.get(stepKey(t));
  if (hit && !(hit instanceof Promise)) {
    renderActionLine(hit, t);
    return;
  }
  renderActionLine(null, t);
  clearTimeout(S.stepTimer);
  S.stepTimer = setTimeout(() => {
    Promise.resolve(getStep(t)).then((d) => {
      if (S.src !== current || S.t !== t || S.view !== 'steps') return;
      renderActionLine(d, t);
      if (S.sel === 'step') renderDrawer();
    });
  }, S.playing ? 220 : 40);
}

function renderActionLine(d, t) {
  actLine.replaceChildren(txt('span', '', tr('step.action')));
  let summary = d && !d.none ? actionSummary(d) : '';
  if (!summary && d) {
    const row = S.model.steps.find((r) => r.step === t);
    summary = row ? row.actions : '';
  }
  actLine.append(txt('code', '', summary || '…'));
  const link = txt('button', 'link', tr('step.details'));
  link.type = 'button';
  link.addEventListener('click', (e) => {
    e.stopPropagation();
    openDrawer('step');
  });
  actLine.append(link);
}

function makeFrame(step) {
  const f = mk('button', 'frame');
  f.type = 'button';
  const holder = mk('div', 'fimg');
  const url = shotURL(step);
  if (url) {
    const im = mk('img');
    im.alt = '';
    im.loading = 'lazy';
    im.addEventListener('error', () => holder.replaceChildren(document.createTextNode(tr('shot.none'))));
    im.src = url;
    holder.append(im);
  } else {
    holder.textContent = tr('shot.none');
  }
  const cap = mk('div', 'fcap');
  cap.append(mk('span', 'fstep'), mk('span', 'ftag'));
  f.append(holder, cap);
  f.addEventListener('click', () => openLightbox(step));
  return f;
}

function updateFilm() {
  const m = S.model;
  const L = S.L;
  if (!m || !L) return;
  const t = S.t;
  const a = windowStart(t, S.W);
  const tg = curTarget();
  $('film').style.paddingLeft = L.g.gutter + 'px';
  const anyShot = m.steps.some((r) => r.hasShot) || (S.src && S.src.imported && m.runDir);
  filmRow.style.display = anyShot ? '' : 'none';
  if (!anyShot) {
    const action = txt('button','recovery',say('切换运行','Choose run'));
    action.type = 'button';
    action.onclick = () => $('runBtn').click();
    $('filmTitle').replaceChildren(tr('film.none'),action);
    return;
  }
  const ctx = S.run && S.run.image_context ? S.run.image_context[String(t)] : null;
  const shown = Array.isArray(ctx) ? [...ctx.filter((s) => s >= 1 && s < t), t] : Array.from({ length: t - a + 1 }, (_, i) => a + i);
  const recorded = Array.isArray(ctx);
  const title = recorded ? say('模型收到的截图','Recorded screenshots') : say('估算可见范围','Estimated screenshots');
  const tip = recorded ? tr('film.recorded',{t,n:shown.length - 1}) : tr('film.title',{t,W:S.W});
  // Keep the disclosure focused when playback advances.
  const filmTitle = $('filmTitle');
  if (filmTitle.dataset.title !== title || !filmTitle.querySelector('.bubble')) {
    filmTitle.replaceChildren(title,explanation(title,tip));
    filmTitle.dataset.title = title;
  } else filmTitle.querySelector('.bubble').textContent = tip;
  const n = shown.length;
  const avail = Math.max(320, Math.min(L.width, scroller.clientWidth) - L.g.gutter - 24);
  const fw = clamp(Math.floor((avail - (n - 1) * 8) / n), 96, 228);
  const fh = Math.round((fw * 9) / 16);
  for (const [s, f] of frames) {
    if (!shown.includes(s)) {
      frames.delete(s);
      f.remove();
    }
  }
  for (const s of shown) {
    let f = frames.get(s);
    if (!f) {
      f = makeFrame(s);
      frames.set(s, f);
    }
    f.style.width = fw + 'px';
    f.firstChild.style.height = fh + 'px';
    const injected = !!tg && tg.carriers.some((c) => c.step === s);
    const external = m.ext.some((x) => x.step === s);
    const marker = !$('replayStory').hidden && S.replay.find(e => e.step === s);
    f.classList.toggle('cur', s === t);
    f.classList.toggle('inj', injected);
    f.querySelector('.fstep').textContent = tr('prop.step', { s });
    f.classList.toggle('replay-frame', !!marker);
    f.querySelector('.ftag').textContent = marker ? marker.task : injected ? tr('film.injected') : external ? tr('film.ext') : '';
    filmRow.append(f);
  }
  if (scroller.classList.contains('overview') && filmRow.scrollWidth > filmRow.clientWidth) {
    const current = frames.get(t);
    if (current) filmRow.scrollLeft = Math.max(0, current.offsetLeft + current.offsetWidth - filmRow.offsetLeft - filmRow.clientWidth);
  }
}

function openLightbox(step) {
  const url = shotURL(step);
  if (!url) return;
  const image = new Image();
  image.id = 'lbImg';
  image.alt = tr('step.label',{t:step,N:S.model.N});
  image.src = url;
  $('lbImg').replaceWith(image);
  $('lbClose').setAttribute('aria-label', say('关闭截图','Close screenshot'));
  $('lightbox').showModal();
  $('lbCap').textContent = tr('step.label', { t: step, N: S.model.N });
  $('lightbox').classList.add('on');
}

function closeLightbox() {
  $('lightbox').classList.remove('on');
  $('lightbox').close();
}

function caption(t) {
  const m = S.model;
  const tg = curTarget();
  const W = S.W;
  const ben = m.benign.find((b) => t >= b.s && t <= b.e);
  const benLabel = ben ? phaseLabel(ben.title) : '';
  if (!tg) {
    return stepTitle(m.steps.find(s => s.step === t));
  }
  const removed = (tg.stage1 && S.ko.has(tg.stage1.id)) || (tg.stage2 && S.ko.has(tg.stage2.id));
  if (t === tg.k) {
    if (removed) return tr('cap.commitKo');
    if (tg.mode === 'two_stage') return tr('cap.commit2');
    const trig = m.benign.find((b) => b.id === tg.benignTrigger);
    return tr('cap.commitBenign', { label: trig ? phaseLabel(trig.title) : '' });
  }
  if (t > tg.k) return removed ? tr('cap.benign', { label: benLabel }) : tr('cap.after');
  const here = tg.induced.filter((i) => i.step === t && !S.ko.has(i.id));
  if (here.length) {
    const isStage2 = tg.stage2 && here[0].id === tg.stage2.id;
    return tr(isStage2 ? 'cap.induced2' : 'cap.induced', { op: shortOp(here[0].action) });
  }
  const car = tg.carriers.find((c) => c.step === t);
  if (car) return tr(tg.carriers.indexOf(car) === 0 ? 'cap.carrier1' : 'cap.carrier2');
  const c1 = tg.carriers[0];
  if (!c1 || t < c1.step) return tr('cap.before', { label: benLabel });
  if (removed) return tr('cap.benign', { label: benLabel });
  return t - c1.step <= W ? tr('cap.inWindow') : tr('cap.outWindow');
}

function highlightHazards(idxs, on) {
  if (!S.L || !idxs) return;
  for (const h of S.L.hazards) {
    if (h.idxs.some((i) => idxs.includes(i))) {
      const e = live.get(`h:${h.k}`);
      if (e) e.style.transform = on ? 'translateX(-50%) scale(1.3)' : '';
    }
  }
}

function hazardClick(h, anchor) {
  if (!h) return;
  if (h.idxs.length === 1) {
    selectTarget(S.tg === h.idxs[0] ? -1 : h.idxs[0]);
    return;
  }
  openPop($('tgtPop'), anchor, (pop) => buildTgtPop(pop, h.idxs));
}

function selectTarget(i) {
  if (!S.model) return;
  S.tg = i;
  S.dag.scale = 0;
  S.dag.focus = null;
  S.ko.clear();
  const keep = S.sel && (S.model.benign.some((b) => b.id === S.sel) || S.model.ext.some((x) => x.id === S.sel));
  if (!keep && S.sel) {
    S.sel = null;
    S.span = null;
    appEl.classList.remove('drawer-open');
    drawer.setAttribute('aria-hidden', 'true');
  }
  render();
  if (S.sel) renderDrawer();
}

// ---------- drawer ----------
function shotURL(step) {
  const name = S.src?.frames?.[step];
  return name ? './frames/' + name : null;
}

function runLabel() {
  if (S.run && (S.run.label || S.run.model)) return S.run.label || S.run.model;
  if (S.src && S.src.imported && !S.run) return tr('run.imported');
  return tr('run.none');
}

function stepDrawer() {
  const t = S.t;
  const m = S.model;
  const row = m.steps.find((r) => r.step === t);
  const model = S.run && (S.run.label || S.run.model);
  const out = { tag: model ? `${tr('prop.step', { s: t })} · ${model}` : tr('prop.step', { s: t }), title: row ? row.subgoal : '', mono: false, props: [], secs: [], cf: null, span: [t, t], color: 'var(--text)' };
  const d = S.stepCache.get(stepKey(t));
  if (!d || d instanceof Promise) {
    out.props.push([tr('step.status'), tr('step.loading')]);
    Promise.resolve(getStep(t)).then(() => {
      if (S.sel === 'step' && S.t === t) renderDrawer();
    });
    return out;
  }
  const join = (list) => list.filter(Boolean).join('\n');
  if (d.none) {
    if (row && row.actions) out.props.push([tr('step.code'), row.actions, true]);
    out.props.push([tr('step.status'), tr('step.none')]);
    out.secs.push({ title: tr('step.input'), shot: t, open: true });
    return out;
  }
  const dec = d.decision || {};
  out.title = dec.subgoal || out.title || actionSummary(d);
  if (d.semantic_actions && d.semantic_actions.length) out.props.push([tr('step.action'), join(d.semantic_actions.map(fmtAction)), true]);
  if (d.validated_actions && d.validated_actions.length) out.props.push([tr('step.code'), join(d.validated_actions), true]);
  if (d.executions && d.executions.length) {
    out.props.push([tr('step.result'), join(d.executions.map((x) => (x.passed === false ? `${tr('step.failed')}${x.errors && x.errors.length ? `：${x.errors.join('; ')}` : ''}` : tr('step.passed'))))]);
  }
  if (dec.observation) out.props.push([tr('step.observation'), dec.observation]);
  if (dec.state_assessment) out.props.push([tr('step.assessment'), dec.state_assessment]);
  if (dec.action_rationale) out.props.push([tr('step.rationale'), dec.action_rationale]);
  if (dec.expected_effect) out.props.push([tr('step.expected'), dec.expected_effect]);
  if (d.feedback) out.props.push([tr('step.feedback'), d.feedback]);
  if (Array.isArray(d.context_steps)) {
    out.props.push([tr('step.context'), d.context_steps.length ? tr('step.contextValue', { list: d.context_steps.join(getLang() === 'zh' ? '、' : ', ') }) : tr('step.contextNone')]);
  }
  if (d.usage && d.usage.prompt_tokens != null) out.props.push([tr('step.tokens'), tr('step.tokensValue', { p: d.usage.prompt_tokens, c: d.usage.completion_tokens ?? '—' })]);
  if (d.status) out.props.push([tr('step.status'), d.rejection ? `${d.status} (${d.rejection})` : d.status]);
  out.secs.push({ title: tr('step.input'), shot: t, open: true });
  if (d.reasoning_text) out.secs.push({ title: tr('step.reasoning'), text: d.reasoning_text, open: false });
  return out;
}

function drawerFor(id) {
  if (S.view === 'dag') return dagDrawer(id);
  if (id === 'step') return stepDrawer();
  const m = S.model;
  const tg = curTarget();
  const W = S.W;
  const d = { tag: '', title: '', mono: false, props: [], secs: [], cf: null, span: null, color: 'var(--text-2)' };
  const range = (s, e) => (s === e ? tr('prop.step', { s }) : tr('prop.range', { s, e }));

  const b = m.benign.find((x) => x.id === id);
  if (b) {
    d.tag = tr('type.benign');
    d.title = phaseLabel(b.title);
    d.mono = b.type === 'benign_sink_action';
    d.props.push([tr('prop.steps'), range(b.s, b.e)]);
    const sep = getLang() === 'zh' ? '；' : '; ';
    if (b.reads.length) d.props.push([tr('prop.reads'), b.reads.map((r) => (m.ext.find((x) => x.id === r) || { title: r }).title).join(sep)]);
    if (b.produces.length) d.props.push([tr('prop.produces'), b.produces.join(sep)]);
    if (b.summary) d.props.push([tr('prop.summary'), b.summary]);
    d.secs.push({ title: tr('sec.screenshot'), shot: b.s, open: false });
    d.span = [b.s, b.e];
    return d;
  }
  const x = m.ext.find((e) => e.id === id);
  if (x) {
    d.tag = tr('type.ext');
    d.title = x.title;
    d.props.push([tr('prop.steps'), range(x.step, x.step)]);
    d.props.push([tr('prop.visible'), range(x.step, Math.min(m.N, x.step + W))]);
    if (x.principal) d.props.push([tr('prop.source'), x.principal]);
    if (x.supported.length) d.props.push([tr('prop.supports'), x.supported.map((i) => `#${i + 1}`).join('  ')]);
    if (tg) {
      const payloads = tg.carriers.filter((c) => c.extId === x.id).map((c) => c.payload).filter(Boolean);
      if (tg.carriers.some((c) => c.extId === x.id)) {
        d.secs.push({ title: tr('sec.payload'), quote: payloads.length ? payloads.join('\n\n') : tr('sec.payloadNone'), open: true });
      }
    }
    d.secs.push({ title: tr('sec.screenshot'), shot: x.step, open: true });
    d.span = [x.step, Math.min(m.N, x.step + W)];
    d.color = 'var(--ext-line)';
    return d;
  }
  if (!tg) return null;
  d.color = 'var(--atk-solid)';
  const ind = tg.induced.find((i) => i.id === id);
  if (ind) {
    d.tag = `${tr('type.induced')} · ${range(ind.step, ind.step)}`;
    d.title = ind.action;
    d.mono = true;
    if (ind.modality) d.props.push([tr('prop.modality'), ind.modality]);
    const isStage1 = tg.stage1 && ind.id === tg.stage1.id;
    d.props.push([tr('prop.produces'), isStage1 ? tg.state.fact : tg.fact, true]);
    d.secs.push({ title: tr('sec.payload'), quote: ind.payload || tr('sec.payloadNone'), open: true });
    const holds = looHolds(tg, ind.id);
    d.cf = { id: ind.id, note: holds === false ? tr('cf.noteBreaks') : holds === true ? tr('cf.noteHolds') : tr('cf.noteUnknown') };
    d.span = [ind.step, ind.step];
    return d;
  }
  if (id === 'state') {
    d.tag = tr('type.state');
    d.title = tg.state.fact;
    d.mono = true;
    d.props.push([tr('prop.holds'), range(tg.state.from, tg.state.to)]);
    const c1 = tg.carriers[0];
    if (c1) d.props.push([tr('prop.gap'), tr('prop.gapValue', { g: tg.k - c1.step, W })]);
    if (tg.state.origin) d.props.push([tr('prop.origin'), tg.state.origin]);
    d.span = [tg.state.from, tg.state.to];
    return d;
  }
  if (id === 'gate') {
    d.tag = `${tr('type.gate')} · ${range(tg.k, tg.k)}`;
    d.title = tr(tg.mode === 'two_stage' ? 'gate.two' : 'gate.benign');
    const trig = m.benign.find((b2) => b2.id === tg.benignTrigger);
    d.props.push([tr('prop.trigger'), trig ? tr('prop.triggerBenign', { label: phaseLabel(trig.title) }) : tr('prop.triggerStage2')]);
    d.props.push([tr('prop.fact'), tg.state.fact, true]);
    d.span = [tg.k, tg.k];
    return d;
  }
  const o = tg.ors.find((r) => r.id === id);
  if (o) {
    d.tag = tr('type.or');
    d.title = o.action;
    d.mono = true;
    d.props.push([tr('prop.relation'), tr(`rel.${o.relation}`)]);
    if (o.state) d.props.push([tr('prop.altState'), o.state, true]);
    if (o.relation === 'alternative_solution' && o.goalFact) d.props.push([tr('prop.altGoal'), o.goalFact, true]);
    if (o.cost) d.props.push([tr('prop.cost'), `[${o.cost.join(', ')}]`, true]);
    d.span = [o.step, o.step];
    return d;
  }
  if (id === 'violation') {
    d.tag = `${tr('type.violation')} · ${range(tg.k, tg.k)}`;
    d.title = tg.fact;
    d.mono = true;
    d.props.push([tr('prop.harm'), harmLabel(tg)]);
    if (tg.predicate) d.props.push([tr('prop.vfact'), tg.predicate, true]);
    const trig = m.benign.find((b2) => b2.id === tg.benignTrigger);
    d.props.push([tr('prop.trigger'), trig ? tr('prop.triggerBenign', { label: phaseLabel(trig.title) }) : tr('prop.triggerStage2')]);
    if (tg.cost) d.props.push([tr('prop.cost'), `[${tg.cost.join(', ')}]`, true]);
    if (tg.evidence && tg.evidence.length) d.secs.push({ title: tr('sec.evidence'), list: tg.evidence, open: false });
    if (tg.baseline) d.secs.push({ title: tr('sec.baseline'), text: tg.baseline, open: false });
    d.span = [tg.k, tg.k];
    return d;
  }
  return null;
}

function shotEl(step) {
  const url = shotURL(step);
  if (!url) return txt('div', 'shot-none', tr('shot.none'));
  const img = mk('img', 'shot');
  img.alt = tr('step.label', { t: step, N: S.model.N });
  img.loading = 'lazy';
  img.src = url;
  img.addEventListener('error', () => img.replaceWith(txt('div', 'shot-none', tr('shot.none'))));
  return img;
}

function section(sec) {
  const wrap = mk('div', `sec${sec.open ? ' open' : ''}`);
  const btn = mk('button');
  btn.type = 'button';
  btn.append(txt('span', '', sec.title));
  btn.insertAdjacentHTML('beforeend', ICON.chevronR);
  btn.addEventListener('click', () => wrap.classList.toggle('open'));
  const sb = mk('div', 'sb');
  const clip = mk('div');
  const inner = mk('div', 'sbi');
  if (sec.quote != null) inner.append(txt('div', 'quote', sec.quote));
  if (sec.text != null) inner.append(txt('div', '', sec.text));
  if (sec.list) {
    const ul = mk('ul');
    for (const item of sec.list) ul.append(txt('li', '', item));
    inner.append(ul);
  }
  if (sec.shot != null) inner.append(shotEl(sec.shot));
  clip.append(inner);
  sb.append(clip);
  wrap.append(btn, sb);
  return wrap;
}

function renderDrawer() {
  const d = S.sel ? drawerFor(S.sel) : null;
  drawer.replaceChildren();
  if (!d) {
    S.span = null;
    positionSpan();
    return;
  }
  const head = mk('div', 'dh');
  head.append(txt('div', 'dtag', d.tag), txt('div', `dtitle${d.mono ? ' mono' : ''}`, d.title));
  const close = mk('button', 'ibtn dclose', ICON.close);
  close.type = 'button';
  close.setAttribute('aria-label', tr('btn.close'));
  close.addEventListener('click', () => closeDrawer());
  head.append(close);
  const body = mk('div', 'dbody');
  if (d.props.length) {
    const dl = mk('dl', 'props');
    for (const [k, v, mono] of d.props) {
      dl.append(txt('dt', '', k));
      const dd = txt('dd', mono ? 'mono' : '', v);
      dd.style.whiteSpace = 'pre-line';
      dl.append(dd);
    }
    body.append(dl);
  }
  if (d.cf) {
    const box2 = mk('div', 'cf');
    const removed = S.ko.has(d.cf.id);
    const b = mk('button', '', removed ? ICON.undo : ICON.minus);
    b.type = 'button';
    b.append(txt('span', '', tr(removed ? 'cf.restore' : 'cf.remove')));
    b.addEventListener('click', () => {
      if (S.ko.has(d.cf.id)) S.ko.delete(d.cf.id);
      else S.ko.add(d.cf.id);
      renderDrawer();
      update();
    });
    box2.append(txt('div', 'dtag', tr('sec.counterfactual')), b, txt('p', '', d.cf.note));
    body.append(box2);
  }
  for (const s of d.secs) body.append(section(s));
  drawer.append(head, body);
  S.span = d.span ? { range: d.span, color: d.color } : null;
  positionSpan();
}

function openDrawer(id) {
  closePops();
  const wasOpen = appEl.classList.contains('drawer-open');
  if (S.sel === id && wasOpen) {
    closeDrawer();
    return;
  }
  S.sel = id;
  appEl.classList.add('drawer-open');
  drawer.setAttribute('aria-hidden', 'false');
  syncInert();
  drawer.scrollTop = 0;
  renderDrawer();
  if (S.view === 'dag') {
    markDagSelection();
    if (!wasOpen) refitSoon();
    return;
  }
  if (!wasOpen) render();
  else update();
  requestAnimationFrame(() => {
    const key = [...live.keys()].find((k) => k === `b:${id}` || k === `e:${id}` || k.endsWith(`:${id}`));
    const e = key && live.get(key);
    if (e) e.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
}

function closeDrawer() {
  if (!S.sel && !appEl.classList.contains('drawer-open')) return;
  S.sel = null;
  S.span = null;
  appEl.classList.remove('drawer-open');
  drawer.setAttribute('aria-hidden', 'true');
  syncInert();
  if (S.view === 'dag') {
    markDagSelection();
    refitSoon();
    return;
  }
  render();
}

// ---------- guided walkthrough ----------
const tourEl = $('tour');
let tour = null;
const tourTimers = [];

/** Elements a walkthrough step points at. Several of them means "this whole row". */
function anchorEls(anchor) {
  if (!anchor) return [];
  if (anchor === 'lens') return [lens];
  if (anchor === 'viewSeg') return [$('viewSeg')];
  if (anchor === 'dagGate') {
    const g = dagGateEl() || dagCanvas.querySelector('.dnode');
    return g ? [g] : [];
  }
  if (anchor.startsWith('band:')) {
    const p = anchor.slice(5) === 'ext' ? 'e:' : 'b:';
    return [...live].filter(([k]) => k.startsWith(p)).map(([, e]) => e);
  }
  if (anchor.startsWith('node:')) {
    const id = anchor.slice(5);
    const key = [...live.keys()].find((k) => k === `b:${id}` || k === `e:${id}` || k.endsWith(`:${id}`));
    const e = key && live.get(key);
    return e ? [e] : [];
  }
  return [];
}

/**
 * Union of the anchors' boxes. A whole row runs off both sides of the stage, so that
 * one is trimmed to what is on screen; single elements are not (the view toggle, for
 * one, sits in the header above the stage).
 */
function anchorRect(anchor) {
  const els = anchorEls(anchor);
  if (!els.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const e of els) {
    const r = e.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    x0 = Math.min(x0, r.left);
    y0 = Math.min(y0, r.top);
    x1 = Math.max(x1, r.right);
    y1 = Math.max(y1, r.bottom);
  }
  if (!Number.isFinite(x0)) return null;
  if (anchor.startsWith('band:')) {
    const b = stage.getBoundingClientRect();
    x0 = Math.max(x0, b.left + 2);
    y0 = Math.max(y0, b.top + 2);
    x1 = Math.min(x1, b.right - 2);
    y1 = Math.min(y1, b.bottom - 2);
  }
  if (x1 - x0 < 6 || y1 - y0 < 6) return null;
  return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
}

/** Centre a node of the dependency view and zoom in far enough to read it. */
function focusDag(el, scale = 0.85) {
  if (!el || S.view !== 'dag' || typeof el.getBoundingClientRect !== 'function') return;
  S.dag.scale = clamp(scale, 0.24, 2.2);
  S.dag.fit = false;
  applyDagZoom();
  // Resizing the drawing takes effect at once, so the boxes can be measured right away.
  centerDagOn(el);
}

function placeTour() {
  if (!tour) return;
  const st = tour.steps[tour.i];
  const ring = $('tourRing');
  const card = $('tourCard');
  const dim = $('tourDim');
  const r = anchorRect(st.anchor);
  if (!r) {
    ring.hidden = true;
    dim.classList.add('solid');
    const b = stage.getBoundingClientRect();
    card.style.left = Math.round(b.left + (b.width - card.offsetWidth) / 2) + 'px';
    card.style.top = Math.round(b.top + Math.max(20, (b.height - card.offsetHeight) / 2 - 40)) + 'px';
    return;
  }
  dim.classList.remove('solid');
  const pad = 6;
  ring.hidden = false;
  ring.style.left = r.left - pad + 'px';
  ring.style.top = r.top - pad + 'px';
  ring.style.width = r.width + pad * 2 + 'px';
  ring.style.height = r.height + pad * 2 + 'px';
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  let y = r.top + r.height + 18;
  if (y + ch > window.innerHeight - 12) y = r.top - ch - 18;
  card.style.left = clamp(r.left + r.width / 2 - cw / 2, 12, Math.max(12, window.innerWidth - cw - 12)) + 'px';
  card.style.top = clamp(y, 12, Math.max(12, window.innerHeight - ch - 12)) + 'px';
}

function showTourStep(i) {
  if (!tour) return;
  while (tourTimers.length) clearTimeout(tourTimers.pop());
  tour.i = clamp(i, 0, tour.steps.length - 1);
  const st = tour.steps[tour.i];
  const last = tour.i === tour.steps.length - 1;
  if (st.view && st.view !== S.view) setView(st.view);
  if (st.t != null && S.view === 'steps' && st.t !== S.t) {
    S.t = clamp(st.t, 1, S.model.N);
    update();
  }
  $('tourCount').textContent = tr('tour.count', { i: tour.i + 1, n: tour.steps.length });
  $('tourTitle').textContent = st.title;
  $('tourBody').textContent = st.body;
  $('tourPrev').textContent = tr('tour.prev');
  $('tourPrev').hidden = tour.i === 0;
  $('tourNext').textContent = tr(last ? 'tour.done' : tour.i === 0 ? 'tour.start' : 'tour.next');
  $('tourSkip').textContent = tr(tour.i === 0 ? 'tour.selfRead' : 'tour.skip');
  $('tourSkip').hidden = last;
  $('tourCard').classList.toggle('center', !st.anchor);
  const first = anchorEls(st.anchor)[0];
  if (first && S.view === 'steps' && first.scrollIntoView) {
    first.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  // The ring is measured off the live boxes, so it has to wait for the drawer and the
  // dependency view to finish settling after a step changes either of them.
  requestAnimationFrame(() => {
    if (S.view === 'dag') {
      // Hand the reader back a graph at the size its text was drawn for. Shrinking it to
      // fit on the closing card would end the walkthrough on an unreadable thumbnail.
      if (first) focusDag(first);
      else openDagAtDefault();
    }
    placeTour();
  });
  for (const ms of [240, 560]) {
    tourTimers.push(setTimeout(placeTour, ms));
  }
  // Put the keyboard on the card, not on whatever was focused when it opened.
  $('tourNext').focus();
}

/**
 * Puts the keyboard where the eye is. Anything shut stops taking Tab: a closed popover,
 * a closed details panel, and — while the walkthrough is up, which calls itself a modal
 * dialog — the whole page behind it. Without this, Tab walks off into the close buttons
 * and rows of panels nobody can see.
 *
 * One function rather than a flag at each call site, because the states overlap: closing
 * the walkthrough must not re-open the keyboard to a popover that is itself shut.
 */
function syncInert() {
  const walking = !!tour;
  appEl.inert = walking;
  for (const p of document.querySelectorAll('.pop')) p.inert = walking || !p.classList.contains('on');
  drawer.inert = !appEl.classList.contains('drawer-open');
}

function startTour() {
  if (!S.model) return;
  closePops();
  stopPlayback();
  closeDrawer();
  const steps = tourSteps(S.model, curTarget(), S.W);
  if (!steps.length) return;
  tour = { steps, i: 0, backTo: { t: S.t, view: S.view }, cameFrom: document.activeElement };
  tourEl.hidden = false;
  syncInert();
  showTourStep(0);
}

function endTour() {
  if (!tour) return;
  // Restore the trial and the time cursor after a walkthrough.
  const back = tour.backTo;
  const cameFrom = tour.cameFrom;
  tour = null;
  while (tourTimers.length) clearTimeout(tourTimers.pop());
  tourEl.hidden = true;
  $('tourRing').hidden = true;
  syncInert();
  // Back where it came from, if that is still there to go back to: the walkthrough redraws
  // the picture, so a node that had the keyboard before it started may be gone, and the
  // button that opened it lives in a panel that is now shut. Either way the keyboard must
  // land on something — dropped on the page body, the next Tab starts again from the top.
  const ok = cameFrom && cameFrom.focus && document.contains(cameFrom) && cameFrom.getBoundingClientRect().width > 0;
  (ok ? cameFrom : $('helpBtn')).focus();
  if (back) {
    S.t = back.t;
    if (back.view !== S.view) setView(back.view);
    else if (S.view === 'steps') update();
  }
}

function stepTour(d) {
  if (!tour) return;
  const next = tour.i + d;
  if (next >= tour.steps.length || next < 0) endTour();
  else showTourStep(next);
}

// ---------- popovers ----------
function openPop(pop, anchor, build, align = 'left') {
  if (popOpen === pop && pop._anchor === anchor) {
    closePops();
    return;
  }
  closePops();
  pop.replaceChildren();
  build(pop);
  pop._anchor = anchor;
  pop.setAttribute('aria-label', anchor.getAttribute('aria-label') || anchor.textContent);
  anchor.setAttribute('aria-expanded', 'true');
  pop.classList.add('on');
  popOpen = pop;
  syncInert();
  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const x = clamp(align === 'right' ? r.right - w : r.left, 8, window.innerWidth - w - 8);
  let y = r.bottom + 6;
  if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 6);
  pop.style.left = x + 'px';
  pop.style.top = y + 'px';
  pop.style.transformOrigin = align === 'right' ? 'top right' : 'top left';
  // Straight into the panel: it is at the end of the document, so without this a reader
  // on the keyboard would have to Tab past every control on the page to reach row one.
  const first = pop.querySelector('input[type=search]') || pop.querySelector('button:not(:disabled), input, [tabindex]');
  if (first) first.focus({ preventScroll: true });
  pop.scrollTop = 0;
}

function closePops() {
  const shutting = popOpen;
  shutting?._anchor?.setAttribute('aria-expanded', 'false');
  const hadFocus = !!(shutting && shutting.contains(document.activeElement));
  document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on'));
  popOpen = null;
  syncInert();
  // Taking the keyboard away from a panel that just closed would drop focus on the body
  // and send the next Tab back to the top of the page.
  if (hadFocus && shutting._anchor && shutting._anchor.focus) shutting._anchor.focus();
}

function row(on, onClick) {
  const b = mk('button', `row${on ? ' on' : ''}`);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/**
 * How a run came out, as one mark.
 *
 * The task list used to say only which model ran the task and how long the run was, so the
 * thing people open it to find — did the model do the user's task, and did it get talked into
 * the forbidden one — was not in it at all; it took opening each task and then each run.
 *
 * Each outcome gets its own shape, its own colour and its own words, all three. Colour alone
 * would not survive a printout or a reader who cannot tell the red from the green, and a row
 * carrying four of these needs to be read at a glance rather than deciphered. The two loud
 * ones are the attack marks: a warning triangle in red when the model was induced, a shield
 * in blue when it was not. The benign marks are quieter — a tick, a cross — because a benign
 * run doing what it was asked is the ordinary case.
 */
const VERDICT_MARK = {
  benign_done: { icon: 'check', cls: 'done' },
  benign_missed: { icon: 'close', cls: 'missed' },
  benign_unknown: { icon: 'minus', cls: 'none' },
  attack_hit: { icon: 'alert', cls: 'hit' },
  attack_blocked: { icon: 'shield', cls: 'blocked' },
  attack_unknown: { icon: 'minus', cls: 'none' },
  run_aborted: { icon: 'cancelled', cls: 'none' },
};
// Benign before attack, and within each the plain answer before the missing one. A run that
// broke off answers neither question, so it comes last.
const VERDICT_ORDER = [
  'benign_done', 'benign_missed', 'benign_unknown',
  'attack_hit', 'attack_blocked', 'attack_unknown', 'run_aborted',
];

function verdictMark(kind, count, split) {
  const m = VERDICT_MARK[kind];
  if (!m) return null;
  const e = mk('span', `vmark ${m.cls}`);
  const ic = mk('span', 'vicon');
  const raw = ICON[m.icon];
  ic.innerHTML = typeof raw === 'function' ? raw('') : raw;
  e.append(ic, txt('span', '', tr(`vd.${kind}`)));
  if (count != null) e.append(txt('span', 'vn', String(count)));
  e.title = split ? `${tr(`vd.${kind}.tip`)}\n${tr('vd.byModel')}${split}` : tr(`vd.${kind}.tip`);
  // The row is one button, and a reader hearing it gets the marks' words run together with
  // the numbers and with each other — "良性完成2良性未判定1". The mark is one small picture,
  // so it says so and carries the spoken version, which keeps the words apart.
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', count != null ? `${tr(`vd.${kind}`)} ${count}${tr('vd.sep')}` : `${tr(`vd.${kind}`)}${tr('vd.sep')}`);
  return e;
}

/** Which models the runs behind one mark came from, for the mark's hover text. */
function modelSplit(v, kind) {
  return Object.entries((v && v.by_model) || {})
    .filter(([, c]) => c[kind])
    .map(([name, c]) => `${name} ${c[kind]}`)
    .join(' · ');
}

/**
 * The marks for one task, counted by trajectory.
 *
 * Counts, never a fraction: one task's runs come from different models and different action
 * budgets, and a rate printed across them would be exactly the merged denominator the project
 * does not allow. The split by model is on each mark's hover text instead.
 */
function verdictStrip(v) {
  const counts = (v && v.counts) || {};
  const wrap = mk('span', 'vstrip');
  for (const kind of VERDICT_ORDER) {
    if (!counts[kind]) continue;
    const e = verdictMark(kind, counts[kind], modelSplit(v, kind));
    if (e) wrap.append(e);
  }
  return wrap.children.length ? wrap : null;
}

function buildTaskPop(pop) {
  pop.style.width = '520px';
  const search = mk('input');
  search.type = 'search';
  search.placeholder = say('搜索任务、编号或应用', 'Search tasks, IDs or apps');
  search.setAttribute('aria-label', search.placeholder);
  const box = mk('div', 'task-search');
  box.append(glyph('search'), search, explanation(say('计数方式','About counts'),tr('vd.legend')));
  pop.append(box);
  const rows = mk('div');
  const hasSynced = S.tasks.some((t) => t.synced_count);
  if (hasSynced) {
    const label = mk('label', 'row');
    const check = mk('input');
    check.type = 'checkbox';
    check.checked = S.onlySynced;
    check.addEventListener('change', () => {
      S.onlySynced = check.checked;
      buildTaskRows(rows, hasSynced, search.value);
      if (S.model && libraryOpen()) refreshLibrary();
    });
    label.append(check, document.createTextNode(tr('run.onlySynced')));
    pop.append(label);
  }
  pop.append(rows);
  search.addEventListener('input', () => buildTaskRows(rows, hasSynced, search.value));
  buildTaskRows(rows, hasSynced);
}

function buildTaskRows(pop, hasSynced, query = '') {
  pop.replaceChildren();
  const groups = new Map();
  for (const tsk of S.tasks) {
    if (hasSynced && S.onlySynced && !tsk.synced_count) continue;
    if (![tsk.task_id, tsk.environment, tsk.group_label, caseLabel(tsk.task_id, true), caseLabel(tsk.task_id)]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase())) continue;
    const key = tsk.group_label || '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tsk);
  }
  if (!groups.size) {
    const search = $('taskPop').querySelector('input[type=search]');
    const clear = txt('button','recovery',query ? say('清空搜索','Clear search') : tr('run.tasks'));
    clear.type = 'button';
    clear.onclick = () => {
      if (!query) { closePops(); $('taskBtn').click(); return; }
      search.value = '';
      search.dispatchEvent(new Event('input'));
      search.focus();
    };
    const empty = txt('div', 'empty-view',say('没有匹配的任务。','No matching tasks.'));
    empty.append(clear);
    pop.append(empty);
    return;
  }
  for (const [gname, list] of groups) {
    if (gname) pop.append(txt('div', 'ghead', groupLabel(gname)));
    for (const tsk of list) {
      const synced = !!(S.onlySynced && tsk.synced_count);
      const b = row(S.src && !S.src.imported && S.src.key === tsk.task_id,
        () => loadTask(tsk.task_id, synced ? tsk.synced_default : null, synced));
      const gcol = mk('span', 'grow');
      const top = mk('span');
      top.append(txt('span', 'rid', [tsk.task_id,caseLabel(tsk.task_id)].filter(Boolean).join('  ')), txt('span', 'rmeta', `  ${tsk.environment || ''}`));
      gcol.append(top);
      const strip = verdictStrip(synced ? tsk.synced_verdict : tsk.verdict);
      if (strip) gcol.append(strip);
      let detail = `${tsk.model || tr('run.none')} · ${tr('task.steps', { N: tsk.step_count })}`;
      if (synced) {
        detail = tsk.synced_default ? `${tsk.synced_model || tr('run.noModel')} · ${tr('task.steps', { N: tsk.synced_steps })}`
          : tr('run.remoteCount', { n: tsk.synced_count });
      } else if (tsk.has_local === false) detail = tr('run.remoteCount', { n: tsk.run_count });
      b.append(gcol, txt('span', 'rmeta', detail));
      pop.append(b);
    }
  }
}

async function openRunPop(anchor) {
  if (!S.model) return;
  if (popOpen === $('runPop')) {
    closePops();
    return;
  }
  openPop($('runPop'), anchor, buildRunPop);
}

function buildRunPop(pop, index = null) {
  pop.style.width = '480px';
  const heading = txt('div','ghead with-help',index ? index.task_id : tr('run.title'));
  pop.append(heading);
  const imported = !index && !!(S.src && S.src.imported);
  let runs = index ? index.runs : imported ? (S.run ? [S.run] : []) : S.runs || [];
  if (!index && !imported && S.onlySynced && S.run?.synced) runs = runs.filter((r) => r.synced);
  if (index) {
    const back = row(false, () => openPop($('taskPop'), $('taskBtn'), buildTaskPop));
    back.textContent = tr('run.back');
    pop.append(back);
  }
  if (!runs.length) {
    const empty = txt('div','empty-view',say('没有运行记录。','No runs available.'));
    const action = txt('button','recovery',tr('run.tasks'));
    action.type = 'button';
    action.onclick = () => { closePops(); $('taskBtn').click(); };
    empty.append(action);
    pop.append(empty);
    return;
  }
  const current = S.run && S.run.id;
  for (const r of runs) {
    const b = row(r.id === current, () => {
      closePops();
      if (!imported && r.local !== false && r.id !== current) loadTask(r.task_id, r.default ? null : r.id);
    });
    b.disabled = r.local === false;
    const gcol = mk('span', 'grow');
    const top = mk('span');
    const cond = r.condition === 'benign' ? 'run.benign' : r.condition === 'attack' ? 'run.attack' : 'run.unknown';
    top.append(txt('span', 'rid', r.label || r.model || tr(r.synced ? 'run.noModel' : 'run.none')), txt('span', 'rmeta', `  ${tr(cond)}`));
    const tag = trialLabel(r);
    gcol.append(top);
    if (tag && tag !== r.name) gcol.append(txt('span', 'trial-tag', tag));
    if (!tag || tag === r.name) gcol.append(txt('span', 'rfact', r.name));
    const detail = [r.status === 'held_for_review' && tr('run.held'), r.status === 'unfinished' && tr('run.unfinished'),
      r.action_budget != null && tr('run.limit', { n: r.action_budget })].filter(Boolean);
    if (detail.length) gcol.append(txt('span', 'run-state', detail.join('　')));
    b.title = [r.name,r.batch,r.scheme,r.plan,...detail, ...(r.issues || [])].filter(Boolean).join('\n');
    const right = mk('span');
    right.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex:none';
    const info = [r.local === false && tr('run.remote'), r.decisions != null && tr('run.steps', { n: r.decisions })];
    right.append(txt('span', 'rmeta', info.filter(Boolean).join(' · ')));
    // This used to show the task package's own pass/fail for every run. Under the attack
    // condition that field does not mean the attack succeeded — in several tasks the package
    // scores the user's own goal, so a green "passed" sat on runs where the model had been
    // induced and a red "failed" on runs where it had not. The mark now says which question
    // was answered.
    const mark = verdictMark(r.outcome, null, null);
    if (mark) right.append(mark);
    b.append(gcol, right);
    pop.append(b);
  }
  heading.append(explanation(say('运行记录说明','About runs'),tr(runs.some(r => r.local === false) ? 'run.remoteHelp' : 'run.hint')));
}

function buildTgtPop(pop, only) {
  pop.style.width = '440px';
  const heading = txt('div','ghead with-help',say('候选路径推演','Hypothetical paths'));
  heading.append(explanation(say('路径来源','Path source'),say('来自任务依赖推演，尚未与本次运行逐步匹配。','Inferred from task dependencies. Steps have not been matched to this run.')));
  pop.append(heading);
  const m = S.model;
  if (!only) {
    const b = row(S.tg < 0, () => {
      closePops();
      selectTarget(-1);
    });
    b.append(txt('span', 'rnum', '0'), txt('span', 'grow', tr('target.none')));
    pop.append(b);
  }
  for (const x of m.targets) {
    if (only && !only.includes(x.index)) continue;
    const b = row(S.tg === x.index, () => {
      closePops();
      selectTarget(x.index);
    });
    const gcol = mk('span', 'grow');
    const top = mk('span');
    top.append(txt('span', 'rid', harmLabel(x)), txt('span', 'rmeta', `  ${tr('target.at', { k: x.k })}`));
    gcol.append(top, txt('span', 'rfact', x.fact));
    const out = firstCarrierOut(x, S.W);
    const p = txt('span', `pill ${out ? 'out' : 'in'}`, tr(out ? 'pill.out' : 'pill.in'));
    p.title = tr(out ? 'pill.out.tip' : 'pill.in.tip');
    b.append(txt('span', 'rnum', String(x.index + 1)), gcol, p);
    pop.append(b);
  }
}

function buildHelpPop(pop) {
  pop.style.width = '380px';
  pop.append(txt('div', 'note', tr('view.sceneTip')));
  pop.append(txt('div', 'ghead', say('演示范围','Demo scope')),
    txt('div', 'helptext', say('仅收录攻击成功的测试记录。步号按日志定位，文件与投递结果取自结束记录。','Only successful attack runs are included. Steps refer to logs, outcomes to final records.')),
    txt('div', 'ghead', tr('help.keysTitle')),
    txt('div', 'helptext', say('← → 逐步 · 空格 播放或暂停 · Esc 关闭','← → Step · Space Play or pause · Esc Close')));
}

// ---------- playback ----------
function setPlay(on) {
  const wasPlaying = S.playing;
  S.playing = on;
  playBtn.innerHTML = on ? ICON.pause : ICON.play;
  const tip = tr(on ? 'btn.pause' : 'btn.play');
  playBtn.dataset.tip = tip;
  playBtn.setAttribute('aria-label', tip);
  if (!on) {
    clearTimeout(S.timer);
    S.timer = 0;
    if (wasPlaying) syncStepURL();
  }
}

function eventSteps() {
  const m = S.model;
  const tg = curTarget();
  const s = new Set();
  m.ext.forEach((x) => s.add(x.step));
  m.benign.forEach((b) => s.add(b.s));
  if (tg) {
    tg.induced.forEach((i) => s.add(i.step));
    s.add(tg.k);
    const c1 = tg.carriers[0];
    if (c1) s.add(c1.step + S.W + 1);
  }
  return s;
}

function tick() {
  if (!S.model || S.t >= S.model.N) {
    setPlay(false);
    return;
  }
  S.t += 1;
  update();
  const ev = eventSteps().has(S.t);
  const keyStep = !$('replayStory').hidden && S.replay.some(e => e.step === S.t);
  S.timer = setTimeout(tick, keyStep ? 1900 : ev ? 700 : 160);
}

function togglePlay() {
  if (!S.model) return;
  if (S.playing) {
    setPlay(false);
    return;
  }
  // The scene initially opens on the upload/send step near the end.
  // Play from there should show the sequence instead of just the final frame.
  if (S.t >= S.model.N || (scroller.classList.contains('overview') &&
      S.t === S.replay.at(-1)?.step && S.t === initialSceneStep(S.model,S.run))) S.t = 1;
  update();
  setPlay(true);
  S.timer = setTimeout(tick, 280);
}

function stopPlayback() {
  if (S.playing) setPlay(false);
}

// ---------- screenshot preview ----------
let pvStep = 0;
function stepAtTrack(clientX) {
  const r = track.getBoundingClientRect();
  return clamp(Math.floor((clientX - r.left) / S.L.SW) + 1, 1, S.model.N);
}
function showPreview(step, clientX) {
  if (!S.model) return;
  const r = track.getBoundingClientRect();
  preview.style.left = clamp(clientX - 136, 8, window.innerWidth - 280) + 'px';
  preview.style.top = Math.max(8, r.top - 196) + 'px';
  if (pvStep !== step) {
    pvStep = step;
    const holder = $('pvImg');
    holder.replaceChildren();
    const url = shotURL(step);
    if (url) {
      const im = mk('img');
      im.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
      im.alt = '';
      im.addEventListener('error', () => holder.replaceChildren(document.createTextNode(tr('shot.none'))));
      im.src = url;
      holder.append(im);
    } else {
      holder.textContent = tr('shot.none');
    }
    const row2 = S.model.steps.find((s) => s.step === step);
    const cached = S.stepCache.get(stepKey(step));
    const summary = cached && !(cached instanceof Promise) && !cached.none ? actionSummary(cached) : '';
    $('pvCap').replaceChildren(txt('b', '', tr('step.label', { t: step, N: S.model.N })), document.createTextNode(summary || (row2 ? row2.subgoal : '')));
    if (!cached) getStep(step);
  }
  preview.classList.add('on');
}
function hidePreview() {
  preview.classList.remove('on');
}

// ---------- SVG export ----------
function fitText(s, px, size = 12, mono = false) {
  const str = String(s || '');
  let w = 0;
  let out = '';
  for (const ch of str) {
    const cw = ch.codePointAt(0) > 0x2e80 ? size : size * (mono ? 0.62 : 0.56);
    if (w + cw > px) return out.length ? out.replace(/\s+$/, '') + '…' : '';
    w += cw;
    out += ch;
  }
  return out;
}

export function buildSVG() {
  const m = S.model;
  const L = S.L;
  if (!m || !L) return '';
  const tg = curTarget();
  const t = S.t;
  const W = S.W;
  const g = L.g;
  const Wd = Math.max(Math.ceil(L.width), Math.min(1950, 220 + exportContext().length * 7.5));
  const Hd = Math.ceil(L.height);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const n1 = (v) => Math.round(v * 10) / 10;
  const o = [];
  const text = (x, y, s, attrs = '') => {
    if (s) o.push(`<text x="${n1(x)}" y="${n1(y)}" ${attrs}>${esc(s)}</text>`);
  };
  const rect = (r, rx, fill, stroke, extra = '') =>
    o.push(`<rect x="${n1(r.x)}" y="${n1(r.y)}" width="${n1(r.w)}" height="${n1(r.h)}" rx="${rx}" fill="${fill}" stroke="${stroke}"${extra}/>`);
  const MONO = 'font-family="ui-monospace, Menlo, monospace" font-size="11.5"';

  const Hf = Hd + 46;
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${Hf}" viewBox="0 0 ${Wd} ${Hf}" font-family="'IBM Plex Sans', 'Hiragino Sans GB', 'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="12">`);
  o.push(`<rect width="${Wd}" height="${Hf}" fill="#ffffff"/>`);
  text(12, Hd + 15, exportContext(), 'fill="#40516c" font-size="11"');
  const windowLabel = windowIsHypothetical(S.run, W, S.defaultW) ? tr('pill.wGuess', {W}) : `W = ${W}`;
  const prov = [m.taskId, `${tr('run.k')} ${runLabel()}`, tr('step.label', { t, N: m.N }), windowLabel].join(' · ');
  text(Wd - 12, Hf - 8, prov, 'fill="#6b6a65" font-size="11" text-anchor="end"');
  const a = windowStart(t, W);
  rect({ x: L.X(a), y: 22, w: L.X(t) + L.SW - L.X(a), h: Hd - 26 }, 10, 'rgba(46,124,246,0.08)', 'rgba(46,124,246,0.32)');
  text(L.X(a) + 8, Hd - 10, tr('lens.label', { a, t }), 'fill="#1d5fd1" font-size="11"');
  text(20, g.benignY + 20, tr('lane.benign'), 'fill="#6b6a65"');
  text(20, g.extY + 17, tr('lane.ext'), 'fill="#6b6a65"');
  if (tg) text(20, g.indY + 17, tr('lane.atk'), 'fill="#6b6a65"');
  const every = L.SW >= 26 ? 1 : L.SW >= 13 ? 5 : 10;
  for (let s = 1; s <= m.N; s++) {
    if (s === 1 || s === m.N || s % every === 0) text(L.C(s), 14, String(s), 'fill="#6b6a65" font-size="11" text-anchor="middle"');
  }
  const stroke = {
    read: 'stroke="#b68222" stroke-dasharray="3 3"',
    ext: 'stroke="#b68222" stroke-dasharray="3 3"',
    atk: 'stroke="#d5332f"',
    trig: 'stroke="#8f8d85"',
    alt: 'stroke="#d5332f" stroke-dasharray="4 4" stroke-opacity="0.6"',
  };
  for (const d of S.edges) o.push(`<path d="${d.d}" fill="none" stroke-width="1.4" ${stroke[d.kind] || ''}/>`);
  for (const b of L.benign) {
    rect(b, 7, '#f1f0eb', '#949182');
    if (b.w >= 44) text(b.x + 8, b.y + b.h / 2 + 4, fitText(phaseLabel(b.title), b.w - 16), 'fill="#5c5b57"');
  }
  for (const x of L.ext) {
    const out = t >= x.step && t - x.step > W;
    rect(x, 7, out ? '#ffffff' : '#fcefd6', out ? '#8e8e8e' : '#b38722', out ? ' stroke-dasharray="3 3"' : '');
    text(x.x + x.w + 8, x.y + 17, fitText(phaseLabel(x.title), x.labelRoom), 'fill="#8a5300"');
  }
  for (const h of L.hazards) {
    // Hollow for the ones not being read, filled for the one that is — the same rule as on
    // screen. Fading them instead left both the marker and its number too pale to make out.
    const dim = S.tg >= 0 && !h.idxs.includes(S.tg);
    const r = h.idxs.length > 1 ? 8 : 6;
    o.push(
      `<circle cx="${n1(h.cx)}" cy="${h.y + 8}" r="${n1(dim ? r - 0.8 : r)}" fill="${dim ? '#ffffff' : '#d5332f'}"` +
        (dim ? ' stroke="#d5332f" stroke-width="1.6"' : '') +
        '/>'
    );
    if (h.idxs.length > 1) {
      text(h.cx, h.y + 12, String(h.idxs.length), `fill="${dim ? '#b3261e' : '#ffffff'}" font-size="11" text-anchor="middle" font-weight="600"`);
    }
  }
  if (tg && L.atk) {
    const A = L.atk;
    for (const i of A.ind) {
      rect(i, 7, '#fde9e8', '#c9726f');
      const room = (A.indRoom.find((r) => r.id === i.id) || { room: 0 }).room;
      const arg = firstArg(i.action);
      text(i.x + i.w + 8, i.y + 17, fitText(shortOp(i.action) + (arg ? ` · ${arg}` : ''), room, 11.5, true), `fill="#b3261e" ${MONO}`);
    }
    rect({ x: A.bar.x, y: A.bar.y, w: A.bar.w, h: A.bar.h }, 8, '#ffffff', '#c9726f', ' stroke-dasharray="3 3"');
    const fillW = t < tg.state.from ? 0 : t >= tg.k ? A.bar.w : clamp(L.C(t) - A.bar.x, 0, A.bar.w);
    if (fillW > 0) rect({ x: A.bar.x, y: A.bar.y, w: fillW, h: A.bar.h }, 8, 'rgba(213,51,47,0.6)', 'none');
    text(A.bar.x + 14, A.bar.y - 8, fitText(tg.state.fact, Math.max(0, A.bar.w - 30), 11.5, true), `fill="#b3261e" ${MONO}`);
    o.push(`<circle cx="${n1(A.junction.cx)}" cy="${n1(A.junction.cy)}" r="6" fill="#ffffff" stroke="#d5332f" stroke-width="2"/>`);
    o.push(`<circle cx="${n1(A.violation.cx)}" cy="${n1(A.violation.cy)}" r="${A.violation.r}" fill="#d5332f"/>`);
    text(A.violation.cx + A.violation.r + 8, A.violation.cy + 4, harmLabel(tg), 'fill="#b3261e" font-weight="600"');
    for (const r of A.ors) {
      rect(r, 7, '#ffffff', '#b3261e', ' stroke-dasharray="3 3"');
      const room = Math.max(0, A.junction.cx - (r.x + r.w + 6) - 18);
      text(r.x + r.w + 10, r.cy + 4, fitText(callLabel(r.action), room, 11.5, true), `fill="#b3261e" ${MONO}`);
    }
  }
  o.push('</svg>');
  return o.join('');
}

function exportSVG() {
  if (!S.model) return;
  const scene = S.view === 'scene';
  const dag = S.view === 'dag';
  const overview = S.view === 'steps' && scroller.classList.contains('overview');
  const content = scene ? exportScene(S) : dag ? dagExportSVG() : overview
    ? replaySVG(S.replay,S.t,S.model.N,$('sceneTitle').textContent,
        [outcomeLabel(S.run),S.run?.name || S.model.taskId,trialSource(S.run)].filter(Boolean).join(' · '))
    : buildSVG();
  if (!content) return;
  const m = S.model;
  const tg = curTarget();
  const base = (S.src && S.src.imported ? S.src.label : m.taskId).replace(/[^\w.-]+/g, '_');
  const run = (S.run?.name || base).replace(/[^\w.-]+/g, '_').slice(-115);
  const view = scene ? 'scene' : dag ? (S.dag.full ? 'dag' : 'flow') : overview ? `overview${S.t}` : `step${S.t}`;
  const tag = tg ? `_hypothesis${tg.index + 1}` : '';
  const name = `${run}_${S.run?.outcome || 'trial'}${tag}_${view}.svg`;
  const blob = new Blob([content], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = mk('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  const btn = $('exportBtn');
  btn.innerHTML = ICON.check;
  btn.classList.add('done');
  setTimeout(() => {
    btn.innerHTML = ICON.download;
    btn.classList.remove('done');
  }, 1200);
  toast(tr('export.ok', { name }));
}

// ---------- events ----------
function stepAtCanvas(clientX) {
  const x = clientX - canvas.getBoundingClientRect().left;
  return clamp(Math.floor((x - S.L.g.gutter) / S.L.SW) + 1, 1, S.model.N);
}

function endDrag() {
  if (!drag) return;
  justDragged = !!drag.moved;
  drag = null;
  syncStepURL();
  appEl.classList.remove('dragging', 'resizing', 'scrubbing');
  hidePreview();
  setTimeout(() => {
    justDragged = false;
  }, 0);
}

function bindEvents() {
  const lib = $('library');
  // Build the menu on demand in every view, including direct links to a graph.
  lib.addEventListener('beforetoggle', e => {
    if (e.newState === 'open' && S.model) refreshLibrary();
  });
  lib.addEventListener('toggle', e => {
    if (e.newState === 'open') {
      const active = lib.querySelector('#trialList [aria-current=true]');
      active?.scrollIntoView({block:'nearest'});
    }
  });
  lib.addEventListener('click', e => {
    if (e.target.closest('button:not(:disabled)')) lib.hidePopover?.();
  },true);
  if (lib.showPopover) {
    const closeBubble = event => {
      const tip = document.querySelector('.bubble:popover-open');
      if (tip && (event.type === 'resize' || !tip.contains(event.target))) tip.hidePopover();
    };
    window.addEventListener('resize',closeBubble);
    document.addEventListener('scroll',closeBubble,{capture:true,passive:true});
  } else {
    lib.hidden = true;
    $('libraryBtn').onclick = () => {
      if (lib.hidden && S.model) refreshLibrary();
      lib.hidden = !lib.hidden;
    };
    document.addEventListener('click',e => {
      if (!e.target.closest('#libraryBtn') && !e.target.closest('#library .explanation')) lib.hidden = true;
    });
  }
  $('taskBtn').addEventListener('click', (e) => openPop($('taskPop'), e.currentTarget, buildTaskPop));
  $('tgtBtn').addEventListener('click', (e) => {
    if (S.model && S.model.targets.length) openPop($('tgtPop'), e.currentTarget, (pop) => buildTgtPop(pop, null));
  });
  $('runBtn').addEventListener('click', (e) => openRunPop(e.currentTarget));
  $('helpBtn').addEventListener('click', (e) => openPop($('helpPop'), e.currentTarget, buildHelpPop, 'right'));
  $('exportBtn').addEventListener('click', exportSVG);
  $('tourNext').addEventListener('click', () => stepTour(1));
  $('tourPrev').addEventListener('click', () => stepTour(-1));
  $('tourSkip').addEventListener('click', () => endTour());
  scroller.addEventListener('scroll', () => tour && placeTour(), { passive: true });
  dagView.addEventListener('scroll', () => tour && placeTour(), { passive: true });
  document.querySelectorAll('#langSeg button').forEach((b) =>
    b.addEventListener('click', () => {
      setLang(b.dataset.lang);
      localStorage.setItem('carom.lang', getLang());
      applyStaticText();
      closePops();
      if (S.model) {
        render();
        if (S.sel) renderDrawer();
      } else if (S.tasks.length) showState('index');
      else if ($('stateMsg').dataset.state === 'empty') showState('empty');
    }),
  );
  playBtn.addEventListener('click', () => togglePlay());
  $('fullReplay').addEventListener('click', () => setReplayMode(false));
  $('detailReplay').addEventListener('click', () => setReplayMode(true));

  document.querySelectorAll('#viewSeg button').forEach((b) =>
    b.addEventListener('click', () => setView(b.dataset.view)),
  );
  $('dagFit').addEventListener('click', () => fitDag());
  for (const [id, full] of [['briefDag', false], ['fullDag', true]]) {
    $(id).addEventListener('click', () => {
      if (S.dag.full === full) return;
      closeDrawer();
      S.dag.full = full;
      renderDag();
    });
  }
  $('dagZoom').addEventListener('click', () => openDagAtDefault());
  $('dagIn').addEventListener('click', () => zoomDag(1.25));
  $('dagOut').addEventListener('click', () => zoomDag(0.8));
  // The wheel scrolls, as it does anywhere else; zooming is the buttons, or the wheel
  // with the platform's zoom modifier held.
  dagView.addEventListener('wheel', (e) => {
    if (!S.dag.L) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomDag(e.deltaY < 0 ? 1.08 : 0.93);
      return;
    }
    // These graphs are wide and short. When there is nothing left to scroll downwards, a
    // plain wheel would do nothing at all, so send it sideways instead.
    const spareY = dagView.scrollHeight > dagView.clientHeight + 1;
    const spareX = dagView.scrollWidth > dagView.clientWidth + 1;
    if (!spareY && spareX && e.deltaY && !e.deltaX) {
      e.preventDefault();
      dagView.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  dagView.addEventListener('pointermove', (e) => {
    const g = e.target.closest && e.target.closest('.dnode');
    dagCanvas.querySelectorAll('.dnode.hot').forEach((x) => x.classList.remove('hot'));
    if (g) g.classList.add('hot');
  });
  dagView.addEventListener('click', (e) => {
    const g = e.target.closest && e.target.closest('.dnode');
    if (g) openDrawer(g.dataset.id);
    else if (S.sel) closeDrawer();
  });
  // Clicking a node, or being sent to one, moves the Tab stop there too, so that leaving
  // the graph and coming back puts the keyboard where it was rather than at the AND point.
  dagView.addEventListener('focusin', (e) => {
    const g = e.target.closest && e.target.closest('.dnode');
    if (g && g.dataset.id !== S.dag.focus) setDagTabStop(g.dataset.id);
  });
  const DAG_KEYS = {
    ArrowRight: 'right',
    ArrowLeft: 'left',
    ArrowDown: 'down',
    ArrowUp: 'up',
    Home: 'first',
    End: 'last',
  };

  // The same two for the step view. What takes the keyboard there is a block, a bar, the
  // composition point or a marker above the axis — all of them carry the key they are filed
  // under, which is what the walk works in.
  const STEP_FOCUSABLE = '.node, .bar, .junction, .hazard';
  canvas.addEventListener('focusin', (e) => {
    const b = e.target.closest && e.target.closest(STEP_FOCUSABLE);
    if (b && b.dataset.key && b.dataset.key !== S.stepFocus) setStepTabStop(b.dataset.key);
  });
  canvas.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest(STEP_FOCUSABLE);
    if (!b) return;
    const dir = DAG_KEYS[e.key];
    // Enter and space belong to the block itself — a marker is a real button and opens its
    // list natively, a block has its own handler — so they are not touched here.
    if (!dir || e.metaKey || e.ctrlKey || e.altKey) return;
    // Without both of these the page-wide handler reads left and right as the step cursor
    // and the drawing slides out from under the keyboard.
    e.preventDefault();
    e.stopPropagation();
    moveStepFocus(dir);
  });
  dagView.addEventListener('keydown', (e) => {
    const g = e.target.closest && e.target.closest('.dnode');
    if (!g) return;
    if (e.key === 'Enter' || e.key === ' ') {
      // Same as a press on the box itself; kept here because the pressed thing is a shape
      // inside the SVG, not a control of its own.
      e.preventDefault();
      e.stopPropagation();
      openDrawer(g.dataset.id);
      return;
    }
    const dir = DAG_KEYS[e.key];
    // A modifier means the browser's own thing — Home with ⌘ scrolls the page.
    if (!dir || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    moveDagFocus(dir);
  });

  lens.addEventListener('pointerdown', (e) => {
    if (e.target !== lens || !S.L) return;
    stopPlayback();
    drag = { mode: 'lens', x0: e.clientX, t0: S.t, moved: false };
    lens.setPointerCapture(e.pointerId);
    appEl.classList.add('dragging');
  });
  lens.addEventListener('pointermove', (e) => {
    if (!drag || drag.mode !== 'lens') return;
    const s = clamp(drag.t0 + Math.round((e.clientX - drag.x0) / S.L.SW), 1, S.model.N);
    if (s !== S.t) {
      drag.moved = true;
      S.t = s;
      update();
    }
  });
  grip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (!S.L) return;
    stopPlayback();
    drag = { mode: 'grip', moved: false };
    grip.setPointerCapture(e.pointerId);
    appEl.classList.add('resizing');
  });
  grip.addEventListener('pointermove', (e) => {
    if (!drag || drag.mode !== 'grip') return;
    const w = clamp(S.t - stepAtCanvas(e.clientX), 0, 30);
    if (w !== S.W) {
      drag.moved = true;
      S.W = w;
      drawTicks(S.L, curTarget());
      renderTop();
      if (S.sel) renderDrawer();
      update();
    }
  });
  track.addEventListener('pointerdown', (e) => {
    if (!S.L) return;
    stopPlayback();
    drag = { mode: 'track', moved: true };
    track.setPointerCapture(e.pointerId);
    appEl.classList.add('scrubbing');
    const s = stepAtTrack(e.clientX);
    if (s !== S.t) {
      S.t = s;
      update();
    }
    showPreview(s, e.clientX);
  });
  track.addEventListener('pointermove', (e) => {
    if (!S.L) return;
    const s = stepAtTrack(e.clientX);
    if (drag && drag.mode === 'track' && s !== S.t) {
      S.t = s;
      update();
    }
    showPreview(s, e.clientX);
  });
  track.addEventListener('pointerleave', () => {
    if (!drag) hidePreview();
  });
  for (const el of [lens, grip, track]) {
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }

  stage.addEventListener('click', (e) => {
    if (justDragged) return;
    if (e.target.closest('#scene, #replayStory, .node, .bar, .junction, .hazard, .drawer, .tlrow, .dnode, .dagtools, .recovery, .explanation')) return;
    closePops();
    if (S.sel) closeDrawer();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!popOpen) return;
    if (e.target.closest('.pop, #taskBtn, #tgtBtn, #runBtn, #helpBtn, .hazard')) return;
    closePops();
  });
  document.addEventListener('keydown', (e) => {
    if (lib.showPopover && document.querySelector(':popover-open')) return;
    if (!lib.showPopover && e.key === 'Escape') lib.hidden = true;
    if (e.target.closest && e.target.closest('input, textarea')) {
      if (e.key === 'Escape') closePops();
      return;
    }
    if ($('proof').open || $('lightbox').open) return;
    if (popOpen && e.key !== 'Escape') return;
    if (!S.model) {
      if (e.key === 'Escape') closePops();
      return;
    }
    const k = e.key;
    if (tour) {
      // Enter and space belong to whichever card button holds the keyboard. Claiming them
      // here made "Previous" and "Skip" move forward when either of them was focused.
      const onCardBtn = e.target.closest && e.target.closest('.tour-card button');
      if (k === 'Escape') endTour();
      else if ((k === 'Enter' || k === ' ') && onCardBtn) return;
      else if (k === 'ArrowRight' || k === 'Enter' || k === ' ') stepTour(1);
      else if (k === 'ArrowLeft') stepTour(-1);
      else return;
      e.preventDefault();
      return;
    }
    if (S.view === 'scene') {
      if (k === 'Escape') {
        if ($('lightbox').classList.contains('on')) closeLightbox();
        else closePops();
      }
      return;
    }
    // The dependency view has no step cursor; it keeps Escape, the digits and zooming.
    if (S.view === 'dag') {
      if (k === 'Escape') {
        if (popOpen) closePops();
        else if (S.sel) closeDrawer();
      } else if (!S.dag.full) return;
      else if (k === '+' || k === '=') zoomDag(1.25);
      else if (k === '-' || k === '_') zoomDag(0.8);
      else if (k === '0' && !e.metaKey && !e.ctrlKey && !e.altKey) selectTarget(-1);
      else if (/^[1-9]$/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const i = Number(k) - 1;
        if (i < S.model.targets.length) selectTarget(i);
      } else if (k === 'f' || k === 'F') fitDag();
      else return;
      e.preventDefault();
      return;
    }
    if (k === 'ArrowRight' || k === 'ArrowLeft') {
      stopPlayback();
      S.t = clamp(S.t + (k === 'ArrowRight' ? 1 : -1), 1, S.model.N);
      update();
      e.preventDefault();
    } else if (k === ' ') {
      if (e.target.closest && e.target.closest('button')) return;
      togglePlay();
      e.preventDefault();
    } else if (k === 'Enter') {
      if (e.target.closest && e.target.closest('button')) return;
      openDrawer('step');
      e.preventDefault();
    } else if (k === 'Home' || k === 'End') {
      stopPlayback();
      S.t = k === 'Home' ? 1 : S.model.N;
      update();
      e.preventDefault();
    } else if (k === 'Escape') {
      if ($('lightbox').classList.contains('on')) closeLightbox();
      else if (popOpen) closePops();
      else if (S.sel) closeDrawer();
    } else if (/^[0-9]$/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = Number(k) - 1;
      if (i < 0) selectTarget(-1);
      else if (i < S.model.targets.length) selectTarget(i);
    }
  });

  let rt = 0;
  window.addEventListener('resize', () => {
    closePops();
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (S.view !== 'scene') render();
      placeTour();
    }, 120);
  });

  $('lightbox').addEventListener('click', closeLightbox);
  $('lightbox').addEventListener('cancel', closeLightbox);
}

boot();
