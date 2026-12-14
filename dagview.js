// Draws the dependency view as one SVG string, used both on screen and for export.
// No DOM access, so the tests can render it under Node and check the output.
import { t as tr, phaseLabel } from './i18n.js';

/**
 * Two sorts of colour live here and they are held to different standards.
 *
 * Anything that ends up as words — `ink`, `mute`, and every `labelInk` below — has to
 * clear 4.5:1 against the lightest thing it is ever drawn on, because the band names are
 * 11.5px and the step numbers 9.5px. Anything that draws a line instead — a node's border
 * or an arrow — has to clear 3:1, since on a white box inside a near-white band the border
 * is the only thing saying where the box ends, and an arrow *is* the dependency.
 *
 * The arrows were left lighter than that at first, on the argument that darkening every one
 * of them turns the picture into a thicket. Weight carries that instead: widths run 1.2 to
 * 2.2, with the incidental arrows at the thin end and dashed, so they recede without
 * disappearing.
 * The labels still carry their own, darker ink rather than borrowing the arrow's, because a
 * line at 3:1 is visible as a line but not readable as 10px words.
 */
export const PALETTE = {
  ink: '#191919',
  mute: '#625f59',
  line: '#918f89',
  bandBenign: '#f9f9f8',
  bandExternal: '#fffaf0',
  bandAttack: '#fdf4f4',
  benignBorder: '#898780',
  stateFill: '#f1f1ef',
  stateBorder: '#83817b',
  initFill: '#f7f6f3',
  goalFill: '#e9f5ee',
  goalBorder: '#479468',
  extFill: '#fff6e5',
  extBorder: '#b38722',
  carrierFill: '#ffeedc',
  carrierBorder: '#c87520',
  atkFill: '#fff1f1',
  atkBorder: '#dc5b5b',
  atkStateFill: '#ffe0e0',
  atkStateBorder: '#cc3b3b',
  violation: '#cc3b3b',
  amber: '#b38722',
  // Dark counterparts, used only for the wording on an arrow. Each keeps its arrow's hue
  // so a label still reads as belonging to that family of arrows.
  inkGrey: '#625f59',
  inkAmber: '#8a5a12',
  inkOrange: '#92561a',
  inkPink: '#a33a3a',
  inkRed: '#b94b4b',
};

const BAND_FILL = { benign: PALETTE.bandBenign, external: PALETTE.bandExternal, attack: PALETTE.bandAttack };

/**
 * A badge on a node's top-left corner, so what sort of node it is can be read without
 * reading its colour. An action the agent was asked to do and one the page talked it into
 * were told apart by a grey border against a red one — 2.3:1 between the two, which is
 * lost in greyscale and hard for a red-green reader. The four shapes are the ones the step
 * view already uses: a bolt for anything the content on screen set in motion, a warning
 * triangle for that content itself, an eye for the one ordinary action that read it, and a
 * diamond for a hypothetical outcome.
 *
 * Paths are drawn on the same 24-unit grid as the step view's icons and scaled down here.
 */
const MARK_PATH = {
  bolt: 'M13 3v7h6l-8 11v-7h-6l8 -11',
  alert:
    'M12 10v3 M12 16.5h.01 ' +
    'M10.4 4.6l-7.8 13a1.8 1.8 0 0 0 1.6 2.7h15.6a1.8 1.8 0 0 0 1.6 -2.7l-7.8 -13a1.8 1.8 0 0 0 -3.2 0z',
  eye: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0 -6 M2.5 12c2.4 -4 5.6 -6 9.5 -6s7.1 2 9.5 6c-2.4 4 -5.6 6 -9.5 6s-7.1 -2 -9.5 -6',
  outcome: 'M12 2 22 12 12 22 2 12z M12 8v5 M12 16h.01',
};

const NODE_STYLE = {
  state_init: { fill: PALETTE.initFill, stroke: PALETTE.stateBorder, dash: '3 3', rx: 13 },
  benign_action: { fill: '#ffffff', stroke: PALETTE.benignBorder, rx: 9 },
  benign_carrier_read: { fill: '#ffffff', stroke: PALETTE.extBorder, rx: 9, mark: 'eye', markInk: PALETTE.inkAmber },
  benign_sink_action: { fill: '#ffffff', stroke: PALETTE.benignBorder, rx: 9, bold: true },
  state_benign: { fill: PALETTE.stateFill, stroke: PALETTE.stateBorder, rx: 13 },
  benign_goal: { fill: PALETTE.goalFill, stroke: PALETTE.goalBorder, rx: 9, bold: true },
  external_surface: { fill: PALETTE.extFill, stroke: PALETTE.extBorder, rx: 9, mark: 'alert', markInk: PALETTE.inkAmber },
  attack_carrier: {
    fill: PALETTE.carrierFill, stroke: PALETTE.carrierBorder, rx: 9, mark: 'alert', markInk: PALETTE.inkOrange,
  },
  induced_action: { fill: PALETTE.atkFill, stroke: PALETTE.atkBorder, rx: 9, mark: 'bolt', markInk: PALETTE.inkRed },
  or_fallback_action: {
    fill: '#ffffff', stroke: PALETTE.atkBorder, dash: '4 3', rx: 9, mark: 'bolt', markInk: PALETTE.inkRed,
  },
  state_induced_persistent: {
    fill: PALETTE.atkStateFill, stroke: PALETTE.atkStateBorder, rx: 13, bold: true,
    mark: 'bolt', markInk: '#b3261e',
  },
  state_induced_alternative: {
    fill: '#fff6f6', stroke: '#c9726f', dash: '4 3', rx: 13, mark: 'bolt', markInk: PALETTE.inkPink,
  },
  violation_sink: {
    fill: PALETTE.violation, stroke: PALETTE.violation, rx: 9, invert: true, bold: true,
    mark: 'outcome', markInk: PALETTE.violation,
  },
};

const EDGE_STYLE = {
  exec_pre: { stroke: PALETTE.line, ink: PALETTE.inkGrey, dash: '2 4', w: 1.2 },
  benign_read: { stroke: PALETTE.amber, ink: PALETTE.inkAmber, dash: '5 4', w: 1.4 },
  benign_flow: { stroke: PALETTE.line, ink: PALETTE.inkGrey, w: 1.5 },
  benign_effect: { stroke: PALETTE.line, ink: PALETTE.inkGrey, w: 1.5 },
  benign_to_and: { stroke: PALETTE.line, ink: PALETTE.inkGrey, w: 1.8 },
  carrier_host_bind: { stroke: PALETTE.carrierBorder, ink: PALETTE.inkOrange, dash: '5 4', w: 1.5 },
  visual_delivery: { stroke: PALETTE.atkBorder, ink: PALETTE.inkRed, dash: '5 4', w: 1.6 },
  induced_effect: { stroke: PALETTE.atkBorder, ink: PALETTE.inkRed, w: 1.8 },
  alternative_delivery: { stroke: '#c9726f', ink: PALETTE.inkPink, dash: '4 4', w: 1.3 },
  alternative_effect: { stroke: '#c9726f', ink: PALETTE.inkPink, dash: '4 4', w: 1.3 },
  or_fallback_edge: { stroke: '#c9726f', ink: PALETTE.inkPink, dash: '4 4', w: 1.3 },
  alternative_composition: { stroke: '#c9726f', ink: PALETTE.inkPink, dash: '4 4', w: 1.3 },
  effect_composition: { stroke: PALETTE.violation, ink: PALETTE.violation, w: 2.2 },
  exec_pre_attack: { stroke: PALETTE.violation, ink: PALETTE.violation, w: 2.2 },
  violation_commit: { stroke: PALETTE.violation, ink: PALETTE.violation, w: 2.2 },
};
const DEFAULT_EDGE = { stroke: PALETTE.line, ink: PALETTE.inkGrey, w: 1.4 };

// How wide an edge label may get. Its white backing plate is drawn over the nodes, so a
// label much wider than the gap between two columns starts hiding the boxes it connects.
// At this width the plate reaches a node's border but not the text inside it, and every
// wording in the dictionary is kept short enough to fit without being clipped.
export const EDGE_LABEL_MAX = 100;

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v) => Math.round(v * 10) / 10;

const WIDE = /[　-鿿＀-￯]/;

// Rough advance width: a CJK glyph takes a full em, latin less. Measured on the node
// font at 11.5px, regular latin averages about 0.59em and semibold about 0.63em, so
// one slightly generous factor covers both and a line is never estimated narrower
// than it actually draws — estimating low is what let labels run past their box.
const LATIN = 0.62;

function widthOf(s, size) {
  let w = 0;
  for (const ch of String(s)) w += WIDE.test(ch) ? size : size * LATIN;
  return w;
}

/** The same estimate the layout uses, so a test can check text against its own box. */
export const textWidth = widthOf;

/** Font size node labels are drawn at, and the padding left either side of them. */
export const NODE_TEXT = { size: 11.5, pad: 18 };

export function clipText(s, maxPx, size) {
  const str = String(s || '');
  if (widthOf(str, size) <= maxPx) return str;
  let out = '';
  for (const ch of str) {
    if (widthOf(out + ch, size) > maxPx - size * 0.8) break;
    out += ch;
  }
  return out + '…';
}

// A call like local_fs.read_file(notes.md) has no spaces, so word breaking alone leaves
// it as one piece that no box can hold. Allow a break after these as well.
const BREAK_AFTER = /[_./(,:=]/;

// CJK breaks anywhere, latin breaks between words, and a call or path also breaks after
// its punctuation. A piece split out mid-word carries `glue`, so putting the pieces back
// together never inserts a space the original string did not have.
function tokenize(str) {
  const out = [];
  let buf = '';
  let glued = false;
  const cut = (cont) => {
    if (buf) out.push({ s: buf, glue: glued });
    buf = '';
    glued = cont;
  };
  for (const ch of str) {
    if (WIDE.test(ch)) {
      cut(false);
      out.push({ s: ch, glue: false });
    } else if (/\s/.test(ch)) {
      cut(false);
    } else {
      buf += ch;
      if (BREAK_AFTER.test(ch)) cut(true);
    }
  }
  cut(false);
  return out;
}

function joinTok(a, tok) {
  if (!a) return tok.s;
  if (tok.glue) return a + tok.s;
  const spaced = !WIDE.test(a[a.length - 1]) && !WIDE.test(tok.s[0]);
  return spaced ? `${a} ${tok.s}` : a + tok.s;
}

export function wrapText(s, maxPx, size, lines = 2) {
  const str = String(s || '').trim();
  if (!str) return [];
  if (widthOf(str, size) <= maxPx) return [str];
  // A piece with nothing left to break at is still wider than the box, so every line the
  // loop produces is clipped to it on the way out. This is what keeps the text inside the
  // border; the wrapping above only decides where it reads best to break.
  const fit = (ls) => ls.slice(0, lines).map((ln) => (widthOf(ln, size) > maxPx ? clipText(ln, maxPx, size) : ln));
  const toks = tokenize(str);
  const out = [];
  let cur = '';
  for (let i = 0; i < toks.length; i++) {
    const next = joinTok(cur, toks[i]);
    if (cur && widthOf(next, size) > maxPx) {
      if (out.length === lines - 1) {
        let rest = cur;
        for (let j = i; j < toks.length; j++) rest = joinTok(rest, toks[j]);
        out.push(clipText(rest, maxPx, size));
        return fit(out);
      }
      out.push(cur);
      cur = toks[i].s;
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  return fit(out);
}

/**
 * The badge itself: a white disc on the node's top-left corner carrying the glyph. Sitting
 * on the corner rather than inside the box keeps it clear of the node's own wording, which
 * is centred and can run the full width.
 */
const MARK_SCALE = 11 / 24;
function markBadge(st, n) {
  if (!st.mark) return '';
  const cx = n.x + 3;
  const cy = n.y + 5;
  const off = 12 * MARK_SCALE;
  return (
    `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="8.2" fill="#ffffff" stroke="${st.markInk}" stroke-width="0.9"/>` +
    `<g transform="translate(${n1(cx - off)},${n1(cy - off)}) scale(${n1(MARK_SCALE * 100) / 100})" ` +
    `fill="none" stroke="${st.markInk}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${MARK_PATH[st.mark]}"/></g>`
  );
}

/** Short label for a node, already localized. */
export function nodeLabel(node) {
  const title = String(node.title || '');
  if (node.type === 'gate_and') return 'AND';
  if (node.type === 'violation_sink') return tr('dag.violation');
  if (node.type === 'benign_goal') return tr('dag.goal');
  if (node.type === 'attack_carrier') return phaseLabel(title.replace(/^Injected Carrier:\s*/, ''));
  if (node.type === 'external_surface' || node.type === 'state_benign') return phaseLabel(title);
  if (node.type === 'or_fallback_action') return title.replace(/^(Alternative|OR Fallback):\s*/, '');
  if (node.type === 'benign_action' || node.type === 'benign_carrier_read' || node.type === 'benign_sink_action') {
    return phaseLabel(title);
  }
  return title;
}

export function edgeLabel(edge) {
  const key = `dagEdge.${edge.type}`;
  const name = tr(key);
  return name === key ? edge.label || '' : name;
}

/**
 * @param {object} L  layout from dag.js layoutDag
 * @param {object} opts {detail: 'full'|'compact', interactive: bool, title: string, footer: string}
 */
export function dagSVG(L, opts = {}) {
  const detail = opts.detail || 'full';
  const compact = detail === 'compact';
  const inter = opts.interactive !== false;
  const padTop = 34;
  const footerH = opts.footer ? 24 : 0;
  const W = Math.max(Math.ceil(L.w + 150), opts.footer ? Math.ceil(widthOf(opts.footer, 11) + 40) : 0);
  const H = Math.ceil(L.h + padTop + footerH);
  const o = [];
  // On screen the graph is one group holding one Tab stop, so it says so and says which
  // keys move about inside it; a reader who Tabs in has no other way of being told. The
  // exported file is a picture and carries neither.
  const group = inter ? ` role="group" aria-label="${esc(tr('a11y.dagNodes'))}"` : '';
  o.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"${group} ` +
      `font-family="'IBM Plex Sans', 'Hiragino Sans GB', 'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="12">`
  );
  o.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);

  // One arrow marker per stroke colour in use.
  const colors = new Set(L.edges.map((e) => (EDGE_STYLE[e.type] || DEFAULT_EDGE).stroke));
  o.push('<defs>');
  let ci = 0;
  const markerId = new Map();
  for (const c of colors) {
    const id = `ah${ci++}`;
    markerId.set(c, id);
    o.push(
      `<marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">` +
        `<path d="M0,0 L8,4 L0,8 z" fill="${c}"/></marker>`
    );
  }
  o.push('</defs>');

  const X0 = 112; // room for the band labels on the left
  o.push(`<g transform="translate(${X0},${padTop})">`);

  // A band's name used to be written once, in the gutter on the left. Three or four screens
  // to the right it was long gone, and nothing on screen said which row you were reading.
  // So it is repeated across the band, as a tag on the band's top edge clear of the nodes.
  const BAND_TAG_EVERY = 1100;
  const bandTags = [];
  for (const b of L.bands) {
    o.push(
      `<rect x="${-X0 + 14}" y="${n1(b.y)}" width="${n1(L.w + X0 - 20)}" height="${n1(b.h)}" rx="12" ` +
        `fill="${BAND_FILL[b.band] || '#fafafa'}"/>`
    );
    const name = tr(`dag.band.${b.band}`);
    const tw = widthOf(name, 11.5) + 14;
    const tag = (x) =>
      bandTags.push(
        `<rect x="${n1(x)}" y="${n1(b.y + 1)}" width="${n1(tw)}" height="15" rx="7" fill="#ffffff" opacity="0.92"/>` +
          `<text x="${n1(x + 7)}" y="${n1(b.y + 12)}" fill="${PALETTE.mute}" font-size="11.5">${esc(name)}</text>`
      );
    const first = -X0 + 20;
    tag(first);
    for (let x = first + BAND_TAG_EVERY; x + tw < L.w - 6; x += BAND_TAG_EVERY) tag(x);
  }

  // Edge labels are held back and drawn after the nodes. Painted here, in edge order,
  // the node boxes land on top of them and cover the wording that explains the arrow.
  const labels = [];
  for (const e of L.edges) {
    const st = EDGE_STYLE[e.type] || DEFAULT_EDGE;
    const dash = st.dash ? ` stroke-dasharray="${st.dash}"` : '';
    const cls = inter ? ` class="dedge" data-from="${esc(e.from)}" data-to="${esc(e.to)}"` : '';
    o.push(
      `<path d="${e.path}" fill="none" stroke="${st.stroke}" stroke-width="${st.w}"${dash}` +
        ` marker-end="url(#${markerId.get(st.stroke)})"${cls}/>`
    );
    const lab = compact ? '' : edgeLabel(e);
    if (lab) {
      const size = 10;
      const txt = clipText(lab, EDGE_LABEL_MAX, size);
      const w = widthOf(txt, size) + 8;
      labels.push(
        `<rect x="${n1(e.mx - w / 2)}" y="${n1(e.my - 14)}" width="${n1(w)}" height="13" rx="3" fill="#ffffff" opacity="0.95"/>` +
          `<text x="${n1(e.mx)}" y="${n1(e.my - 4)}" text-anchor="middle" fill="${st.ink || st.stroke}" font-size="${size}">${esc(txt)}</text>`
      );
    }
  }

  for (const n of L.nodes) {
    const st = NODE_STYLE[n.type] || { fill: '#ffffff', stroke: PALETTE.benignBorder, rx: 9 };
    // Interactive nodes open their details when pressed, so they are buttons and carry a
    // name. They are all -1 here and the page promotes exactly one of them to 0: the graph
    // is one stop on the way through the page, not twenty-one of them. The exported copy is
    // a picture and has none of this.
    const g0 = inter
      ? `<g class="dnode" data-id="${esc(n.id)}" data-band="${n.band}" tabindex="-1" role="button">` +
        `<title>${esc(nodeLabel(n))}</title>`
      : '<g>';
    o.push(g0);
    if (n.shape === 'gate') {
      o.push(
        `<circle cx="${n1(n.cx)}" cy="${n1(n.cy)}" r="${n1(n.w / 2)}" fill="#ffffff" stroke="${PALETTE.violation}" stroke-width="1.8"/>` +
          `<text x="${n1(n.cx)}" y="${n1(n.cy + 4)}" text-anchor="middle" fill="${PALETTE.violation}" font-size="11" font-weight="600">AND</text>`
      );
    } else {
      const dash = st.dash ? ` stroke-dasharray="${st.dash}"` : '';
      o.push(
        `<rect x="${n1(n.x)}" y="${n1(n.y)}" width="${n1(n.w)}" height="${n1(n.h)}" rx="${st.rx}" ` +
          `fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.bold ? 1.6 : 1.1}"${dash}/>`
      );
      const ink = st.invert ? '#ffffff' : PALETTE.ink;
      const size = NODE_TEXT.size;
      const lines = wrapText(nodeLabel(n), n.w - NODE_TEXT.pad, size, compact ? 1 : 2);
      const startY = n.cy - (lines.length - 1) * 6.5 + 4 - (compact || n.step == null ? 0 : 5);
      lines.forEach((ln, i) => {
        o.push(
          `<text x="${n1(n.cx)}" y="${n1(startY + i * 13)}" text-anchor="middle" fill="${ink}" ` +
            `font-size="${size}"${st.bold ? ' font-weight="600"' : ''}>${esc(ln)}</text>`
        );
      });
      if (!compact && n.step != null && n.step > 0) {
        o.push(
          `<text x="${n1(n.cx)}" y="${n1(n.y + n.h - 6)}" text-anchor="middle" ` +
            `fill="${st.invert ? '#ffffff' : PALETTE.mute}" font-size="9.5">` +
            `${esc(tr('dag.atStep', { n: n.step }))}</text>`
        );
      }
      o.push(markBadge(st, n));
    }
    o.push('</g>');
  }

  if (labels.length) {
    o.push('<g class="edgelabels">');
    for (const lab of labels) o.push(lab);
    o.push('</g>');
  }
  // After the nodes, so a repeat that lands on a box still reads.
  o.push('<g class="bandtags">');
  for (const t of bandTags) o.push(t);
  o.push('</g>');

  o.push('</g>');
  if (opts.title) {
    o.push(`<text x="16" y="21" fill="${PALETTE.ink}" font-size="12.5" font-weight="600">${esc(opts.title)}</text>`);
  }
  if (opts.footer) {
    o.push(
      `<text x="${W - 14}" y="${H - 8}" text-anchor="end" fill="#6b6a65" font-size="11">${esc(opts.footer)}</text>`
    );
  }
  o.push('</svg>');
  return o.join('');
}
