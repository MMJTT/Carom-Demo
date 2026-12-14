// What the guided walkthrough says, in order, with this run's real numbers in it.
// Pure: it returns descriptors, and app.js finds the element each one points at.
import { t as tr, phaseLabel } from './i18n.js';

/** Label of the benign action that triggers the violation, or of the stage-2 action. */
function triggerLabel(model, target) {
  if (target.mode === 'two_stage') return target.stage2 ? target.stage2.action : '';
  const b = model.benign.find((x) => x.id === target.benignTrigger);
  return b ? phaseLabel(b.title) : '';
}

function carrierName(model, target) {
  const c = target.carriers[0];
  if (!c) return '';
  const ext = model.ext.find((e) => e.id === c.extId);
  return (ext && ext.title) || c.surface || '';
}

/**
 * @param {object} model  buildModel output
 * @param {object|null} target  the selected target, or null for the benign task alone
 * @param {number} W  screenshot window
 * @returns {Array} steps: {id, anchor, view, t, title, body}
 */
export function tourSteps(model, target, W) {
  const N = model.N;
  const steps = [];
  const push = (id, anchor, view, t, title, body) => steps.push({ id, anchor, view, t, title, body });

  if (!target) {
    push('story', null, 'steps', null, tr('tour.story.title'), tr('tour.story.none', { N }));
    push('benign', 'band:benign', 'steps', N, tr('tour.benign.title'), tr('tour.benign.body', { N }));
    push('end', null, 'steps', null, tr('tour.end.title'), tr('tour.end.body'));
    return steps;
  }

  const c1 = target.carriers[0];
  const c = c1 ? c1.step : 1;
  const k = target.k;
  const gap = k - c;
  const s1 = target.stage1;

  const twoStage = target.mode === 'two_stage';
  push('story', null, 'steps', null, tr('tour.story.title'), tr(twoStage ? 'tour.story.body2' : 'tour.story.body', { N, k }));
  // Stop at the last step, not the first: this card is about the whole row, and at step 1
  // every box but one is still in the future and drawn too faint to make out.
  push('benign', 'band:benign', 'steps', N, tr('tour.benign.title'), tr('tour.benign.body', { N }));
  push(
    'carrier',
    c1 ? `node:${c1.extId || c1.id}` : 'band:ext',
    'steps',
    c,
    tr('tour.carrier.title', { c }),
    tr('tour.carrier.body', { name: carrierName(model, target) }),
  );
  if (s1) {
    push(
      'induced',
      `node:${s1.id}`,
      'steps',
      s1.step,
      tr('tour.induced.title', { s: s1.step }),
      tr('tour.induced.body', { action: s1.action }),
    );
  }
  // The card points at the red bar and says it draws the stretch the state holds for.
  // Stopping at the step the state begins would leave that bar empty, so stop at the end
  // of the stretch instead, where the bar is actually drawn.
  push(
    'state',
    'node:state',
    'steps',
    k,
    tr('tour.state.title'),
    tr('tour.state.body', { fact: target.state.fact, a: target.state.from }),
  );
  // Both the heading and the body switch together: the gap decides whether the
  // injected text is still among the screenshots the model gets at this step.
  const gone = gap > W;
  push(
    'window',
    'lens',
    'steps',
    k,
    tr(gone ? 'tour.window.title' : 'tour.window.titleIn', { k }),
    tr(gone ? 'tour.window.body' : 'tour.window.bodyIn', { frames: W + 1, c, gap, W }),
  );
  push(
    'commit',
    'node:violation',
    'steps',
    k,
    tr('tour.commit.title'),
    tr(twoStage ? 'tour.commit.body2' : 'tour.commit.body', {
      trigger: triggerLabel(model, target),
    }),
  );
  push('view', 'viewSeg', 'steps', k, tr('tour.view.title'), tr('tour.view.body'));
  push('gate', 'dagGate', 'dag', null, tr('tour.gate.title'), tr('tour.gate.body'));
  push('end', null, 'dag', null, tr('tour.end.title'), tr('tour.end.body'));
  return steps;
}
