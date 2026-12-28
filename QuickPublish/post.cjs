const fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert');
process.chdir(__dirname);
const {chromium}=require('playwright');
const py=require('node:path').resolve(__dirname,'../resources/python/python.exe'), sleep=n=>new Promise(r=>setTimeout(r,n));
const urls={快手:'https://cp.kuaishou.com/article/publish/video?tabType=1',B站:'https://member.bilibili.com/platform/upload/video',视频号:'https://channels.weixin.qq.com/platform/post/create'};
const read=(p,d)=>fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')):d;
function save(p,v){fs.writeFileSync(p+'.tmp',JSON.stringify(v,null,2));fs.renameSync(p+'.tmp',p)}
const log=(...s)=>{let l=[new Date().toLocaleString(),...s].join(' ');console.log(l);fs.appendFileSync('运行日志.txt',l+'\n')};
let ctx,tabs={},failed=false,step='启动',lastError='';
function stage(id,n,msg){
 step=msg;
 if(id!=='login')save(id+'/progress.json',{platform:n,step:msg,detail:lastError});
}
async function inspectFailure(v,n,e){
 failed=true;
 const p=tabs[n],msg=String(e.message||e).split('\n')[0];
 lastError=n+' · '+step+' · '+msg.slice(0,100);
 log(v,n,step,String(e.stack||e));
 if(p&&!p.isClosed()){
  const file=v+'/'+n+'-'+Date.now()+'.png';
  try{
   origin(p,n);
   if(!/login|passport|captcha/i.test(new URL(p.url()).pathname)){
    await p.screenshot({path:file,timeout:5000,mask:[p.locator('input[type=password],input[autocomplete=one-time-code]')]});
    log(v,n,'已保存现场截图',file);
   }
  }catch(err){log(v,n,'未保存截图',err.message.split('\n')[0])}
 }
 stage(v,n,'请查看失败页面；关闭专用窗口后再重试');
}
async function editor(p,selectors){
 const end=Date.now()+45000;
 while(Date.now()<end){
  if(p.isClosed())throw Error('页面已经关闭');
  for(const frame of p.frames()){
   if(frame!==p.mainFrame()&&!frame.url().startsWith(new URL(p.url()).origin+'/')&&!frame.url().startsWith('about:'))continue;
   for(const sel of selectors.split(',')){
    const el=frame.locator(sel).filter({visible:true}).first();
    if(await el.isEditable({timeout:350}).catch(()=>false))return el
   }
  }
  await sleep(350);
 }
 throw Error('未找到可编辑的输入框：'+selectors)
}
async function site(name){
 let p=tabs[name];if(!p||p.isClosed())p=tabs[name]=await ctx.newPage();
 p.setDefaultTimeout(35000);await p.goto(urls[name],{waitUntil:'domcontentloaded',timeout:60000});await p.bringToFront();return p
}
function origin(p,n){if(new URL(p.url()).origin!==new URL(urls[n]).origin)throw Error('需要登录或网页已跳转')}
const exact=(p,t)=>p.getByText(t,{exact:true}).filter({visible:true}).first();
async function field(p,sel,value){let f=await editor(p,sel);await f.fill(value);let val=await f.evaluate(e=>e.value??e.innerText);if(!val.includes(value.split('\n')[0]))throw Error('文案未写入');return f}
async function closeGuide(p){
 const portal=p.locator('#react-joyride-portal');
 const overlay=portal.locator('.react-joyride__overlay').first();
 for(let i=0;i<6&&await overlay.isVisible();i++){
  const dismiss=portal.locator('[data-action=skip],[data-action=close],[aria-label="关闭"],[aria-label="Close"]').or(portal.getByText(/^(跳过|结束引导|我知道了|完成|下一步|Skip)$/)).filter({visible:true}).first();
  if(await dismiss.isVisible())await dismiss.click({timeout:3000});else await p.keyboard.press('Escape');
  await overlay.waitFor({state:'hidden',timeout:600}).catch(()=>{});
 }
 if(await overlay.isVisible())throw Error('快手新手引导未关闭，请关闭引导后重试');
}
const biliTitle='input[placeholder*="标题"],textarea[placeholder*="标题"],.video-title input,.title-container input,.video-title textarea,.title-container textarea,input[aria-label="标题"]';
async function biliUpload(p,file,report=()=>{},limit=90000,fallbackAfter=12000){
 let started=false;
 const traffic=req=>{
  const u=new URL(req.url());
  if(/(^|\.)(bilibili\.com|biliupcdn\.com|bilivideo\.com)$/.test(u.hostname)&&(/preupload|upos/i.test(u.pathname)||req.method()==="POST"&&/upload/i.test(u.pathname)||req.method()==='PUT'))started=true;
 };
 p.on('request',traffic);
 try{
 await p.waitForLoadState('load',{timeout:8000}).catch(()=>{});
 if(limit>=90000)await sleep(1500);
 let fallback=false;

 const area=p.locator('.upload-area').filter({visible:true});
 const drag=await area.count()===1&&await p.getByText(/拖拽到此区域|拖拽视频|拖动视频/).filter({visible:true}).count()>0;
 const method=drag?'拖放':'文件选择框';
 const size=fs.statSync(file).size;
 if(!size)throw Error('成片为空');
 const alerts='[role=alert],.bili-message,.bili-notify,.el-message,.ant-message,.bcc-message,.message-error,.toast';
 let feedback='';
 const watch=async()=>{
  const messages=await p.locator(alerts).allInnerTexts().catch(()=>[]);
  const msg=messages.find(x=>/失败|出错|限制|稍后|不支持|验证|异常|重复|超出|登录|禁止|频繁/.test(x));
  if(msg)feedback=msg.replace(/https?:\S+/g,'').slice(0,100);
 };
 report('B站'+method+' · '+size+' 字节');
 if(drag){
  await area.drop({files:file},{timeout:15000});
 }else{
  await chooseBiliFile(p,file);
 }
 report('B站已通过'+method+'传入文件，等待页面响应');
 const start=Date.now();let phase='';
 while(Date.now()-start<limit){
  if(p.isClosed())throw Error('B站页面已关闭');
  await watch();
  if(feedback)throw Error('B站提示：'+feedback);
  for(const frame of p.frames()){
   if(frame!==p.mainFrame()&&!frame.url().startsWith(new URL(p.url()).origin+'/'))continue;
   const box=frame.locator(biliTitle).filter({visible:true}).first();
   if(await box.isEditable({timeout:180}).catch(()=>false)){report('B站稿件标题框已就绪');return}
  }
  const body=await p.locator('body').innerText({timeout:1000}).catch(()=> '');
  const reason=body.match(/上传失败|上传出错|请重新登录|文件格式不支持|文件已损坏|请完成验证|投稿次数已达上限/);
  if(reason)throw Error('B站提示：'+reason[0]);
  const next=/上传中|转码中|上传完成|上传成功|分P管理/.test(body)?'已有上传进度，等待稿件编辑器':/点击上传或将视频拖拽/.test(body)?'仍在初始上传页':'等待标题输入框';
  if(next!==phase){phase=next;report('B站'+phase)}
  if(next.startsWith('已有')||/上传中|上传完成|上传成功|转码|分P管理|\b\d+%|视频处理中/.test(body)||await p.locator('[role=progressbar]:visible').count())started=true;
  if(drag&&!fallback&&!started&&Date.now()-start>=fallbackAfter&&next==='仍在初始上传页'&&await exact(p,'上传视频').isVisible()){
   if(/验证|登录后投稿|请先登录|账号异常|上传受限/.test(body))throw Error('B站要求登录或验证，请检查投稿页面');
   fallback=true;
   report('B站未检测到上传请求或进度，改用文件选择框一次，保留已有草稿');
   await chooseBiliFile(p,file,()=>started);
  }
  await sleep(400);
 }
 throw Error('B站'+(fallback?'拖放和文件选择框均未进入编辑页':method+'后'+phase)+(fallback?'，已停止。':'，未重复上传。')+'请检查草稿及页面提示');
 }finally{p.off('request',traffic)}
}
async function chooseBiliFile(p,file,hasStarted=()=>false){
 const trigger=exact(p,'上传视频');
 await trigger.waitFor({timeout:30000});
 await trigger.scrollIntoViewIfNeeded();
 // Bilibili places a transparent click surface over its visible button.
 const surface=await trigger.evaluateHandle(el=>{
  const r=el.getBoundingClientRect();
  const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  if(!hit)return null;
  if(hit===el||el.contains(hit))return el;
  return hit.closest('.upload-area');
 });
 const target=surface.asElement();
 if(!target)throw Error('B站上传区被其他弹窗遮挡，请检查页面');
 const chooser=await (async()=>{
  try{
   const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:15000}),target.click({timeout:12000})]);
   return fc;
  }finally{await surface.dispose()}
 })();
 const accept=await chooser.element().getAttribute('accept')||'';
 if(accept&&!/video|mp4|mov|mkv|flv|\*\/\*/i.test(accept))throw Error('B站打开的不是视频选择框，已停止');
 if(!hasStarted()&&!await p.locator(biliTitle).filter({visible:true}).count())await chooser.setFiles(file);

}
async function upload(p,n,j){
 if(n==='B站'){
  origin(p,n);
  if(await p.getByText(/请先登录|登录后投稿|请完成验证/).filter({visible:true}).count())throw Error('请先在本组登录或验证B站账号');
 }
 await p.getByText(/上传视频|点击上传|拖拽视频|上传时长|选择视频/).first().waitFor({timeout:30000});origin(p,n);
 
 if(n==='B站')return biliUpload(p,path.resolve(assetDir(j),'video.mp4'),msg=>{stage(j.id,n,msg);log(j.id,n,msg)});
 let all=p.locator('input[type=file]'),target;
 for(let i=0;i<await all.count();i++){let a=await all.nth(i).getAttribute('accept')||'';if(/video|mp4/i.test(a)){target=all.nth(i);break}}
 if(!target){let [fc]=await Promise.all([p.waitForEvent('filechooser'),p.getByText(/^(上传视频|点击上传或将视频拖拽到此区域|拖拽视频到此或点击上传)$/).first().click()]);await fc.setFiles(path.resolve(assetDir(j),'video.mp4'));return}
 origin(p,n);await target.setInputFiles(path.resolve(assetDir(j),'video.mp4'));
}
function assetDir(j){const dir=j.aiDub?path.join('dubbed',j.id):j.id;return j.hasTitleBar===false&&!j.original?path.join(dir,'subtitles-only'):dir}
function platformCopy(n,j,title){
 if(typeof title!=='string'||!title.trim()||/[\r\n]/.test(title))throw Error('标题译文无效');
 if(!j.original&&(!j.author?.trim()||!j.url?.trim()))throw Error('缺少原作者或视频来源');
 const credit=j.original?'':['原作者：'+j.author+'（YouTube）','原视频：'+j.url,'',j.aiDub?'已获原作者授权。本视频使用 AI 中文配音，配有中文字幕，保留原作者水印。':'已获原作者授权。我为这段视频制作了中文翻译和字幕，保留了原声和原作者水印。',(j.hasTitleBar===false?'字幕':'中文标题')+'使用 AI 辅助翻译。欢迎在评论区指出翻译中值得商榷的地方。'].join('\n');
 if(n==='快手'||n==='视频号')return {title,caption:title};
 if(n==='B站')return {title,desc:credit||title};
 throw Error('未知平台');
}


function shortTitle(t){return t.replace(/[\p{P}\p{S}\s]+/gu,' ').trim()}
async function fillCoverSlot(p,slot,file){
 const chooser=p.waitForEvent('filechooser',{timeout:4000}).catch(()=>null);
 await slot.click({timeout:3000}).catch(()=>{});
 const fc=await chooser;
 if(fc){
  const accept=await fc.element().getAttribute('accept')||'';
  if(accept&&!/image|jpe?g|png|\*\/\*/i.test(accept))throw Error('封面选择框类型不符');
  await fc.setFiles(file);
 }else{
  if(!await slot.isVisible())return;
  const local=slot.locator('xpath=ancestor::*[.//input[@type="file"]][1]').locator('input[type=file][accept*="image"],input[type=file][accept*="jpg"]');
  if(await local.count()===1)await local.setInputFiles(file);
  else await slot.drop({files:file},{timeout:7000});
 }
}
async function finishCover(p,id,n,report=msg=>stage(id,n,msg)){
 const file=path.resolve(id,'bili-cover.jpg');
 if(!fs.statSync(file).size)throw Error('封面文件为空');
 const heading=exact(p,'封面制作');
 await heading.waitFor({timeout:30000});
 const modal=heading.locator('xpath=ancestor::*[.//*[normalize-space(.)="完成"] and .//*[normalize-space(.)="取消"]][1]');
 const scope=await modal.count()?modal:p;
 const empty=scope.getByText(/^(拖拽|拖动)图片或点击上传$/).filter({visible:true});
 const done=scope.getByRole('button',{name:/^完\s*成$/}).or(scope.getByText(/^\s*完\s*成\s*$/)).filter({visible:true}).last();
 report('准备首页推荐和个人空间封面');
 const first=scope.getByText(/^(上传封面|拖拽图片或点击上传|拖动图片或点击上传)$/).filter({visible:true}).first();
 await first.waitFor({timeout:15000});
 if(!await empty.count()){
  await fillCoverSlot(p,first,file);
  await sleep(1600);
 }
 for(let round=0;round<2;round++){
  if(!await heading.isVisible())return;
  for(let i=0;i<2;i++){
   const count=await empty.count();
   if(!count)break;
   report('补齐封面 · 还有 '+count+' 个比例未填');
   await fillCoverSlot(p,empty.first(),file);
   const end=Date.now()+15000;
   while(await empty.count()>=count&&Date.now()<end)await sleep(250);
   if(await empty.count()>=count)throw Error('封面上传后空位未消失，请检查图片格式和页面提示');
   await sleep(900);
  }
  if(await empty.count())throw Error('封面仍有空位，未确认');
  report('确认 4:3 和 16:9 封面');
  await done.click({timeout:25000});
  for(let i=0;i<80;i++){
   if(!await heading.isVisible()){report('封面制作已关闭');return}
   if(await empty.count())break;
   const err=scope.getByText(/封面上传失败|图片上传失败|封面保存失败|图片格式不支持/).filter({visible:true}).first();
   if(await err.isVisible())throw Error((await err.innerText()).slice(0,90));
   await sleep(250);
  }
  if(!await empty.count())break;
 }
 throw Error('封面制作仍未关闭，请检查两个比例的预览或保存提示');
}
function uploading(text){
 return /上传中|正在上传|正在处理|转码中|正在转码|等待上传中|正在合并|正在提交|发布中|投稿中|发表中/.test(text.replace(/不需等待上传完成/g,''))||
 /(?:^|\n)\s*(?:[0-9]|[1-9]\d)(?:\.\d+)?%\s*\n\s*[^\n]*\.mp4/i.test(text)
}
async function waitReady(p,n,id,button,again=false){
 let stable=0;
 for(let i=0;i<90;i++){
  origin(p,n);
  const t=await p.evaluate(()=>document.body.innerText);
  if(/上传失败|上传出错|请重新上传|请重新登录|请完成验证/.test(t))throw Error('请核查登录、验证或上传失败提示');
  if(/发表成功，|已成功发表|内容发布成功|投稿成功|稿件投递成功|发表成功|发布成功|已提交审核/.test(t))throw Error('检测到成功回执，停止重复操作');
  const b=exact(p,button);
  const busy=uploading(t)||await p.locator('[role=progressbar][aria-valuenow]:visible').evaluateAll(a=>a.some(e=>Number(e.getAttribute('aria-valuenow'))<Number(e.getAttribute('aria-valuemax')||100)));
  const enabled=!busy&&await b.isVisible()&&await b.isEnabled()&&!await b.evaluate(e=>!!e.closest('[disabled],[aria-disabled=true],.disabled,.is-disabled'));
  stable=enabled?stable+1:0;
  if(stable>=(again?1:2))return;
  stage(id,n,enabled?'上传状态稳定性检查，10 秒后复核':'等待上传及按钮可用，每 10 秒检查一次');
  await sleep(10000)
 }
 throw Error('已等待 15 分钟，上传或提交按钮仍未就绪')
}
async function confirmChannels(p){
 const dialog=p.locator('[role=dialog],.weui-desktop-dialog,.weui-dialog,.ant-modal').filter({visible:true}).filter({hasText:/确认发表该视频|确定发表该视频|确认发表此视频|确定发表此视频|是否确认发表|是否立即发表/}).first();
 if(!await dialog.isVisible())return false;
 const t=await dialog.innerText();
 if(/声明|授权|同意|协议|验证|风险|违规|付费|原创/.test(t))return false;
 const ok=dialog.getByText(/^(确定|确认|发表|立即发表|确认发表)$/).filter({visible:true});
 if(await ok.count()!==1)return false;
 await ok.click({timeout:4000});return true;
}
async function sendWhenReady({ready,click,result,retry,pause=sleep}){
 for(let i=0;i<4;i++){
  await ready(i);
  await click();
  const r=await result();
  if(r==='success')return;
  if(r!=='rejected')throw Error('回执不明确，停止自动重投');
  await retry();
  if(i===3)throw Error('已达 3 次自动重试上限');
  await pause(10000)
 }
}
async function originalOption(p,n,verify=false){
 if(n==='B站'){
  const box=p.locator('input[placeholder*="创作声明"]').filter({visible:true}).first();
  if(!verify){
   await box.click({timeout:5000}).catch(()=>box.locator('..').click());
   await p.getByText(/^(内容为)?(原创|自制)$/).filter({visible:true}).first().click({timeout:8000});
  }
  if(!/^(内容为)?(原创|自制)([：:].*)?$/.test((await box.inputValue()).trim()))throw Error('未确认自制声明');
 }else{
  const selected=p.locator('label:has(input:checked),[aria-checked=true],label:has([aria-checked=true])').filter({hasText:/^\s*(声明原创|原创声明|原创|自制|作品原创|我声明此作品为原创)\s*$/});
  if(!verify&&!await selected.count()){
   await p.getByText(/^(声明原创|原创声明|原创|自制|作品原创|我声明此作品为原创)$/).filter({visible:true}).first().click({timeout:8000});
   await selected.first().waitFor({state:'attached',timeout:3000}).catch(()=>{});
  }
  if(!await selected.count())throw Error('请人工核对原创声明，未自动提交');
 }
}
async function biliAI(p){
 const box=p.locator('input[placeholder*="创作声明"]').filter({visible:true}).first();
 await box.waitFor({timeout:12000});
 const selected=async()=>/^含AI生成内容$/i.test((await box.inputValue()).replace(/\s/g,''));
 if(await selected())return;
 const option=p.getByText(/^含\s*AI\s*生成内容$/i).filter({visible:true}).first();
 if(!await option.isVisible())await box.click({timeout:5000}).catch(()=>box.locator('..').click({timeout:4000}));
 await option.click({timeout:8000}).catch(()=>{throw Error('B站未找到「含AI生成内容」，已停止投稿')});
 for(let i=0;i<15;i++){if(await selected())return;await sleep(150)}
 throw Error('B站创作声明未保存，已停止投稿');
}
async function verifyCredit(p,j,field,n,title){
 const text=await field.evaluate(e=>e.value??e.innerText);
 if(n==='B站'?(!text.includes('原作者：'+j.author)||!text.includes(j.url)):text.trim()!==title.trim())throw Error('发布文案与平台要求不符，请检查标题或署名');
 const selected=p.locator('label:has(input:checked),[aria-checked=true],label:has([aria-checked=true])').filter({hasText:/原创|自制|转载/}).filter({visible:true});
 const values=await p.locator('input[placeholder*="创作声明"]').filter({visible:true}).evaluateAll(els=>els.map(e=>e.value.trim()));
 if(await selected.count()||values.some(v=>/原创|自制|转载/.test(v)))throw Error('平台已预选创作声明，请人工核对');
 if(n==='B站'){await biliAI(p);return}
 if(await p.locator('input[placeholder*="创作声明"]:required,input[placeholder*="创作声明"][aria-required=true]').filter({visible:true}).count()||await p.getByText(/请选择创作声明|创作声明为必填/).filter({visible:true}).count())throw Error('平台要求选择创作声明，请人工处理');
}
async function post(n,j,title,state,commit){
 stage(j.id,n,'打开投稿页');let p=await site(n);stage(j.id,n,'选择视频文件');await upload(p,n,j);stage(j.id,n,'填写标题及简介');
 const copy=platformCopy(n,j,title);title=copy.title;
 let desc=copy.desc,button,captionField;
 if(n==='B站'){
 await field(p,biliTitle,title);
 if(j.original){stage(j.id,n,'选择自制声明');await originalOption(p,n);if(j.aiDub)await biliAI(p)}else{stage(j.id,n,'选择含AI生成内容');await biliAI(p)}
 captionField=await field(p,'[contenteditable=true]',desc);
 stage(j.id,n,'填写标签');let tag=p.locator('input[placeholder*="创建标签"]').first();await tag.fill(j.original?'原创':'中文字幕');await tag.press('Enter');
 stage(j.id,n,'打开封面制作');
 if(!await exact(p,'封面制作').isVisible())await p.getByText(/^(添加封面|更换封面|修改封面|编辑封面)$/).filter({visible:true}).first().click();
 await finishCover(p,assetDir(j),n,msg=>stage(j.id,n,msg));
 button='立即投稿';
 }else if(n==='快手'){
 await closeGuide(p);
 captionField=await field(p,'[contenteditable=true],textarea[placeholder*="作品描述"]',copy.caption);
 button='发布';
 }else{
 captionField=await field(p,'textarea[placeholder*="描述"],[data-placeholder*="描述"][contenteditable],[contenteditable="true"],[contenteditable="plaintext-only"],[role="textbox"][contenteditable],body[contenteditable]',copy.caption);
 let short=p.locator('input[placeholder*="短标题"],input[placeholder*="概括"]').first();if(await short.isVisible()){
 const value=j.hasTitleBar===false?(shortTitle(title).slice(0,16).trim()||'中文字幕'):shortTitle(title);
 if(!value||value.length>16)throw Error('视频号短标题为空或超过16字，请人工核对');
 await short.fill(value);
 if(await short.inputValue()!==value)throw Error('短标题未正确写入');
 }
 stage(j.id,n,'视频标注：无需标注');
 const pick=exact(p,'选择视频标注');
 const ph=p.locator('input[placeholder*="选择视频标注"]').filter({visible:true}).first();
 if(await pick.isVisible()||await ph.isVisible()){
  await (await pick.isVisible()?pick:ph).click();
  const opt=exact(p,'无需标注');
  await opt.click({timeout:10000});
  await pick.waitFor({state:'hidden',timeout:8000});
 }else if(!await exact(p,'无需标注').isVisible()&&!await p.locator('input[value="无需标注"]').count()){
  throw Error('没有找到视频标注选项，请检查页面');
 }
 button='发表';
 }
 if(n!=='B站'){
 const img=p.locator('input[type=file][accept*="image"],input[type=file][accept*="jpg"]').first();
 if(await img.count() && await exact(p,'上传封面').isVisible()){
 await img.setInputFiles(path.resolve(assetDir(j),'cover.jpg'));
 const modal=p.locator('[role=dialog],.ant-modal').filter({visible:true}).last();
 if(await modal.isVisible())await modal.getByText(/^(确定|完成|保存|确认)$/).last().click()
 }}
 if(j.original&&n!=='B站')await originalOption(p,n);
 stage(j.id,n,'核对来源与发布按钮');
 let submit=p.getByRole('button',{name:button,exact:true}).filter({visible:true}).first();
 if(!await submit.isVisible())submit=exact(p,button);await submit.waitFor({timeout:45000});origin(p,n);
 if(n!=='B站'){
 const text=await captionField.evaluate(e=>e.value??e.innerText);
 if(text.trim()!==title.trim())throw Error('短标题校验失败');
 }
 if(await p.evaluate(()=>document.body.innerText).then(t=>/上传失败|上传出错|发布失败|请重新上传/.test(t)))throw Error('检测到上传或声明异常');
 if(await p.getByText(/发表成功，|已成功发表|内容发布成功|投稿成功|稿件投递成功|发表成功|发布成功|已提交审核/).filter({visible:true}).count())throw Error('已有历史回执');
 if(!j.original)await verifyCredit(p,j,captionField,n,title);
 await sendWhenReady({
  ready:async i=>{if(n==='快手')await closeGuide(p);await waitReady(p,n,j.id,button,i>0);origin(p,n);if(n==='快手')await closeGuide(p);if(j.original)await originalOption(p,n,true);else await verifyCredit(p,j,captionField,n,title);await submit.click({trial:true,timeout:10000})},
  click:async()=>{state[n]='待核对回执';commit();stage(j.id,n,'已点击，等待平台回执');await submit.click({timeout:10000})},
  result:async()=>{
   const success=p.getByText(/发表成功，|已成功发表|内容发布成功|投稿成功|稿件投递成功|发表成功|发布成功|已提交审核/).filter({visible:true}).first();
   const rejected=p.getByText(/请等待视频上传完成后再|视频尚未上传完成|请先完成视频上传|视频未上传完成|上传完成后才能|发布失败[，,:： ]*请稍后重试|投稿失败[，,:： ]*请稍后重试/).filter({visible:true}).first();
   let confirmed=false;
   const until=Date.now()+120000;
   do{
    if(await success.isVisible())return 'success';
    if(n==='视频号'&&!confirmed){
     origin(p,n);
     confirmed=await confirmChannels(p);
    }
    if(await rejected.isVisible())return 'rejected';
    if(p.isClosed())break;
    await sleep(500);
   }while(Date.now()<until);
   return 'unknown'
  },
  retry:async()=>{state[n]='需登录或检查页面';commit();stage(j.id,n,'平台明确拒绝，10 秒后重新检查上传状态')}
 });
 state[n]='已提交';commit();log(j.id,n,'已收到成功回执')
}
function pending(s,n){return !s[n]||s[n]==='需登录或检查页面'}
function retryTargets(s,only,targets=Object.keys(urls)){
 return Object.keys(urls).filter(n=>targets.includes(n)).filter(n=>only?n===only&&s[n]==='待核对回执':pending(s,n));
}
function groupPaths(g,v){
 if(!/^(default|[a-f0-9]{32})$/.test(g))throw Error('无效小组');
 return {folder:path.join(process.env.LOCALAPPDATA,'YouDubPublisher',g==='default'?'Edge':'Edge-'+g),file:v+(g==='default'?'/platforms.json':'/platforms-'+g+'.json')};
}
function publisherOptions(){
 return {channel:'msedge',headless:false,viewport:null,args:['--no-proxy-server']};
}
async function main(){
 const v=process.argv[2];
 if(v==='--check'){assert(!pending({快手:'待核对回执'},'快手'));assert(!pending({B站:'已提交'},'B站'));assert(pending({},'视频号'));return}
 if(v!=='login'&&!/^[a-zA-Z0-9_-]{11}$/.test(v))throw Error('无效参数')
 const g=process.argv.find(x=>x.startsWith('--group='))?.slice(8)??'default';
 const {folder,file}=groupPaths(g,v);
 const targets=process.argv.find(x=>x.startsWith('--targets='))?.slice(10).split(',')??Object.keys(urls);
 if(!targets.length||targets.some(n=>!Object.hasOwn(urls,n)))throw Error('发布平台无效');
 const only=process.argv.find(x=>x.startsWith('--confirmed-only='))?.slice('--confirmed-only='.length);
 if(v!=='login'&&!retryTargets(read(file,{}),only,targets).length){
  const msg='没有可重试的平台，请核对平台回执';
  log(v,msg);save(v+'/progress.json',{step:msg,detail:msg});return;
 }

 ctx=await chromium.launchPersistentContext(folder,publisherOptions());
 try{
 if(v==='login'){
 const done=new Promise(r=>ctx.once('close',r));
 await Promise.all(Object.keys(urls).map(n=>site(n).catch(e=>log(n,e.stack))));await done;return
 }
 let j=read(v+'/ready-'+g+'.json',null)||read(v+'/ready.json',null);j.id=v;
 if(j.original){
  assert(!j.url&&!j.author&&v==='O'+j.hash.slice(0,10));
  const h=require('crypto').createHash('sha256');
  for await(const chunk of fs.createReadStream(v+'/video.mp4'))h.update(chunk);
  assert(h.digest('hex')===j.hash);
  if(j.aiDub){
   const dubbed=require('crypto').createHash('sha256');
   for await(const chunk of fs.createReadStream(path.join(assetDir(j),'video.mp4')))dubbed.update(chunk);
   assert(dubbed.digest('hex')===j.dubHash);
  }
 }else assert(typeof j.author==='string' && j.author.trim() && !/^(NA|none|null)$|[\r\n]/i.test(j.author) && j.url==='https://www.youtube.com/shorts/'+v && v!=='AGwhaywRfrY');
 let f=file,s=read(f,{}),commit=()=>save(f,s);
 for(let n of retryTargets(s,only,targets)){
 try{await post(n,j,j.title,s,commit)}
 catch(e){if(pending(s,n))s[n]='需登录或检查页面';commit();await inspectFailure(v,n,e)}
 }
 }finally{
  if(failed && !process.argv.includes('--queue') && ctx.pages().length){
   stage(v,'','有平台未完成，已保留现场。请勿手动重复提交；查看后关闭专用 Edge 窗口。');
   log(v,'任务未全部完成，保留专用窗口供检查；关闭整个专用窗口后可重试。');
   await new Promise(resolve=>{ctx.once('close',resolve);if(!ctx.pages().length)resolve()});
  }else await ctx.close().catch(()=>{});
 }
}
module.exports={assetDir,publisherOptions,groupPaths,retryTargets,biliAI,closeGuide,biliUpload,confirmChannels,pending,verifyCredit,originalOption,shortTitle,platformCopy,uploading,sendWhenReady,finishCover};
if(require.main===module)main().catch(e=>{
 const detail=String(e.stack||e.message||e);
 console.error(detail);log('程序退出',detail);process.exitCode=1
})
