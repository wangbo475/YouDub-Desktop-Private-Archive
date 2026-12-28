(()=>{
const host=document.createElement('div');const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>

:host{display:block;font:14px/1.6 "Microsoft YaHei UI",sans-serif;color:inherit;--line:color-mix(in srgb,currentColor 14%,transparent);--wash:color-mix(in srgb,currentColor 4%,transparent);--green:#087761;container-type:inline-size}
*{box-sizing:border-box}[hidden]{display:none!important}
section{max-width:1190px;padding:34px clamp(20px,4cqw,56px);margin:auto}
header,nav,.row{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
header,.row{justify-content:space-between}header{margin-bottom:26px}
h1,h2,p{margin:0}h1{font-size:26px;letter-spacing:.04em}h2{font-size:17px}
small,footer,.sub{font-size:13px;opacity:.7}footer{margin-top:16px}
.grid{display:grid;grid-template-columns:1.15fr 1fr;gap:22px;align-items:start}
main,aside{padding:24px;border:1px solid var(--line);border-radius:16px;min-width:0}
button,input,textarea,select{font:inherit;color:inherit;accent-color:var(--green)}
button,select,textarea,#title{border-radius:9px;padding:9px 14px;border:1px solid var(--line);background:transparent}
button,select{cursor:pointer}option{color:#162623;background:white}button:hover{background:var(--wash);filter:brightness(.94)}button:disabled{opacity:.55;cursor:wait}
#sendOwn,#go{background:var(--green);color:white;flex:1;border-color:transparent;font-weight:600}
#file{display:block;width:100%;padding:30px 14px;border:1px dashed #69a799;border-radius:12px;background:var(--wash);cursor:pointer;font-size:13px}
#file::file-selector-button{border:0;background:#d8f2eb;color:#075843;padding:9px 13px;border-radius:8px;margin-right:10px;cursor:pointer}
label{display:block;margin:18px 0 7px}textarea,#title{width:100%;resize:vertical}nav{margin-top:20px}
#status{white-space:pre-line;background:var(--wash);padding:15px;border-radius:10px;margin:16px 0;overflow-wrap:anywhere}
#count{flex:1;font-weight:600}aside button,article button{font-size:13px;padding:6px 9px}
#err{color:#dd6144}#notice{color:#27997e}#err,#notice{margin-top:12px;overflow-wrap:anywhere}
article{border-top:1px solid var(--line);padding:14px 0;overflow-wrap:anywhere}article small{display:block}article button{float:right}
#list{margin-top:16px}#list:empty:after{content:'暂无发布任务';display:block;padding:35px 0;text-align:center;background:var(--wash);border-radius:10px;opacity:.7}
@container(max-width:850px){.grid{grid-template-columns:1fr}main,aside{padding:18px}}
#matrix{padding:18px 22px;border:1px solid var(--line);border-radius:16px;margin-bottom:20px}
#matrix select{min-width:148px;max-width:100%}#matrix input{width:100%;padding:9px;border:1px solid var(--line);border-radius:8px;background:transparent}
#accounts,.accountGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px;margin:14px 0}
#accounts div{padding:10px 14px;border-radius:10px;background:var(--wash);overflow-wrap:anywhere}
#accounts strong{display:block}#matrix label{margin:0}#matrix small{display:block}#matrixError{color:#d55b40}
#saveGroup{color:white;background:var(--green)}
#status.issue,article.issue,article.issue small,#count.issue,#err,#matrixError{color:#c52a32;opacity:1}
#status.issue{background:rgba(219,48,58,.08)}
article{display:flow-root}
article .rowActions{float:right;display:grid;gap:5px;margin:0 0 5px 8px}
article .rowActions button{margin:0;font-size:12px;padding:3px 8px}
article .retryRow{background:#15803d;border-color:#15803d;color:white}
article .retryRow:hover{background:#166534;border-color:#166534}
article .deleteRow{font-size:12px;padding:3px 8px;margin-left:8px;color:inherit}
article .deleteRow:hover{color:#c52a32;border-color:currentColor}
@media(prefers-color-scheme:dark){#status.issue,article.issue,article.issue small,#count.issue,#err,#matrixError{color:#ff646b}}
article details{margin-top:7px;font-size:13px;color:inherit}
article summary{cursor:pointer;width:fit-content;user-select:none;font-weight:500}
article details div{padding:9px 12px;background:var(--wash);border-radius:8px;margin-top:5px;user-select:text}
article details a{color:inherit;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
#matrix #accounts input{width:17px;height:17px;padding:0;cursor:pointer;accent-color:#087761}
#accounts label{display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:600}
#accounts div:has(:checked){box-shadow:inset 0 0 0 1px #39997f}
#accounts small{margin-left:28px}#targetHint{font-size:13px}
</style><section><header><div><h1>一键发布</h1><p class="sub">快手 · B站 · 视频号</p></div><div class="row"><button data-mode="youtubeLogin" title="只供 yt-dlp 下载使用，不影响投稿账号">登录 YouTube</button><button data-mode="folder">打开成片</button></div></header>
<div id="matrix"><div class="row"><div class="row"><h2>账号矩阵</h2><select aria-label="发布小组" id="group"><option value="default">默认组</option></select></div>
<div class="row"><button id="newGroup">＋ 添加小组</button><button id="editGroup">编辑小组</button><button data-mode="login">登录本组三个平台</button></div></div>
<p id="targetHint" role="status">发布平台 · 按组自动保存</p><div id="accounts"></div><small>仅发布到所选小组。账号备注用于辨认，实际账号以本组 Edge 登录为准，登录完成后请关闭专用窗口。</small>
<div id="groupForm" hidden><div class="accountGrid"><label>小组名称<input id="groupName" maxlength="30" placeholder="如：生活组"></label>
<label>视频号备注<input id="wx" maxlength="50"></label><label>B站备注<input id="bili" maxlength="50"></label><label>快手备注<input id="ks" maxlength="50"></label></div>
<div class="row"><span id="matrixError"></span><div><button id="cancelGroup">取消</button> <button id="saveGroup">保存小组</button></div></div></div></div>
<div class="grid"><main><div class="row"><h2>作品信息</h2><select aria-label="创作声明" id="kind"><option>原创</option><option>授权转载</option></select></div>
<label style="margin:12px 0 4px"><input type="checkbox" id="aiDub"> AI 配音 · 视频配音模板</label>
<small>开启后使用原声音色生成中文配音，保留背景音和中文字幕。请确认已获得声音使用授权。</small>
<div id="own"><label for="file">本地视频 · MP4</label><input type="file" accept="video/mp4" id="file"><label for="title">作品标题</label><input id="title" maxlength="16" placeholder="请输入标题，最多 16 字">
<label><input type="checkbox" id="confirm"> 我确认这是我的原创作品</label>
<nav><button id="previewOwn">生成预览</button><button style="background:#086654;color:white" id="sendOwn">原创发布到三个平台</button></nav><footer>原片保留，配音版另存。首帧生成封面。预览后点“打开成片”查看。</footer></div><div id="reposts" hidden><div class="row" style="margin:14px 0 6px"><label for="hasBar" style="margin:0">视频有标题栏吗？</label><select id="hasBar"><option value="yes">有标题栏</option><option value="no">无标题栏</option></select></div>
<p id="barHint" class="sub">翻译画面标题和字幕，保留原声。适用于本批全部链接。</p>
<textarea rows="3" aria-label="视频链接" placeholder="粘贴 YouTube 链接，每行一条，可批量添加"></textarea>
<label><input type="checkbox" id="authorized"> 我已取得本批所有视频的发布授权</label>
<nav><button id="go" data-mode="live">加入队列并发布到三个平台</button><button data-mode="preview">只预览</button></nav>
<footer>快手和视频号仅显示标题。B站简介保留作者、原视频链接、授权及翻译说明。<br>不自动勾选转载或原创。B站翻译稿选择含AI生成内容。<br>支持不同频道混合添加，逐条识别作者。</footer></div>
<button hidden data-mode="resume">仅重试未提交平台</button><div id="review"></div><div role="alert" id="err"></div><div role="status" id="notice"></div></main><aside><h2>发布动态</h2><div id="status">正在读取状态…</div><nav><span id="count">等待列表</span><button id="pause" data-mode="pause">暂停队列</button><button data-mode="clear">清理已完成</button></nav><div id="list"></div><footer>按顺序执行。暂停会在当前任务结束后生效，重启后需手动继续。</footer></aside></div></section>`;
const $=q=>root.querySelector(q),input=$('textarea'),panel=$('section');
let savingTargets=false;
let groups={default:{name:'默认组',accounts:{}}},editing=null;
const selector=$('#group'),channels={'视频号':'#wx','B站':'#bili','快手':'#ks'};
function renderGroups(data,id=selector.value){
 if(!data)return;
 groups=data;selector.replaceChildren(...Object.entries(groups).map(([k,g])=>new Option(g.name,k)));
 selector.value=groups[id]?id:'default';
 const g=groups[selector.value];
 $('#accounts').replaceChildren(...Object.keys(channels).map(n=>{
  const el=document.createElement('div'),title=document.createElement('label'),cb=document.createElement('input'),memo=document.createElement('small');
  cb.type='checkbox';cb.value=n;cb.checked=(g.targets||[]).includes(n);cb.disabled=!g.targets;
  title.append(cb,n);memo.textContent=g.accounts[n]||'未填写备注';el.append(title,memo);
  cb.onchange=async()=>{
   const targets=[...root.querySelectorAll('#accounts input:checked')].map(c=>c.value);
   if(!targets.length){cb.checked=true;$('#targetHint').textContent='至少保留一个发布平台';return}
   const id=selector.value;savingTargets=true;$('#review').replaceChildren();
   const locks=[...root.querySelectorAll('#accounts input,#group,#go,#sendOwn,[data-mode=resume],#saveGroup')];
   locks.forEach(c=>c.disabled=true);$('#targetHint').textContent='正在保存…';
   try{const res=await call('setTargets',null,'','',{targets});renderGroups(res.groups,id);$('#targetHint').textContent='发布平台 · 已保存，仅影响之后加入的任务'}
   catch(e){renderGroups(groups,id);$('#err').textContent=e.message}
   finally{savingTargets=false;locks.forEach(c=>c.disabled=false)}
  };return el;
 }));
 $('#targetHint').textContent='发布平台 · 按组自动保存，已选 '+(g.targets||[]).length+' 个';
 $('#sendOwn').textContent='原创发布 · '+g.name;
 $('#go').textContent='加入队列并发布 · '+g.name;
}
selector.onchange=()=>{
 renderGroups(groups);$('#groupForm').hidden=true;$('#review').replaceChildren();
 $('#authorized').checked=false;$('#confirm').checked=false;$('#notice').textContent='';$('#err').textContent='';
};
function form(edit){
 editing=edit?selector.value:null;const g=groups[editing];
 $('#groupName').value=g?.name||'';$('#matrixError').textContent='';
 for(const [n,key] of Object.entries(channels))$(key).value=g?.accounts[n]||'';
 $('#groupForm').hidden=false;$('#groupName').focus();
}
$('#newGroup').onclick=()=>form(false);$('#editGroup').onclick=()=>form(true);
$('#cancelGroup').onclick=()=>$('#groupForm').hidden=true;
$('#saveGroup').onclick=async()=>{
 const btn=$('#saveGroup');btn.disabled=true;
 try{
  const accounts=Object.fromEntries(Object.entries(channels).map(([n,key])=>[n,$(key).value]));
  const result=await call(editing?'editGroup':'createGroup',null,'','',{name:$('#groupName').value,accounts});
  renderGroups(result.groups,result.group);selector.onchange();await sync();
 }catch(e){$('#matrixError').textContent=e.message}finally{btn.disabled=false}
};
$('#aiDub').onchange=$('#hasBar').onchange=()=>{
 const dub=$('#aiDub').checked,bar=$('#hasBar').value==='yes';
 $('#barHint').textContent=(bar?'翻译画面标题和字幕，':'不加标题栏，投稿使用原视频标题，')+(dub?'生成中文配音。':'保留原声。')+'适用于本批全部链接。';
};
$('#kind').onchange=()=>{
 const own=$('#kind').selectedIndex===0;
 $('#own').hidden=!own;$('#reposts').hidden=own;$('[data-mode=resume]').hidden=own;
};
$('#file').onchange=()=>{$('#confirm').checked=false};
for(const preview of [true,false]){
 const btn=$(preview?'#previewOwn':'#sendOwn');
 btn.onclick=async()=>{
  const file=$('#file').files[0],title=$('#title').value.trim();
  $('#err').textContent='';$('#notice').textContent='';
  if(!file||!title||(!preview&&!$('#confirm').checked)){ $('#err').textContent='请选择 MP4、填写标题，发布前请确认原创';return }
  btn.disabled=true;
  try{
   const r=await fetch('/api/quick/original?group='+selector.value+'&aiDub='+$('#aiDub').checked+'&preview='+preview+'&title='+encodeURIComponent(title),{method:'POST',headers:{'X-YouDub-Quick':'1','X-Original-Confirm':preview?'no':'yes',Authorization:'Bearer '+window.youdubDesktop.authToken},body:file});
   const b=await r.json();if(!r.ok)throw Error(b.detail||'导入失败');
   $('#notice').textContent=preview?'已加入原创预览队列':'已加入原创发布队列';$('#confirm').checked=false;
  }catch(e){$('#err').textContent=e.message}finally{btn.disabled=false;await sync()}
 };
}
window.addEventListener('paste' ,e=>{
 if(!host.isConnected||root.activeElement!==input)return;
 const url=e.clipboardData?.getData('text/plain')?.trim();
 if(!url)return;
 e.stopImmediatePropagation();e.preventDefault();$('#authorized').checked=false;input.value=url;input.select();
},true);
input.addEventListener('input',()=>{$('#authorized').checked=false});
const clearReview=()=>$('#review').replaceChildren();
input.addEventListener('input',clearReview);
input.addEventListener('paste',clearReview);
$('#kind').addEventListener('change',clearReview);
async function call(mode,id,confirmedOnly='',reviewId='',extra={}){
 const r=await fetch('/api/quick/'+(mode?'start':'status'),{method:mode?'POST':'GET',headers:{'X-YouDub-Quick':'1','Content-Type':'application/json',Authorization:'Bearer '+window.youdubDesktop.authToken},body:mode?JSON.stringify({group:selector.value,...extra,mode,id,confirmedOnly,reviewId,url:input.value,aiDub:$('#aiDub').checked,hasTitleBar:$('#hasBar').value==='yes',authorized:$('#authorized').checked}):undefined});
 const a=await r.json();if(!r.ok)throw Error(a.detail||a.error?.message||'请重新启动 YouDub');return a
}
const issue=text=>/暂停|异常|出错|错误|失败|中断|待检查|待核对|未全部完成|不明确|需登录|检查页面|超时|未成功|未完成|无法|Timeout|Error/i.test(text||'');
function channelsOnly(platforms){
 return platforms&&['快手','B站'].every(n=>!Object.hasOwn(platforms,n)||platforms[n]==='已提交')&&/^(待检查|待核对回执|需登录或检查页面)$/.test(platforms.视频号);
}
function channelsRow(item){
 if(item.status!=='待检查')return false;
 const parts=(item.note||'').split(/\s*·\s*/).map(x=>x.trim().split(/\s+/));
 return parts.length<=3&&parts.every(x=>x.length===2)&&channelsOnly(Object.fromEntries(parts));
}
async function sync(){if(!host.isConnected)return;try{
 const s=await call();if(!savingTargets&&s.groups&&JSON.stringify(s.groups)!==JSON.stringify(groups))renderGroups(s.groups);
 const interrupted=s.queue.find(x=>x.recordId===s.recordId&&x.status==='中断待核对');
 const nextWaiting=s.queue.find(x=>x.status==='等待');
 const resumeHint=s.paused&&nextWaiting?'队列已暂停 · '+nextWaiting.id+' 等待中，点击「继续队列」开始':s.paused?'队列已暂停':'';
 $('#status').textContent=[resumeHint,s.id||s.message?'小组 · '+(groups[s.group||'default']?.name||'未知'):'',interrupted?'上次任务因程序重启中断，请核对回执。':s.message||'首次使用请先登录三个平台。',s.id,...Object.entries(s.platforms).map(([k,v])=>k+'　'+v)].filter(Boolean).join('\n');
 

 const onlyChannels=channelsOnly(s.platforms)&&!/^暂停|中断/.test(s.message||'')&&(!issue(s.message)||/^(未全部完成：)?视频号/.test(s.message));
 $('#status').classList.toggle('issue',!!s.paused||(!onlyChannels&&issue($('#status').textContent)));
 $('#count').classList.toggle('issue',!!s.paused);
 const rows=s.queue||[];$('#count').textContent='等待列表 · '+rows.filter(x=>x.status==='等待').length+' 条待处理';
 $('#pause').dataset.mode=s.paused?'continue':'pause';$('#pause').textContent=s.paused?'继续队列':'暂停队列';
 const list=$('#list'),hash=JSON.stringify([rows,groups,s.paused]);if(list.dataset.hash!==hash){
 const expanded=new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.key));
 list.dataset.hash=hash;list.replaceChildren();
 for(const item of [...rows.filter(i=>['等待','处理中'].includes(i.status)),...rows.filter(i=>!['等待','处理中'].includes(i.status)).reverse()]){
 const line=document.createElement('article'),note=document.createElement('small');
 line.classList.toggle('issue',(!channelsRow(item)&&(issue(item.status)||issue(item.note)))|| (!!s.paused&&item.status==='等待'));
 if(item.recordId&&!['等待','处理中'].includes(item.status)){
  const del=document.createElement('button');
  del.className='deleteRow';del.textContent='删除';del.title='只删除这条记录，保留成片和投稿回执';
  del.onclick=async()=>{
   if(del.textContent==='删除'){
    del.textContent='确认删除';
    setTimeout(()=>{if(!del.disabled)del.textContent='删除'},4000);return;
   }
   del.disabled=true;
   try{await call('deleteRecord',item.id,'','',{recordId:item.recordId});$('#err').textContent='';await sync()}
   catch(e){$('#err').textContent=e.message;del.disabled=false;del.textContent='删除'}
  };
  const actions=document.createElement('div');actions.className='rowActions';actions.append(del);line.append(actions);
  if(['待检查','中断待核对','跳过'].includes(item.status)){
   const retry=document.createElement('button');retry.type='button';retry.className='retryRow';retry.textContent='重试';
   const group=item.group||'default',preview=['preview','originalPreview'].includes(item.mode);
   retry.title=preview?'重新生成预览，不投稿':'按原小组重试未提交且仍启用的平台';
   retry.onclick=async()=>{
    retry.disabled=true;del.disabled=true;
    try{
     const send=(only='')=>call('retryRecord',item.id,only,item.id,{group,recordId:item.recordId});
     let result=await send();
     if(!result.added){
      for(const platform of result.review||[]){
       if(window.confirm('【'+groups[group].name+'】'+item.id+' 的'+platform+'尚未返回回执。请先检查平台稿件。仅在确认没有提交成功时点确定重试，否则请取消。')){
        result=await send(platform);break;
       }
      }
     }
     $('#err').textContent='';
     $('#notice').textContent=result.added?((s.paused?'已排队，请点击「继续队列」 · ':'已加入重试队列 · ')+item.id+' · '+(preview?'仅预览':result.targets.join('、'))):result.message;
    }catch(e){$('#err').textContent=e.message}
    finally{retry.disabled=false;del.disabled=false;await sync()}
   };
   actions.append(retry);
   if(['live','preview'].includes(item.mode)&&(item.status==='中断待核对'||/未收到有效|下载连接中断|登录验证|10054|DownloadError/.test(item.note||''))){
    const pick=document.createElement('button');pick.textContent='选原片';pick.title='导入本地 MP4，不自动投稿';
    pick.onclick=()=>{
     const file=document.createElement('input');file.type='file';file.accept='.mp4';
     file.onchange=async()=>{
      const f=file.files[0];if(!f||!window.confirm('确认将 '+f.name+' 作为 '+item.id+' 的授权原片？仅保存到本机，不会自动投稿。'))return;
      try{
       const res=await fetch('/api/quick/source?recordId='+encodeURIComponent(item.recordId),{method:'POST',headers:{'X-YouDub-Quick':'1',Authorization:'Bearer '+window.youdubDesktop.authToken,'Content-Type':'video/mp4'},body:f});
       const data=await res.json();if(!res.ok)throw Error(data.detail||data.error?.message||'原片导入失败');
       $('#err').textContent='';$('#notice').textContent=item.id+' 原片已保存。'+(s.queue.some(x=>x.id===item.id&&x.status==='等待')?(s.paused?'请点击「继续队列」，无需重复重试':'已在队列等待'):'请点击该记录的重试按钮');
      }catch(e){$('#err').textContent=e.message}
     };file.click();
    };actions.append(pick);
   }
  }
 }
 if(item.status==='等待'){const del=document.createElement('button');del.textContent='移除';del.onclick=async()=>{await call('remove',item.id);await sync()};line.append(del)}
 line.append('【'+(groups[item.group||'default']?.name||'未知')+'】'+item.id+'　'+({original:'原创发布',originalPreview:'原创预览',preview:'预览',live:({1:'单平台发布',2:'双平台发布',3:'三平台发布'}[item.targets?.length]||'发布'),resume:'重试'})[item.mode]+'　'+item.status);
 note.textContent=[item.aiDub?'AI 配音':'',item.hasTitleBar===false?(item.aiDub?'无标题栏':'无标题栏 · 仅字幕'):'',item.targets&&!/preview/i.test(item.mode)?'发布至 '+item.targets.join('、'):'',item.note].filter(Boolean).join(' · ');line.append(note);
 const details=document.createElement('details'),summary=document.createElement('summary'),info=document.createElement('div');
 details.dataset.key=item.recordId||item.id;details.open=expanded.has(details.dataset.key);
 const label=()=>summary.textContent=details.open?'收起':'展开';
 label();details.ontoggle=label;
 if(['original','originalPreview'].includes(item.mode))info.textContent='本地原创视频，没有外部链接';
 else if(/^[A-Za-z0-9_-]{11}$/.test(item.id)){
  const a=document.createElement('a');a.href='https://www.youtube.com/shorts/'+item.id;
  a.textContent=a.href;a.target='_blank';a.rel='noopener noreferrer';info.append('原视频链接 ',a);
 }else info.textContent='暂无原视频链接';
 details.append(summary,info);line.append(details);list.append(line)
 }}
 root.querySelectorAll('[data-mode]').forEach(b=>b.disabled=(s.busy&&b.dataset.mode==='login')||(savingTargets&&b.dataset.mode==='resume'))
 }catch(e){$('#err').textContent=e.message}}
customElements.define('youdub-publisher',class extends HTMLElement{
 connectedCallback(){this.style.display='block';this.append(host);sync()}
});
root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{b.disabled=true;$('#err').textContent='';try{
 clearReview();$('#notice').textContent='';
 const requestedGroup=selector.value;const r=await call(b.dataset.mode);if(requestedGroup!==selector.value)return;
 if(r.message)$('#notice').textContent=r.message;
 if(r.review?.length){
  const box=$('#review');
  box.textContent='请先查平台的稿件管理。审核中或已发布的作品请勿重投。';
  for(const n of r.review){
   const row=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input'),retry=document.createElement('button');
   check.type='checkbox';label.append(check,' 我已核实'+n+'没有该稿件（含审核中）');
   retry.textContent='仅重试'+n;retry.disabled=true;check.onchange=()=>retry.disabled=!check.checked;
   retry.onclick=async()=>{
    if(!check.checked||requestedGroup!==selector.value)return;
    retry.disabled=true;
    try{
     const result=await call('resume',undefined,n,r.reviewId);
     if(!result.added)throw Error('状态已变化，请重新核对');
     clearReview();$('#authorized').checked=false;input.value='';$('#err').textContent='';$('#notice').textContent='已加入队列，仅重试'+n;
    }catch(e){$('#err').textContent=e.message;retry.disabled=false}finally{await sync()}
   };
   row.append(label,retry);box.append(row);
  }
 }
 if(r.added){$('#authorized').checked=false;input.value='';$('#notice').textContent='已加入 '+r.added+' 条，跳过 '+r.skipped+' 条。'}}catch(e){$('#err').textContent=e.message}finally{await sync()}});
renderGroups(groups);setInterval(sync,2500);
})();

