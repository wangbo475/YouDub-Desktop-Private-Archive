import json,sys,sqlite3,re,subprocess as sp,os,shutil
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from PIL import Image,ImageDraw,ImageFont,ImageStat
root=Path(__file__).resolve().parent

home=root.parent
ffpath=next((home/'runtime/ffmpeg').rglob('ffmpeg.exe'))
def ff(*args):sp.run([str(ffpath),'-hide_banner','-loglevel','error','-y',*args],check=True,creationflags=sp.CREATE_NO_WINDOW)
def ident(url):
 u=urlparse(url)
 if u.hostname not in ('www.youtube.com','youtube.com','m.youtube.com','youtu.be'):return ''
 v=parse_qs(u.query).get('v',[''])[0] if u.path=='/watch' else u.path.rstrip('/').split('/')[-1]
 return v if re.fullmatch('[A-Za-z0-9_-]{11}',v) else ''
def jobs(ai_dub=False):
 known=json.loads((root/'sources.json').read_text('utf8'))
 with sqlite3.connect((home/'youdub.sqlite').as_uri()+'?mode=ro',uri=True) as db:
  for task,raw in db.execute("select id,runtime_inputs_json from tasks where status='succeeded' and document_id=? order by updated_at desc",('user.quick-video-dubbing-zh' if ai_dub else 'user.authorized-shorts-zh',)):
   url=json.loads(raw).get('download',{}).get('url','');v=ident(url)
   if not v or v=='AGwhaywRfrY':continue
   folder=home/'tasks'/task
   try:
    idx=json.loads((folder/'artifacts.json').read_text('utf8'))
    src=Path(idx['export:video']['path']).resolve()
    meta=json.loads((folder/'nodes/download/stage_result.json').read_text('utf8'))['outputs']['metadata']
    if ident(meta['sourceUrl'])!=v or not src.is_relative_to(folder.resolve()) or not src.is_file():continue
   except (OSError,ValueError,KeyError):continue
   yield dict(id=v,src=str(src),url='https://www.youtube.com/shorts/'+v,author=known.get(v) or meta.get('author',''),duration=meta.get('duration',0),task=task)
def valid_author(name):
 return isinstance(name,str) and name.strip().lower() not in ('','na','none','null') and not re.search(r'[\r\n]',name)
def title_band(frames):
 try:return _legacy_band(frames)
 except ValueError as original:
  try:return _inset_band(frames)
  except ValueError:pass
  # A coloured but very bright scene can fool a grayscale detector.
  from statistics import median
  edges=[]
  for frame in frames:
   h=frame.height
   pixels=list(frame.crop((0,0,frame.width,int(h*.53))).convert('RGB').resize((90,int(h*.53))).get_flattened_data())
   white=[sum(min(p)>240 for p in pixels[i:i+90]) for i in range(0,len(pixels),90)]
   if max(white[:15])<78:continue
   for y in range(max(15,int(h*.08)),len(white)-60):
    if min(white[y-10:y])>=55 and max(white[y:y+60])<=48 and min(white[:y-10])<50:
     edges.append(y);break
  if len(edges)==4 and max(edges)-min(edges)<=4:return 0,round(median(edges))
  raise original from None

def _inset_band(frames):
 # Ignore narrow side borders. Require white padding both above and below ink.
 from statistics import median
 bands=[]
 for frame in frames:
  w,h=frame.size
  m=frame.crop((w//10,0,w-w//10,int(h*.53))).convert('L').resize((120,int(h*.53)))
  data=list(m.get_flattened_data())
  rows=[data[i:i+120] for i in range(0,len(data),120)]
  white=[sum(v>=225 for v in row) for row in rows]
  ink=[sum(v<125 for v in row) for row in rows]
  start=0
  for y,v in enumerate(white):
   if v>=66:continue
   if (start<h*.23 and y-start>=h*.065 and y+8<len(rows)
       and min(white[start:start+6]+white[y-6:y])>=112
       and max(white[y:y+8])<66 and sum(x>=3 for x in ink[start:y])>=9):
    bands.append((start,y));break
   start=y+1
 if len(bands)!=4 or any(max(a)-min(a)>4 for a in zip(*bands)):raise ValueError('内缩标题栏不稳定')
 return round(median(x for x,y in bands)),min(y for x,y in bands)

def _legacy_band(frames):
 try:return _standard_band(frames)
 except ValueError:
  # Bright sky can merge with a white header. Look for an abrupt,
  # sustained edge after a blank strip below the text.
  edges=[]
  for frame in frames:
   h=frame.height
   m=frame.convert('L').resize((90,h))
   pixels=list(m.crop((0,0,90,int(h*.49))).get_flattened_data())
   rows=[sum(v>245 for v in pixels[i:i+90]) for i in range(0,len(pixels),90)]
   if min(rows[:5])<80:continue
   for y in range(max(12,int(h*.07)),len(rows)-20):
    if min(rows[y-10:y])>83 and max(rows[y:y+20])<45 and min(rows[:y-10])<75:
     edges.append(y);break
  for edge in edges:
   cluster=[x for x in edges if edge<=x<=edge+3]
   if len(cluster)>=3:return 0,min(cluster)
  raise

def _standard_band(frames):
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
def _ocr_file(crop):
 return sp.check_output(['powershell.exe','-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned','-File',str(Path(__file__).resolve().parent/'ocr.ps1'),str(crop)],encoding='utf8',timeout=40,creationflags=sp.CREATE_NO_WINDOW)

def _read_title(crops,d,verified):
 from difflib import SequenceMatcher
 from PIL import ImageOps
 from tempfile import TemporaryDirectory
 norm=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
 def agree(texts):
  return 3<=len(norm(texts[0]))<=180 and all(SequenceMatcher(None,norm(t),norm(texts[0])).ratio()>=.90 for t in texts)
 for i,im in enumerate(crops):im.save(d/f'top{i}.png')
 if verified:
  text=' '.join(verified.split())
  if not 3<=len(norm(text))<=180:raise ValueError('请检查手动校对的标题')
  return text,'人工校对'
 with TemporaryDirectory(dir=d) as tmp:
  for mode in ('原图','灰度放大','黑白增强'):
   texts=[]
   for i,im in enumerate(crops):
    path=d/f'top{i}.png'
    if mode!='原图':
     enhanced=ImageOps.autocontrast(im.convert('L')).resize((im.width*2,im.height*2),Image.Resampling.LANCZOS)
     if mode=='黑白增强':enhanced=enhanced.point(lambda v:255 if v>165 else 0)
     path=Path(tmp)/f'{i}.png'
     enhanced.save(path)
    try:text=' '.join(_ocr_file(path).split())
    except (sp.CalledProcessError,sp.TimeoutExpired) as exc:
     raise ValueError('Windows 文字识别执行失败或超时，请检查 OCR 组件') from exc
    texts.append(text)
   if agree(texts):return max(texts,key=texts.count),mode
 raise ValueError('原图、灰度放大和黑白增强均未得到一致标题，请检查四帧对照图 title.jpg')

def prepare(j):
 d=root/j['id'];d.mkdir(exist_ok=True)
 if not j.get('author'):j['author']='见下方原视频链接'
 if not valid_author(j['author']):raise ValueError('缺少原作者署名')
 if not 0<float(j['duration'])<=300:raise ValueError('仅处理五分钟内的短视频')
 frames=[]
 for i,t in enumerate([.12,.33,.58,.86]):
  f=d/f'f{i}.jpg';ff('-ss',str(t*j['duration']),'-i',j['src'],'-frames:v','1','-vf','scale=720:-2','-q:v','2',f)
  frames.append(Image.open(f).convert('RGB'))
 w,h=frames[0].size
 import hashlib
 signature=hashlib.sha256(b''.join(im.tobytes() for im in frames)).hexdigest()
 cache={}
 try:
  previous=json.loads((d/'job.json').read_text('utf8'))
  if isinstance(previous,dict) and previous.get('frameHash')==signature and previous.get('w')==w and previous.get('h')==h and 0<=previous['top']<previous['end']<=h*.53 and previous.get('original'):
   if '№' not in previous['original']:cache=previous
 except (OSError,ValueError,KeyError,TypeError):pass
 if cache:top,end=cache['top'],cache['end']
 else:
  try:top,end=title_band(frames)
  except ValueError:
   # No stable on-screen title is available. Use the actual source metadata,
   # and add a separate header above the untouched original picture.
   metadata=json.loads((home/'tasks'/j['task']/'nodes/download/stage_result.json').read_text('utf8'))['outputs']['metadata']
   source_title=' '.join(str(metadata.get('title') or '').split())
   if ident(metadata.get('sourceUrl',''))!=j['id'] or not 3<=len(source_title)<=180:
    raise ValueError('No reliable source title for an added header')
   if re.fullmatch(r'(?:[#@＃]\\S+\\s*)+',source_title):
    raise ValueError('原视频只有标签，未检测到稳定标题栏。可选无标题栏仅翻译字幕')
   header=max(72,min(160,round(h*.18/4)*4))
   j.update(original=source_title,titleMethod='source metadata; added header',headerMode='added',frameHash=signature,top=0,end=header,w=w,h=h+header)
   (d/'job.json').write_text(json.dumps(j,ensure_ascii=False),'utf8')
   return j
 panel=Image.new('RGB',(w*2,(end-top)*2),'white')
 for i,im in enumerate(frames):panel.paste(im.crop((0,top,w,end)),((i%2)*w,(i//2)*(end-top)))
 panel.save(d/'title.jpg',quality=95)
 checked=d/'verified-title.txt'
 verified=checked.read_text('utf-8-sig').strip() if checked.is_file() else ''
 correction=d/'checked-translation.json'
 if correction.exists():
  fix=json.loads(correction.read_text('utf8'))
  if fix.get('frameHash')==signature and not verified and (top,end)==(fix['top'],fix['end']):
   verified=fix['original']
   j['checkedTranslation']=normalize_title(fix['title'])
 if cache and not verified and cache.get('titleMethod')!='人工校对':
  j.update(original=cache['original'],titleMethod='相同画面复用')
 else:
  j['original'],j['titleMethod']=_read_title([im.crop((0,top,w,end)) for im in frames],d,verified)
 j['original']=re.sub(r'(?i)\b(hi|hello|hey)\s+№\s+(?=himself|herself|myself|them|him|her|me\b)',r'\1 to ',j['original'])
 if not verified and ('@' in j['original'] or '＠' in j['original']):
  try:
   data=json.loads((home/'tasks'/j['task']/'nodes/download/stage_result.json').read_text('utf8'))['outputs']['metadata']
   if ident(data['sourceUrl'])==j['id']:
    clean=_repair_emoji_tail(j['original'],data.get('title'))
    if clean!=j['original']:j.update(original=clean,titleMethod='原视频标题核对表情')
  except (OSError,ValueError,KeyError,TypeError):pass
 j['frameHash']=signature
 j.update(top=top,end=end,w=w,h=h)
 (d/'job.json').write_text(json.dumps(j,ensure_ascii=False),'utf8')
 return j
# Remove emoji clusters and presentation marks before measuring the rendered title.
_title_emoji=re.compile(
 r'([0-9])\ufe0f?\u20e3|[#*]\ufe0f?\u20e3|'
 r'[\U0001f000-\U0001faff\U000e0020-\U000e007f\u2600-\u27bf'
 r'\u231a\u231b\u23e9-\u23f3\u23f8-\u23fa\u2b50\u2b55\u200d\ufe0e\ufe0f]+')
def _clean_title(text):
 text=_title_emoji.sub(lambda m:m.group(1) or '',text)
 return re.sub(r' +(?=[，。！？、：；）”’])','', ' '.join(text.split()))

def _repair_emoji_tail(ocr,source):
 if not isinstance(source,str):return ocr
 source=source.strip()
 suffix=re.search(r'[\U0001f000-\U0001faff\u2600-\u27bf\ufe0f\u200d\s]+$',source)
 if not suffix or not _title_emoji.search(suffix[0]):return ocr
 prefix=source[:suffix.start()].strip()
 match=re.fullmatch(r'(.+?)\s+[@＠]([^\r\n]{1,12})',ocr)
 if not match or len(prefix)<6 or '@' in prefix or '＠' in prefix:return ocr
 if re.fullmatch(r'[A-Za-z0-9_.-]+',match[2]):return ocr
 norm=lambda t:' '.join(t.casefold().split())
 return prefix if norm(match[1])==norm(prefix) else ocr

def normalize_title(text):
 if not isinstance(text,str):raise ValueError('翻译结果没有有效的标题文本')
 title=_clean_title(text).translate(str.maketrans('?!,:;()','？！，：；（）'))
 title=re.sub(r'"([^"]*)"',r'“\1”',title)
 if not 2<=len(title)<=22:raise ValueError(f'中文标题共{len(title)}字，需要2至22字：{title[:40]}')
 if not re.search(r'[\u4e00-\u9fff]',title):raise ValueError('标题译文缺少中文：'+title)
 bad=re.search(r"[^一-鿿A-Za-z0-9，。！？、：·“”《》… ；（）‘’—.%％\-']",title)
 if bad:raise ValueError('标题含不支持的字符 '+repr(bad.group())+'：'+title)
 return title
def make(v,title):
 d=root/v;j=json.loads((d/'job.json').read_text('utf8'))
 title=normalize_title(title)
 w,h,end=j['w'],j['h'],j['end']
 top=j.get("top",0)
 added=j.get('headerMode')=='added'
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
  if clean.exists() and Image.open(clean).size==(w,h-end if added else h):cover=clean
 canvas=Image.open(cover).convert('RGBA')
 if added:
  padded=Image.new('RGBA',(w,h),'white')
  padded.paste(canvas,(0,end))
  canvas=padded
 Image.alpha_composite(canvas,layer).convert('RGB').save(d/'cover.jpg',quality=96)
 filter_graph=f'[0:v]scale={w}:{h-end},pad={w}:{h}:0:{end}:white,scale=1080:-2[base];[1:v]scale=1080:-2[t];[base][t]overlay=0:0[v]' if added else '[0:v]scale=1080:-2[base];[1:v]scale=1080:-2[t];[base][t]overlay=0:0[v]'
 ff('-i',j['src'],'-i',d/'layer.png','-filter_complex',filter_graph,'-map','[v]','-map','0:a?','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',d/'temp.mp4')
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
 if raw.width/raw.height>1.65 and json.loads((d/'job.json').read_text('utf8')).get('headerMode')!='added':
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

def subtitles_only(job):
 """Keep the workflow's subtitled export byte-for-byte, without a title overlay."""
 from PIL import ImageOps,ImageFilter
 import tempfile
 v=job['id']
 dest=root/v/'subtitles-only'
 dest.mkdir(parents=True,exist_ok=True)
 source=Path(job['src'])
 data=json.loads((home/'tasks'/job['task']/'nodes/download/stage_result.json').read_text('utf8'))['outputs']['metadata']
 if ident(data.get('sourceUrl',''))!=v:raise ValueError('下载来源与视频不匹配')
 author=job.get('author') or '见下方原视频链接'
 if not valid_author(author):raise ValueError('缺少原作者署名')
 title=_clean_title(str(data.get('title') or ''))
 if title in (v,'source','source.mp4') or not re.search(r'[^\W_]',title):
  title=('中文字幕' if not job.get('author') else author+' 中文字幕')
 title=title[:60].strip()
 info=json.loads(sp.check_output([str(ffpath.with_name('ffprobe.exe')),'-v','error','-show_entries','stream=codec_type:format=duration','-of','json',str(source)],creationflags=sp.CREATE_NO_WINDOW))
 duration=float(info['format']['duration'])
 if not 0<duration<=300 or not {'video','audio'}<={s['codec_type'] for s in info['streams']}:raise ValueError('请检查成片音视频及五分钟时长限制')
 with tempfile.TemporaryDirectory(dir=dest) as tmp:
  stage=Path(tmp)
  shutil.copyfile(source,stage/'video.mp4')
  ff('-ss',str(duration*.45),'-i',str(source),'-frames:v','1','-q:v','2',stage/'cover.jpg')
  with Image.open(stage/'cover.jpg') as raw:
   im=raw.convert('RGB')
  canvas=ImageOps.fit(im,(1280,720)).filter(ImageFilter.GaussianBlur(30))
  mid=ImageOps.contain(im,(1280,720))
  canvas.paste(mid,((1280-mid.width)//2,(720-mid.height)//2))
  canvas.save(stage/'bili-cover.jpg',quality=96)
  (stage/'发布文案.txt').write_text(f"快手、视频号\n{title}\n\nB站\n{title}\n原作者：{author}（YouTube）\n原视频：{job['url']}\n\n已获原作者授权。我为这段视频制作了中文翻译和字幕，保留了原声和原作者水印。\n字幕使用 AI 辅助翻译。欢迎在评论区指出翻译中值得商榷的地方。",'utf8')
  for f in list(stage.iterdir()):f.replace(dest/f.name)
 return dict(title=title,author=author,url=job['url'],task=job['task'],hasTitleBar=False)
