from movie import *
import subprocess as sp
site=Path('sites/player-guide/dist')
timeline=[];chapters=[];pos=0;meta=';FFMETADATA1\ntitle=LIMITBREAK | The iPhone player guide\n';srt=''
for n in range(1,11):
 start=pos
 rows=contents(n)
 info=dict(title=names[n],summary=lead[n],steps=[])
 for r in rows:
  a=pos
  pos+=round(r['time']*FPS)
  line=(r['title']+'. ' if 'title'in r else '')+r['text']
  srt+=str(len(timeline)+1)+'\n'+stampTime(a)+' --> '+stampTime(pos)+'\n'+line+'\n\n'
  info['steps'].append([round((a-start)/FPS,3),line])
  timeline.append((a,pos,line))
 info.update(duration=round((pos-start)/FPS,3),time=stampTime(start)[:8])
 chapters.append(info)
 meta+=f'[CHAPTER]\nTIMEBASE=1/24\nSTART={start}\nEND={pos}\ntitle={n:02d}  {names[n]}\n'
 print(n,stampTime(start),names[n],flush=True)
 card(n,rows[0]).resize((540,960),Image.Resampling.LANCZOS).save(site/f'poster{n}.jpg',quality=91)
(root/'meta.txt').write_text(meta,encoding='utf8')
(root/'list.txt').write_text(''.join(f"file 'part{n}.mp4'\n" for n in range(1,11)))
(site/'chapters.js').write_text('const chapters='+json.dumps(chapters,ensure_ascii=False),encoding='utf8')
(out/'LIMITBREAK.srt').write_text(srt,encoding='utf8')
def run(*opts):
 sp.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y',*map(str,opts)],check=True)
run('-f','concat','-safe',0,'-i',root/'list.txt','-f','ffmetadata','-i',root/'meta.txt','-map','0:v:0','-map_metadata',1,'-map_chapters',1,'-c:v','copy','-movflags','+faststart',out/'LIMITBREAK.mp4')
print('Full video',len(timeline),'cues',stampTime(pos),flush=True)
from concurrent.futures import ThreadPoolExecutor
def transcode(n):
 run('-i',root/f'part{n}.mp4','-vf','scale=720:1280:flags=lanczos','-fps_mode','vfr','-c:v','libx264','-threads','5','-pix_fmt','yuv420p','-crf','22','-preset','medium','-bf','0','-g','110','-movflags','+faststart',site/f'{n}.mp4')
 print(n, (site/f'{n}.mp4').stat().st_size,flush=True)
with ThreadPoolExecutor(3) as pool:list(pool.map(transcode,range(1,11)))
