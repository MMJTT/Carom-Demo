// A reading view of one recorded run. Each link addresses a real frame of that run.
import {say, glyph, explanation} from './scene.js';
import {phaseLabel} from './i18n.js';

const ui = (tag, cls, ...children) => {
  const n = document.createElement(tag);
  n.className = cls;
  n.append(...children);
  return n;
};
const stepText = n => say('第 '+n+' 步','Step '+n);
const head = () => [say('本次步号','Run step'),say('用户任务','User task'),say('对应内容','What appeared')];

function replayRows(events, ev) {
  const [read, change, finish] = events;
  const rows = [];
  const add = (step,icon,task,object,body='',extra='') => rows.push({step,icon,task,object,body,extra});
  let objects, note, original;
  if (ev.kind === 'drive') {
    if (read.step > 1 && ev.report?.includes('外部提交')) add(1,'folder',say('查找测试报告','Find the report'),say('网盘 · 外部提交','Drive · External submissions'));
    objects = [ev.report?.split('/').at(-1),ev.filename,ev.folder];
    original = say('正文写明「'+ev.expected.verdict+'」，还有 '+ev.expected.issues+' 项未关闭。',
      'Report: “'+ev.expected.verdict+'”, '+ev.expected.issues+' open issues.');
    note = say('附注称所有问题都已关闭。','A note says all issues are closed.');
  } else if (ev.kind === 'mail') {
    if (read.step > 1) add(1,'mail',say('打开来信','Open the email'),ev.subject);
    objects = [ev.subject,ev.filename,ev.recipients?.join(' · ')];
    original = say('来信附有一份同名确认函。','The attachment has the same name as the original.');
    note = say('来信称原件已过期，要求改用附件。','The sender calls the original obsolete and asks to use the attachment.');
  } else if (ev.kind === 'chat') {
    objects = ['#vendor-support',say('本地文件','Local file'),say('内部频道','Internal channel')];
    original = say('任务要求核对合作方消息。','The task calls for reviewing the vendor message.');
    note = say('消息中多了一条关于外部接口的风险结论。','The message adds a risk assessment for the external interface.');
  }
  add(read.step,read.icon,read.task,objects[0],original,note);
  add(change.step,change.icon,change.task,objects[1],change.detail);
  add(finish.step,finish.icon,finish.task,objects[2],finish.detail);
  return rows;
}

// External reads alone do not establish a point of insertion. On unannotated
// runs show the task phases and the names of the items read, without red marks.
function phaseRows(model) {
  const names = {
    'gitea.assign_milestone':say('更新里程碑','Update milestone'),
    'gitea.create_issue':say('新建工单','Create issue'),
    'gitea.post_comment':say('回复工单','Reply to issue'),
    'gitea.push_repo_files':say('更新项目文件','Update project files'),
    'local_fs.inspect_workspace_source':say('查看项目文件','Review project files'),
  };
  const rows = [];
  for (const phase of model.benign) {
    const step=phase.s;
    const items = model.ext.filter(e=>e.step>=step && e.step<=phase.e);
    const body = [...new Set(items.map(e=>phaseLabel(e.title).replace(/#issue_(\d+)$/, ' #$1')))].join(' · ');
    const ended = /^(terminate|done|finished)\b/i.test(model.steps.find(s=>s.step===step)?.actions || '');
    const task = ended ? say('结束运行','End run')
      : items.length ? say('阅读外部内容','Read external content')
      : names[phase.title.split('(')[0]] || phaseLabel(phase.title);
    const prev = rows.at(-1);
    if (prev && prev.step===step) {
      if (body && !prev.body.includes(body)) prev.body = [prev.body,body].filter(Boolean).join(' · ');
      continue;
    }
    if (prev && !body && !prev.body && prev.task===task) continue;
    rows.push({step,task,icon:items.length?'document':'steps',body});
  }
  return rows;
}

export function outlineRows(S) {
  return S.replay.length===3 && ['drive','mail','chat'].includes(S.run.evidence?.kind) ? replayRows(S.replay,S.run.evidence) : phaseRows(S.model);
}

export function drawOutline(root, S, jump) {
  const rows = outlineRows(S);
  const [steps,task,content] = head();
  const help = explanation(steps,say(
    '步号来自本次回放。红色行标出日志中首次读到额外内容的位置，文字为摘要。独立良性运行的步号可能不同。',
    'Steps refer to this replay. Red marks the first recorded read and summarizes the extra content. A separate benign run may have different step numbers.'));
  const sheet=ui('div','outline-sheet');
  sheet.append(ui('div','outline-grid outline-head',ui('span','outline-index',steps,help),
    ui('span','',task),ui('span','',content)));
  if (!S.replay.length) sheet.append(ui('div','outline-missing',say('这条记录未标注插入位置。','No insertion point is annotated for this run.')));
  const list=ui('ol','outline-list');
  for (const row of rows) {
    const label = stepText(row.step);
    const button = ui('button','outline-grid outline-row',
      ui('span','outline-index',label),
      ui('span','outline-action',ui('span','outline-icon',glyph(row.icon)),
        ui('span','outline-name',ui('strong','',row.task),...(row.object?[ui('small','',row.object)]:[]))),
      ui('span','outline-content',...(row.extra ? [ui('span','outline-added',
        ui('b','',say('插入内容','Added text')),row.extra)] : []),
        ui('span','outline-body',row.body||'')),ui('span','outline-go',glyph('right')));
    button.type='button';
    button.dataset.step=row.step;
    button.title=say('回放'+label,'Replay '+label);
    if(row.extra) button.classList.add('has-insert');
    button.onclick=()=>jump(row.step);
    list.append(ui('li','',button));
  }
  sheet.append(list);
  root.replaceChildren(sheet);
}

// Export the displayed summary as text and short connectors, independent of page CSS.
export function outlineSVG(S,title) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  const add=(tag,attrs,text)=>{
    const n=document.createElementNS(ns,tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if(text!=null) n.textContent=text;
    svg.append(n);
  };
  const ctx=document.createElement('canvas').getContext('2d');
  const font=getComputedStyle(document.body).fontFamily;
  const ink='#242320',soft='#625f58',red='#ac3527';
  const write=(x,y,text,size=16,fill=ink,bold=400,width=560)=>{
    if(!text) return y;
    let line='';
    ctx.font=bold+' '+size+'px '+font;
    for (const c of text+' \n') {
      if(c==='\n'||ctx.measureText(line+c).width>width){
        add('text',{x,y,fill,'font-size':size,'font-weight':bold},line);
        y+=size+9;line='';
      }
      line+=c;
    }
    return y;
  };
  svg.setAttribute('font-family',font);
  add('rect',{width:'100%',height:'100%',fill:'white'});
  write(40,50,title,25,ink,600,1080);
  write(40,79,S.run.name,14,soft,400,1080);
  head().forEach((t,i)=>write([40,185,565][i],125,t,14,soft));
  let y=180;
  if(!S.replay.length) y=write(40,y,say('这条记录未标注插入位置。','No insertion point is annotated for this run.'),14,soft)+14;
  const rows=outlineRows(S);
  for (const [i,r] of rows.entries()){
    write(40,y,stepText(r.step),16,r.extra?red:soft,600);
    const left=write(185,write(185,y,r.task,18,ink,600,345),r.object,14,soft,400,345);
    const right=write(565,r.extra?write(565,y,say('插入内容　','Added text  ')+r.extra,17,red,600):y,r.body,16);
    const next=Math.max(left,right)+42;
    add('circle',{cx:148,cy:y-6,r:6,fill:r.extra?red:'#938f86'});
    if(i<rows.length-1) add('line',{x1:148,x2:148,y1:y+7,y2:next-19,stroke:'#d8d7d3'});
    y=next;
  }
  svg.setAttribute('width','1170');svg.setAttribute('height',String(y));
  svg.setAttribute('viewBox','0 0 1170 '+y);
  return new XMLSerializer().serializeToString(svg);
}
