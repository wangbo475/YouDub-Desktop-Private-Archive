import json,sys,sqlite3,re,subprocess as sp,os,shutil
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from PIL import Image,ImageDraw,ImageFont,ImageStat
root=Path(__file__).resolve().parent

home=root.parent
ffpath=next((home/'runtime/ffmpeg').rglob('ffmpeg.exe'))
yt=root/'yt-dlp.exe'
def ff(*args):sp.run([str(ffpath),'-hide_banner','-loglevel','error','-y',*args],check=True,creationflags=sp.CREATE_NO_WINDOW)
def ident(url):
 u=urlparse(url)
 if u.hostname not in ('www.youtube.com','youtube.com','m.youtube.com','youtu.be'):return ''
 v=parse_qs(u.query).get('v',[''])[0] if u.path=='/watch' else u.path.rstrip('/').split('/')[-1]
 return v if re.fullmatch('[A-Za-z0-9_-]{11}',v) else ''
def jobs():
 known=json.loads((root/'sources.json').read_text('utf8'))
 with sqlite3.connect((home/'youdub.sqlite').as_uri()+'?mode=ro',uri=True) as db:
  for task,raw in db.execute("select id,runtime_inputs_json from tasks where status='succeeded' and document_id='user.authorized-shorts-zh' order by updated_at desc"):
   url=json.loads(raw).get('download',{}).get('url','');v=ident(url)
   if not v or v=='AGwhaywRfrY':continue
   folder=home/'tasks'/task
   try:
    idx=json.loads((folder/'artifacts.json').read_text('utf8'))
    src=Path(idx['export:video']['path']).resolve()
    meta=json.loads((folder/'nodes/download/stage_result.json').read_text('utf8'))['outputs']['metadata']
    if ident(meta['sourceUrl'])!=v or not src.is_relative_to(folder.resolve()) or not src.is_file():continue
   except (OSError,ValueError,KeyError):continue
   yield dict(id=v,src=str(src),url='https://www.youtube.com/shorts/'+v,author=known.get(v,''),duration=meta.get('duration',0),task=task)
def valid_author(name):
 return isinstance(name,str) and name.strip().lower() not in ('','na','none','null') and not re.search(r'[\r\n]',name)
def getchannel(v):
 cmd=[str(yt),'--ignore-config','--no-playlist','--skip-download','--socket-timeout','15','--retries','1','--encoding','utf-8','--print','%(uploader_id,channel,uploader)s']
 proxy=json.loads((Path(os.environ['APPDATA'])/'YouDub/config.json').read_text('utf8')).get('proxy_url')
 if proxy:cmd+=['--proxy',proxy]
 try:name=sp.check_output(cmd+['https://www.youtube.com/watch?v='+v],timeout=100,text=True,encoding='utf8',creationflags=sp.CREATE_NO_WINDOW).strip()
 except (OSError,sp.SubprocessError) as e:raise ValueError('读取作者失败，请检查视频链接、网络和代理设置') from e
 if not valid_author(name):raise ValueError('无法识别视频作者，已暂停')
 return name
def title_band(frames):
 from statistics import median
 w,h=frames[0].size
 bands=[]
 for im in frames:
  m=im.convert('L').resize((180,h))
  if sum(v>215 for v in m.crop((0,0,180,5)).get_flattened_data())>760:
   low=m.resize((90,h))
   rows=[sum(v>215 for v in low.crop((0,y,90,y+1)).get_flattened_data()) for y in range(int(h*.49))]
   end=next((y for y in range(len(rows)-30) if max(rows[y:y+30])<22),0)
   if end<h*.07:continue
   bands.append((0,end))
   continue
  white=[]
  for y in range(int(h*.53)):
   row=list(m.crop((0,y,180,y+1)).get_flattened_data())
   white.append(sum(v>242 for v in row[:6]+row[-6:])>=9 or (sum(v>210 for v in row)>64 and sum(v>210 for v in row[:6]+row[-6:])>=9))
  runs=[];start=None;last=-1
  for y,ok in enumerate(white):
   if not ok:continue
   if start is None:start=y
   elif y-last>max(5,int(h*.008)):
    runs.append((start,last+1));start=y
   last=y
  if start is not None:runs.append((start,last+1))
  candidates=[(a,b) for a,b in runs if a<h*.23 and b-a>=h*.065 and b<len(white)-2 and sum(white[a:b])>.78*(b-a)]
  if not candidates:continue
  bands.append(candidates[0])
 # A bright cut can hide the lower edge. Require agreement in three samples;
 # OCR below still checks all four crops, including the outlier.
 if len(bands)<3:raise ValueError('至少需要三个采样画面能识别白色标题栏')
 bands=max(([b for b in bands if abs(b[0]-a[0])<=6 and abs(b[1]-a[1])<=6] for a in bands),key=len)
 if len(bands)<3:raise ValueError('标题区位置变化，请检查画面')
 starts,ends=zip(*bands)
 if max(starts)-min(starts)>6 or max(ends)-min(ends)>6:raise ValueError('标题区位置变化，请检查画面')
 return round(median(starts)),round(median(ends))
def prepare(j):
 d=root/j['id'];d.mkdir(exist_ok=True)
 if not j['author']:j['author']=getchannel(j['id'])
 if not valid_author(j['author']):raise ValueError('缺少原作者署名')
 if not 0<float(j['duration'])<=300:raise ValueError('仅处理五分钟内的短视频')
 frames=[]
 for i,t in enumerate([.12,.33,.58,.86]):
  f=d/f'f{i}.jpg';ff('-ss',str(t*j['duration']),'-i',j['src'],'-frames:v','1','-vf','scale=720:-2','-q:v','2',f)
  frames.append(Image.open(f).convert('RGB'))
 w,h=frames[0].size
 top,end=title_band(frames)
 panel=Image.new('RGB',(w*2,(end-top)*2),'white')
 for i,im in enumerate(frames):panel.paste(im.crop((0,top,w,end)),((i%2)*w,(i//2)*(end-top)))
 panel.save(d/'title.jpg',quality=95)
 texts=[]
 checked=d/'verified-title.txt'
 verified=checked.read_text('utf-8-sig').strip() if checked.is_file() else ''
 for i in range(4):
  crop=d/f'top{i}.png'
  frames[i].crop((0,top,w,end)).save(crop)
  text=verified or sp.check_output(['powershell.exe','-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned','-File',str(root/'ocr.ps1'),str(crop)],encoding='utf8',timeout=40,creationflags=sp.CREATE_NO_WINDOW)
  texts.append(' '.join(text.split()))
 from difflib import SequenceMatcher
 norm=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
 if not 3<=len(norm(texts[0]))<=180 or any(SequenceMatcher(None,norm(t),norm(texts[0])).ratio()<.90 for t in texts):raise ValueError('标题无法识别或随时间变化，请手动检查')
 j['original']=max(texts,key=texts.count)
 j.update(top=top,end=end,w=w,h=h)
 (d/'job.json').write_text(json.dumps(j,ensure_ascii=False),'utf8')
 return j
def make(v,title):
 d=root/v;j=json.loads((d/'job.json').read_text('utf8'))
 if not re.fullmatch(r'[\u4e00-\u9fffA-Za-z0-9，。！？、：·“”《》… ]{2,22}',title) or not re.search('[\u4e00-\u9fff]',title):raise ValueError('中文标题格式错误')
 w,h,end=j['w'],j['h'],j['end']
 top=j.get("top",0)
 layer=Image.new('RGBA',(w,h));draw=ImageDraw.Draw(layer);draw.rectangle((0,top,w-1,end-1),fill='white')
 lines=[title] if len(title)<=11 else [title[:(len(title)+1)//2],title[(len(title)+1)//2:]]
 size=min(70,int(.93*w/max(map(len,lines))),int((end-top)/(len(lines)*1.35)))
 font=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',size)
 for i,line in enumerate(lines):
  y=end-size*(.78+(len(lines)-i-1)*1.2)
  if top:y=(top+end)/2+(i-(len(lines)-1)/2)*size*1.2
  for k,ch in enumerate(line):draw.text((w/2+(k-(len(line)-1)/2)*size,y),ch,font=font,fill='#dd2323' if i==len(lines)-1 and k>=len(line)-3 else '#121212',anchor='mm')
 layer.save(d/'layer.png')
 cover=d/'f2.jpg'
 raw=home/'tasks'/j['task']/'nodes/download/source.mp4'
 if raw.exists():
  clean=d/'cover-source.jpg'
  ff('-ss',str(j['duration']*.58),'-i',raw,'-frames:v','1','-vf','scale=720:-2','-q:v','2',clean)
  if clean.exists() and Image.open(clean).size==layer.size:cover=clean
 Image.alpha_composite(Image.open(cover).convert('RGBA'),layer).convert('RGB').save(d/'cover.jpg',quality=96)
 ff('-i',j['src'],'-i',d/'layer.png','-filter_complex','[0:v]scale=1080:-2[base];[1:v]scale=1080:-2[t];[base][t]overlay=0:0[v]','-map','[v]','-map','0:a?','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',d/'temp.mp4')
 info=json.loads(sp.check_output([str(ffpath.with_name('ffprobe.exe')),'-v','error','-show_entries','stream=codec_type:format=duration','-of','json',d/'temp.mp4']))
 if abs(float(info['format']['duration'])-j['duration'])>2 or not {'video','audio'}<={s['codec_type'] for s in info['streams']}:raise ValueError('音视频校验失败')
 (d/'temp.mp4').replace(d/'video.mp4')
 (d/'发布文案.txt').write_text('快手、视频号\n'+title+'\n\nB站\n'+title+'\n原作者：'+j['author']+'（YouTube）\n原视频：'+j['url']+'\n\n已获原作者授权。我为这段视频制作了中文翻译和字幕，保留了原声和原作者水印。\n中文标题使用 AI 辅助翻译。欢迎在评论区指出翻译中值得商榷的地方。','utf8')



def bili_cover(v):
 from PIL import ImageOps,ImageFilter
 d=root/v
 j=json.loads((d/'ready.json').read_text('utf8'))
 src=home/'tasks'/j['task']/'nodes/download/cover.jpg'
 dest=d/'bili-cover.jpg'
 raw=Image.open(src if src.exists() else d/'cover.jpg').convert('RGB')
 if raw.width/raw.height>1.65:
  canvas=ImageOps.fit(raw,(1280,720))
  # Find the bright central title block on the downloaded thumbnail.
  small=canvas.convert('L').resize((160,180))
  pixels=small.load()
  white=[y for y in range(90) if sum(pixels[x,y]>202 for x in range(54,106))>=18]
  if white and min(white)<18:
   last=white[0]
   for y in white:
    if y-last>10:break
    last=y
   end=min(396,(last+1)*4+3)
   draw=ImageDraw.Draw(canvas)
   draw.rectangle((0,0,1279,end-1),fill='white')
   title=j['title'];size=min(82,int(900/len(title)),int(end*.68))
   font=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',size)
   for i,ch in enumerate(title):
    draw.text((640+(i-(len(title)-1)/2)*size,end/2),ch,font=font,fill='#cf1d22' if i>=len(title)-3 else '#121212',anchor='mm')
  else:canvas=None
 else:canvas=None
 if canvas is None:
  im=Image.open(d/'cover.jpg').convert('RGB')
  meta=json.loads((d/'job.json').read_text('utf8'))
  im=im.crop((0,meta.get('top',0),im.width,im.height))
  canvas=ImageOps.fit(im,(1280,720)).filter(ImageFilter.GaussianBlur(30))
  mid=ImageOps.contain(im,(936,720));canvas.paste(mid,((1280-mid.width)//2,0))
 canvas.save(dest,quality=96)
