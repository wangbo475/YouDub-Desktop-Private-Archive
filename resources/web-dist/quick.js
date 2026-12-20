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
</style><section><header><div><h1>一键发布</h1><p class="sub">快手 · B站 · 视频号</p></div><div class="row"><button data-mode="login">登录三个平台</button><button data-mode="folder">打开成片</button></div></header>
<div class="grid"><main><div class="row"><h2>作品信息</h2><select aria-label="创作声明" id="kind"><option>原创</option><option>授权转载</option></select></div>
<div id="own"><label for="file">本地视频 · MP4</label><input type="file" accept="video/mp4" id="file"><label for="title">作品标题</label><input id="title" maxlength="16" placeholder="请输入标题，最多 16 字">
<label><input type="checkbox" id="confirm"> 我确认这是我的原创作品</label>
<nav><button id="previewOwn">生成预览</button><button style="background:#086654;color:white" id="sendOwn">原创发布到三个平台</button></nav><footer>保留原片，首帧生成封面。预览后点“打开成片”查看。</footer></div><div id="reposts" hidden><p>保留原声 · DeepSeek 中文标题与对白 · 自动生成封面</p>
<textarea rows="3" aria-label="视频链接" placeholder="粘贴 YouTube 链接，每行一条，可批量添加"></textarea>
<label><input type="checkbox" id="authorized"> 我已取得本批所有视频的发布授权</label>
<nav><button id="go" data-mode="live">加入队列并发布到三个平台</button><button data-mode="preview">只预览</button></nav>
<footer>快手和视频号仅显示标题。B站简介保留作者、原视频链接、授权及翻译说明。<br>不自动勾选转载或原创。B站翻译稿选择含AI生成内容。<br>支持不同频道混合添加，逐条识别作者。</footer></div>
<button hidden data-mode="resume">仅重试未提交平台</button><div id="review"></div><div role="alert" id="err"></div><div role="status" id="notice"></div></main><aside><h2>发布动态</h2><div id="status">正在读取状态…</div><nav><span id="count">等待列表</span><button id="pause" data-mode="pause">暂停队列</button><button data-mode="clear">清理已完成</button></nav><div id="list"></div><footer>按顺序执行。暂停会在当前任务结束后生效，重启后需手动继续。</footer></aside></div></section>`;
const $=q=>root.querySelector(q),input=$('textarea'),panel=$('section');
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
   const r=await fetch('/api/quick/original?preview='+preview+'&title='+encodeURIComponent(title),{method:'POST',headers:{'X-YouDub-Quick':'1','X-Original-Confirm':preview?'no':'yes',Authorization:'Bearer '+window.youdubDesktop.authToken},body:file});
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
async function call(mode,id,confirmedOnly='',reviewId=''){
 const r=await fetch('/api/quick/'+(mode?'start':'status'),{method:mode?'POST':'GET',headers:{'X-YouDub-Quick':'1','Content-Type':'application/json',Authorization:'Bearer '+window.youdubDesktop.authToken},body:mode?JSON.stringify({mode,id,confirmedOnly,reviewId,url:input.value,authorized:$('#authorized').checked}):undefined});
 const a=await r.json();if(!r.ok)throw Error(a.detail||a.error?.message||'请重新启动 YouDub');return a
}
async function sync(){if(!host.isConnected)return;try{
 const s=await call();$('#status').textContent=[s.message||'首次使用请先登录三个平台。',s.id,...Object.entries(s.platforms).map(([k,v])=>k+'　'+v)].filter(Boolean).join('\n');
 

 const rows=s.queue||[];$('#count').textContent='等待列表 · '+rows.filter(x=>x.status==='等待').length+' 条待处理';
 $('#pause').dataset.mode=s.paused?'continue':'pause';$('#pause').textContent=s.paused?'继续队列':'暂停队列';
 const list=$('#list'),hash=JSON.stringify(rows);if(list.dataset.hash!==hash){
 list.dataset.hash=hash;list.replaceChildren();
 for(const item of [...rows.filter(i=>['等待','处理中'].includes(i.status)),...rows.filter(i=>!['等待','处理中'].includes(i.status)).reverse()]){
 const line=document.createElement('article'),note=document.createElement('small');
 if(item.status==='等待'){const del=document.createElement('button');del.textContent='移除';del.onclick=async()=>{await call('remove',item.id);await sync()};line.append(del)}
 line.append(item.id+'　'+({original:'原创发布',originalPreview:'原创预览',preview:'预览',live:'三平台发布',resume:'重试'})[item.mode]+'　'+item.status);
 note.textContent=item.note;line.append(note);list.append(line)
 }}
 root.querySelectorAll('[data-mode]').forEach(b=>b.disabled=s.busy&&b.dataset.mode==='login')
 }catch(e){$('#err').textContent=e.message}}
customElements.define('youdub-publisher',class extends HTMLElement{
 connectedCallback(){this.style.display='block';this.append(host);sync()}
});
root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{b.disabled=true;$('#err').textContent='';try{
 clearReview();$('#notice').textContent='';
 const r=await call(b.dataset.mode);
 if(r.message)$('#notice').textContent=r.message;
 if(r.review?.length){
  const box=$('#review');
  box.textContent='请先查平台的稿件管理。审核中或已发布的作品请勿重投。';
  for(const n of r.review){
   const row=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input'),retry=document.createElement('button');
   check.type='checkbox';label.append(check,' 我已核实'+n+'没有该稿件（含审核中）');
   retry.textContent='仅重试'+n;retry.disabled=true;check.onchange=()=>retry.disabled=!check.checked;
   retry.onclick=async()=>{
    if(!check.checked)return;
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
setInterval(sync,2500);
})();

