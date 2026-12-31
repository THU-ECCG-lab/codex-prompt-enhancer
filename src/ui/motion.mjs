import {has,make} from './glyphs.mjs';
import {FIXED_CONSTRAINT_LIMIT} from './state.mjs';

// Local, event-driven controls. No chat reads, timers that poll, or model calls.
export function createMotionPanel({e,life,ui,get,notice,addTerm,restore}) {
 const listen=(el,name,fn)=>life.listen(el,name,fn);
 const tx=(zh,en)=>ui.language==='en'?en:zh;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const small=matchMedia('(max-width:679px)');
 const glyphs=new Map(), jobs=new Map(), animations=new Set();
 const visible=()=>!reduced.matches&&!document.hidden&&!get().collapsed&&!life.disposed;
 let comparingEffect, contextAlert=false, scope=null, reconnectState='', lastLang='', lastUsage, pinChanged=false, displayMode='', term=null, confirmed=false;
 const summary=details=>details.querySelector('summary');
 function control(tag,id,cls=''){
  const el=document.createElement(tag);if(id)el.id=id;if(cls)el.className=cls;
  if(tag==='button')el.type='button';return el;
 }
 const button=(id,cls='text-button')=>control('button',id,cls);
 const label=(el,text)=>{
  if(el.textContent===text)return;
  const tail=el.lastChild;
  if(tail?.nodeType===3)tail.data=text;
  else el.append(document.createTextNode(text));
 };
 const accessible=(el,text)=>{el.title=text;el.setAttribute('aria-label',text)};
 function glyph(id,host,show=true,size=16){
  if(!host||!has(id))return;
  let item=glyphs.get(id);
  if(!show){if(item)item.el.remove();return}
  if(!item){
   const el=control('i','','pe-glyph');el.dataset.icon=id;el.setAttribute('aria-hidden','true');
   item={el,ctrl:make(el,id,size,id==='retry'?'#d98d3b':'#5284ea')};glyphs.set(id,item);
  }
  if(item.el.parentElement!==host)host.prepend(item.el);
  host.classList.add('has-pe-'+id);
 }
 function pulse(id){
  const item=glyphs.get(id);
  if(!item||!visible()||!item.el.isConnected||item.el.closest('[hidden]'))return;
  life.clearTimeout(jobs.get(id));item.ctrl.hover(false,true);item.ctrl.hover(true);
  jobs.set(id,life.timeout(()=>{item.ctrl.hover(false);jobs.delete(id)},750));
 }
 function animate(node,frames,duration=220,delay=0){
  if(!node||!node.animate||!visible())return;
  for(const a of node.getAnimations())if(a.id==='pe-feedback')a.cancel();
  const a=node.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});
  a.id='pe-feedback';animations.add(a);a.onfinish=a.oncancel=()=>animations.delete(a);return a;
 }
 function show(node,delay=0){animate(node,[{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],220,delay)}
 function signal(node){
  animate(node,[{backgroundColor:'var(--leaf-tint)'},{backgroundColor:'transparent'}],530);
 }
 function stopAnimation(){
  for(const [k,t] of jobs)life.clearTimeout(t);
  jobs.clear();for(const item of glyphs.values())item.ctrl.hover(false,true);
  if(comparingEffect)comparingEffect.finish();
  for(const a of animations)if(a!==comparingEffect)a.cancel();
 }
 listen(reduced,'change',()=>{if(reduced.matches)stopAnimation()});
 listen(document,'visibilitychange',()=>{if(document.hidden){stopAnimation();clearTerm()}});
 function endCompare(){
  if(comparingEffect){comparingEffect.onfinish=null;comparingEffect.cancel();animations.delete(comparingEffect);comparingEffect=null}
 }
 function compare(isOpen,other,set){
  if(!has('compare')||!visible()){endCompare();set(!isOpen);return}
  if(comparingEffect?.playState==='running'&&comparingEffect.closing){endCompare();return}
  endCompare();clearTerm();
  if(!isOpen)set(true);
  pulse('compare');
  const from={opacity:.16,transform:small.matches?'translateY(-5px)':'translateX(-6px)'},to={opacity:1,transform:'none'};
  if(small.matches){from.height='0px';to.height=other.getBoundingClientRect().height+'px'}
  const anim=animate(other,isOpen?[to,from]:[from,to],isOpen?190:260);
  if(!anim){if(isOpen)set(false);return}
  comparingEffect=anim;anim.closing=isOpen;
  anim.onfinish=()=>{animations.delete(anim);if(comparingEffect===anim){comparingEffect=null;if(isOpen)set(false)}};
 }
 // One tray, bounded to the current chat. Collapse releases preview text.
 const history=button('historyOpen','text-button pe-more'),quick=button('quickOpen','text-button pe-more');
 const tray=control('section','peTray','pe-tray'),title=control('strong','peTrayTitle'),dismiss=button('peClose'),body=control('div','peTrayBody');
 const row=e.clearDraft.closest('.revision-row');
 const tools=control('div','peTools');tray.hidden=true;tray.setAttribute('aria-labelledby',title.id);
 const top=control('div','','pe-top');top.append(title,dismiss);tray.append(top,body);row.after(tray);
 e.clearDraft.before(tools);
 for(const [id,btn] of [['history',history],['command',quick]]){
  if(!has(id))continue;
  btn.setAttribute('aria-controls',tray.id);btn.setAttribute('aria-expanded','false');tools.append(btn);glyph(id,btn,true,17);
  listen(btn,'click',()=>displayMode===id?closeTray():openTray(id))
 }
 function closeTray(focus=false){
  const from=displayMode==='history'?history:quick;
  displayMode='';body.replaceChildren();tray.hidden=true;
  for(const b of [history,quick])b.setAttribute('aria-expanded','false');
  if(focus&&from.isConnected)from.focus({preventScroll:true});
 }
 function goTo(details,target){
  closeTray();details.open=true;
  const dest=target||summary(details);dest.focus({preventScroll:true});
  dest.scrollIntoView({block:'nearest',behavior:'instant'});
 }
 function openTray(mode){
  closeTray();displayMode=mode;tray.hidden=false;
  const isHistory=mode==='history',trigger=isHistory?history:quick;
  trigger.setAttribute('aria-expanded','true');title.textContent=trigger.title;
  if(isHistory)listHistory();
  else {
   const list=control('div','','pe-jumps');
   for(const [d,zh,en,t] of [[e.fixedDetails,'固定约束','Instructions',e.fixedConstraints],[e.contextDetails,'上下文','Context'],[e.reviewDetails,'改动与假设','Review'],[e.usageDetails,'单次用量','Usage'],[e.settingsDetails,'外观与模型','Settings']]){
    if(d.hidden)continue;
    const b=button();b.textContent=tx(zh,en);b.onclick=()=>goTo(d,t);list.append(b);
   }
   body.append(list)
  }
  pulse(mode);show(tray);dismiss.focus({preventScroll:true});
 }
 function listHistory(){
  const {state}=get();let count=0,lastInput=state.input,lastDraft=state.candidate;
  for(let i=state.history.length-1;i>=0&&count<2;i--){
   const h=state.history[i];
   if(!(h.input||h.candidate)||(lastInput===h.input&&lastDraft===h.candidate))continue;
   lastInput=h.input;lastDraft=h.candidate;
   const b=button('','pe-entry');b.dataset.historyIndex=String(i);
   const short=t=>t.length>78?t.slice(0,78)+'…':t;
   b.textContent=tx('预览 ','Preview ')+(++count)+'　'+short(h.candidate||h.input);
   b.onclick=()=>preview(state,h,i);body.append(b);
  }
  if(!count)body.textContent=tx('当前聊天暂无其他稿件。','No other text revisions in this chat.');
 }
 function preview(state,h,index){
  if(state!==get().state||state.history[index]!==h){closeTray();return}
  body.replaceChildren();
  for(const [name,text] of [[tx('原文','Original'),h.input],[tx('增强稿','Rewrite'),h.candidate]]){
   if(!text)continue;
   const block=control('div','','pe-snippet'),head=control('strong'),p=control('p');
   head.textContent=name;p.textContent=text;block.append(head,p);body.append(block)
  }
  const note=control('p','','hint');note.textContent=tx('仅恢复两栏文字，保留当前约束和背景。可撤销，旧稿需核对。','Restore text only. Current instructions and context stay. Undo is available. Review the restored draft.');
  const back=button('historyBack'),apply=button('historyRestore');
  back.textContent=tx('返回','Back');apply.textContent=tx('恢复此稿','Restore text');
  back.onclick=()=>openTray('history');
  apply.disabled=get().blocked;
  apply.onclick=()=>{
   if(state!==get().state||state.history[index]!==h||get().blocked){closeTray();return}
   closeTray(true);restore(h);
  };
  body.append(note,back,apply);back.focus({preventScroll:true});
 }
 listen(dismiss,'click',()=>closeTray(true));
 listen(tray,'keydown',ev=>{if(ev.key==='Escape'&&!ev.isComposing){ev.preventDefault();closeTray(true)}});
 let priorRevision=-1;
 // Do not change the text or the selection until an explicit click.
 const retain=button('retainTerm','text-button pe-retain');retain.hidden=true;
 if(has('selection')){
  e.originalStatus.after(retain);
  listen(retain,'pointerdown',ev=>ev.preventDefault());
  listen(retain,'click',()=>{
   if(!term||get().blocked)return;
   const {area,start,end,scope:owner}=term;
   const s=get().state;
   if(s!==owner||area.value!==(area===e.originalInput?s.input:s.candidate)||area.selectionStart!==start||area.selectionEnd!==end){clearTerm();return}
   const text=area.value.slice(start,end).trim();
   clearTerm();area.focus({preventScroll:true});
   if(!text)return;
   const line=tx('保留原词「'+text+'」','Keep this wording exactly: “'+text+'”');
   if(s.fixedConstraints.split('\n').includes(line)){notice('固定约束中已有此词。');return}
   const next=[s.fixedConstraints,line].filter(Boolean).join('\n');
   if(next.length>FIXED_CONSTRAINT_LIMIT){notice('超过 1500 字符，未更改固定约束。',true);return}
   addTerm(next);
  });
  for(const area of [e.originalInput,e.candidateInput]){
   const update=()=>{
    const {state,blocked}=get(),start=area.selectionStart,end=area.selectionEnd;
    if(document.activeElement!==area)return;
    if(blocked||area.closest('[hidden]')||start===end||end-start>FIXED_CONSTRAINT_LIMIT||!area.value.slice(start,end).trim()){clearTerm();return}
    const status=area===e.originalInput?e.originalStatus:e.candidateStatus;
    if(term?.area!==area){clearTerm();status.after(retain)}
    term={scope:state,area,start,end};status.hidden=true;retain.hidden=false;glyph('selection',retain);pulse('selection');
   };
   for(const name of ['select','keyup','pointerup'])listen(area,name,update);
   listen(area,'input',clearTerm);listen(area,'compositionstart',clearTerm);
   listen(area,'blur',event=>{if(event.relatedTarget!==retain)clearTerm()});
  }
  listen(retain,'blur',ev=>{if(ev.relatedTarget!==term?.area)clearTerm()});
 }
 function clearTerm(){term=null;retain.hidden=true;e.originalStatus.hidden=false;e.candidateStatus.hidden=false}
 // Search is an optional adjunct to the original native model selector.
 const find=button('modelFind'),filter=control('div','modelFilter'),query=control('input','modelQuery'),matches=control('div','modelMatches');
 if(has('model')){
  const field=e.modelSelect.closest('.model-field'),caption=field.querySelector('label');
  caption.after(find);filter.append(query,matches);field.after(filter);
  query.type='search';query.autocomplete='off';filter.hidden=true;
  find.setAttribute('aria-expanded','false');find.setAttribute('aria-controls',filter.id);
  listen(find,'click',()=>{
   if(!filter.hidden){hideFilter(true);return}
   filter.hidden=false;find.setAttribute('aria-expanded','true');query.value='';filterModels();query.focus();pulse('model');
  });
  listen(query,'input',filterModels);
  listen(filter,'keydown',ev=>{
   if(ev.isComposing||ev.keyCode===229)return;
   if(ev.key==='Escape'){ev.preventDefault();hideFilter(true);return}
   const rows=Array.from(matches.querySelectorAll('button'));
   if(!rows.length)return;
   if(ev.key==='Enter'&&ev.target===query){ev.preventDefault();rows[0].click();return}
   if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
    ev.preventDefault();const from=rows.indexOf(ev.target),inc=ev.key==='ArrowDown'?1:-1;
    rows[from<0?(inc===1?0:rows.length-1):(from+inc+rows.length)%rows.length].focus();
   }
  });
  listen(e.settingsDetails,'toggle',()=>{if(!e.settingsDetails.open)hideFilter(false)});
 }
 function filterModels(){
  const key=query.value.trim().toLowerCase();matches.replaceChildren();
  for(const opt of e.modelSelect.options){
   if(opt.disabled||!opt.value||!(opt.label+' '+opt.value).toLowerCase().includes(key))continue;
   const b=button('','pe-entry');b.textContent=opt.label;b.setAttribute('aria-pressed',String(opt.selected));
   b.onclick=()=>{
    if(!opt.isConnected||e.modelSelect.disabled||opt.disabled)return;
    hideFilter(true);if(opt.selected)return;
    e.modelSelect.value=opt.value;e.modelSelect.dispatchEvent(new Event('change',{bubbles:true}));
   };matches.append(b)
  }
  if(!matches.childElementCount)matches.textContent=tx('未找到模型','No matching model');
 }
 function hideFilter(focus){
  filter.hidden=true;find.setAttribute('aria-expanded','false');query.value='';matches.replaceChildren();
  if(focus)find.focus({preventScroll:true});
 }
 const contextJump=button('contextReview','text-button pe-context');contextJump.hidden=true;
 if(has('context')){
  e.syncStatus.after(contextJump);
  listen(contextJump,'click',()=>goTo(e.contextDetails));
 }
 function changedContext(){
  if(!has('context')||!get().state.candidate)return;
  contextAlert=true;
 }
 function pin(){
  if(has('pin')&&pinChanged){pinChanged=false;pulse('pin');signal(e.fixedCount)}
 }
 listen(e.fixedConstraints,'input',()=>{pinChanged=true});
 listen(e.fixedConstraints,'blur',pin);
 for(const [id,details] of [['pin',e.fixedDetails],['settings',e.settingsDetails],['diff',e.reviewDetails],['usage',e.usageDetails]]){
  if(!has(id))continue;
  listen(details,'toggle',()=>{
   if(id==='pin')syncCount(get().state);
   if(!details.open){if(id==='pin')pin();return}
   pulse(id);
   if(id==='diff'){
    show(e.textDiff);show(e.changes.closest('div'),50);show(e.assumptions.closest('div'),100)
   }
   if(id==='settings')show(details.querySelector('.settings-body'));
  })
 }
 function syncCount(state){
  if(has('pin'))label(e.fixedCount,(!e.fixedDetails.open&&state.fixedConstraints.length?tx('已设置 · ','Set · '):'')+state.fixedConstraints.length+' / 1500');
 }
 function draw(){
  const {state,blocked,failed,locked,stopping,adopted,complete,collapsed}=get(),switched=scope!==state;
  if(switched||collapsed||lastLang!==ui.language){
   clearTerm();closeTray();hideFilter(false);endCompare();
   if(switched){contextAlert=false;confirmed=false;pinChanged=false;lastUsage=state.lastInference;scope=state}
  }
  if(lastLang!==ui.language){
   lastLang=ui.language;accessible(history,tx('历史稿','History'));accessible(quick,tx('快捷操作','Shortcuts'));
   for(const [b,text] of [[history,tx('历史','History')],[quick,tx('快捷','Tools')]]){
    let tag=b.querySelector('span');if(!tag){tag=control('span');b.append(tag)}tag.textContent=text;
   }
   accessible(find,tx('查找模型','Find model'));dismiss.textContent=tx('关闭','Close');
   label(retain,tx('保留原词','Keep term'));query.placeholder=tx('按名称或 ID 筛选模型','Filter by name or ID');query.setAttribute('aria-label',query.placeholder)
  }
  if(displayMode&&state.revision!==priorRevision)closeTray();
  if(blocked&&displayMode==='history')closeTray();
  priorRevision=state.revision;
  if(term&&(blocked||term.area.closest('[hidden]')))clearTerm();
  if(!state.candidateStale||!state.candidate)contextAlert=false;
  const warn=contextAlert&&!locked&&!failed;
  const entered=warn&&contextJump.hidden;
  contextJump.hidden=!warn;e.syncStatus.hidden=warn;
  if(warn){
   label(contextJump,tx('背景有变化 · 核对旧稿','Context changed · Review'));
   glyph('context',contextJump);
   if(entered){pulse('context');show(contextJump)}
  }
  if(!warn)glyph('context',summary(e.contextDetails));
  if(has('model')){
   find.hidden=e.modelSelect.disabled||e.modelSelect.options.length<2;
   if(find.hidden&&!filter.hidden)hideFilter(false);
   if(!find.hidden)glyph('model',find)
  }
  syncCount(state);
  if(has('cancel')){
   label(e.cancel,stopping?tx('正在停止…','Stopping…'):tx('取消','Cancel'));
   e.cancel.setAttribute('aria-busy',String(stopping));
  }
  glyph('cancel',e.cancel,!e.cancel.hidden);
  if(stopping&&!confirmed)pulse('cancel');confirmed=stopping;
  glyph('pin',summary(e.fixedDetails));glyph('diff',summary(e.reviewDetails),!e.reviewDetails.hidden);
  glyph('usage',e.usageSummary);glyph('settings',summary(e.settingsDetails));
  glyph('undo',e.undo);glyph('compare',e.compareToggle);glyph('generate',e.enhance,complete,17);
  if(adopted&&has('adopt')){
   label(e.stageDraft,adopted==='clipboard'?tx('已复制','Copied'):tx('已加入 · 未发送','Added · Unsent'));
  }
  glyph('adopt',e.stageDraft,!!adopted,16);
  if(has('retry')){
   const status=locked?'locked':failed?'error':'ready';
   glyph('retry',e.reconnect,status==='error'&&!e.reconnect.hidden);
   if(status!==reconnectState){
    if(status==='error')pulse('retry');
    if(status==='ready'&&reconnectState==='error')signal(e.connectionText);
    reconnectState=status
   }
  }
  if(state.lastInference!==lastUsage){
   lastUsage=state.lastInference;
   if(has('usage')&&lastUsage?.status==='completed'){
    signal(e.usageSummary);if(e.usageDetails.open)show(e.usageBreakdown);
   }
  }
 }
 function onUndo(changed){
  if(!has('undo'))return;pulse('undo');
  for(const node of changed)if(!node.closest('[hidden]'))signal(node)
 }
 function dispose(){
  endCompare();stopAnimation();closeTray();hideFilter(false);clearTerm();
  for(const {ctrl} of glyphs.values())ctrl.destroy();glyphs.clear();scope=null;
 }
 return {draw,dispose,compare,pulse,onUndo,changedContext,clearTerm,has};
}
