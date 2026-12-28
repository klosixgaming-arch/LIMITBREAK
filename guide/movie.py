import sys,math,json,os
from pathlib import Path
from functools import lru_cache
from fractions import Fraction
from PIL import Image, ImageFilter, ImageDraw, ImageOps, ImageFont
import numpy as np
root=Path('test-results/guide')
sys.path.insert(0,str(root/'encoder'))
import av
out=Path('LIMITBREAK Tutorial')
out.mkdir(exist_ok=True)
W,H=1080,1920
FPS=24
G='#efc473';I='#f4f5fa';D='#0d1016'
names=['','Character & XP','Quests & habits','AI & projects','Training Hall','Royal Library','Sanctuary','Treasury','Hearth','Rewards & reviews','Settings & saves']
lead=['','Start at Level 1','Make a weekly plan','Build your demo','Track a workout','Read and remember','Check in with yourself','Review your budget','Plan time together','Spend your coins','Protect your progress']
pictures=['','citadel','ascent','citadel','training','library','library','ascent','citadel','ascent','citadel']
colors=['',G,G,'#d4c5ff','#77d6ab','#83c5ff','#bd9afa','#65d2c7','#f295b5',G,G]
@lru_cache(None)
def font(n,kind='b'):
 return ImageFont.truetype('C:/Windows/Fonts/'+{'b':'seguisb','x':'seguibl','h':'impact','r':'segoeui','i':'seguibli'}[kind]+'.ttf',n)
def draw(d,x,y,s,n=40,c=I,k='b',anchor='mm'):
 d.text((x,y),s,font=font(n,k),fill=c,anchor=anchor)
def fitted(d,s,y,maxw,sz,k='h',col=I):
 while font(sz,k).getlength(s)>maxw:sz-=1
 draw(d,540,y,s,sz,col,k)
def paragraph(d,text,y,w=955,size=46,total=222,col=I):
 for f in range(size,29,-1):
  lines=['']
  for a in text.split():
   full=(lines[-1]+' '+a).strip()
   if font(f).getlength(full)>w:lines.append(a)
   else:lines[-1]=full
  lh=round(f*1.27)
  if len(lines)*lh<=total:break
 assert f>=32,(text,f)
 for i,line in enumerate(lines):draw(d,540,y+(i-(len(lines)-1)/2)*lh,line,f,col)
def get(n):return json.loads((root/f'{n}.json').read_text(encoding='utf-8-sig'))
def contents(n):
 rows=get(n)
 if n==1:
  rows[7]['text']='Choose a primary goal and the attributes you want to track. Start with Build strength.'
  rows[9]['text']='You can change these choices later in Profile and Skills.'
  rows[10]['text']='On Balanced, a missed required task can cost 10 XP daily or 25 weekly. Casual has no XP loss.'
  rows[18]['text']='A focus session earns 30 XP and 6 coins. Every 5 positive XP earns one Limit Coin.'
 if n==2:
  rows[2]['text']='Name the habit and choose a routine. Our example is to plan tomorrow’s top three priorities.'
  rows[9]['text']='Close the habit. Tap New quest to track a specific objective.'
  rows+=get(11)
 if n==3:
  rows[4]['text']='Once installed, AI runs right on your phone. Your prompts stay there, even with the PC off.'
  rows[15]['text']='Scroll down to Objectives. You can edit the project or work through the next available step.'
  rows=rows[:16]+get(12)[:2]+[rows[16],get(12)[2]]
 if n==4:
  rows[6]['text']='Resume when ready. When rest is over, return to your sets. Changes save locally.'
  rows[15]=get(13)[0]
  rows[15]['text']='Select a metric and date range. Each dot is a session. Tap it to see the exact result.'
 if n==5:
  rows[7]['text']='Enter the page you reached. Starting at 10 and ending at 32 gives you 22 pages read.'
  rows[9]['text']='That 30 XP is 25 for reading plus the 5-point quest bonus. The app saved page 32.'
  rows[14]['text']='Tap New subject. Enter a name, link a skill and set a goal in minutes. We chose Astronomy.'
  rows=rows[:23]+get(14)
  rows[-2]['text']='Return to Quests and tap History to check whether the linked reading quest is complete.'
 if n==6:
  rows[6]['text']='Save the journal entry. This earns a separate 15 XP and takes our character past Level 1.'
 if n==7:
  rows[3]['text']='With $60 planned and $35 spent, $25 remains. A balance change alone never affects XP.'
 if n==8:
  rows[2]['text']='Open Planner for offline ideas. Install AI to describe a budget and interests in your own words.'
 if n==9:
  rows[5]['text']='The balance dropped from 34 coins to 24. You’re still Level 2 with the same XP.'
  rows[10]['text']='Chronicle shows your week, month, season, year or lifetime at a glance.'
  rows[11]['text']='Choose Week and a date for your weekly review. Season reviews cover a rolling 90 days.'
 if n==10:
  rows[0]['text']='Julius earned 170 XP. After the first 120 XP, the other 50 carried into Level 2.'
  rows[2]['text']='Scroll down to compare lifetime earnings with current XP. Penalties never erase earned trophies.'
  rows[12]['text']='Choose a unique passphrase and repeat it. Keep it safe. There’s no password recovery.'
  rows[13]['text']='Use Encrypt and lock before exporting private information. Unprotected exports are readable.'
  rows[14]['text']='Restore replaces the destination save. Export it first. Devices do not automatically sync.'
  rows[15]['text']='Each day, choose one task and log it once. Each week, open Chronicle to decide what to change.'
 if n>1:rows.insert(0,dict(title=names[n],text=lead[n],art=pictures[n],time=2.7))
 return rows
mark=Image.open(root/'mark.png').convert('RGBA')
def stamp(im,x,y,w):
 m=mark.resize((w,w),Image.Resampling.LANCZOS)
 im.paste(m,(x-w//2,y-w//2),m)
Y,X=np.ogrid[:H,:W]
L=np.clip(1-(X-500)**2/1.2e6-(Y-245)**2/2e6,0,1)
base=Image.fromarray((np.array([12,14,20])+np.expand_dims(L,-1)*[25,22,19]).astype('uint8'))
mask=Image.new('L',(900,1494))
ImageDraw.Draw(mask).rounded_rectangle((0,0,899,1493),41,fill=255)
@lru_cache(None)
def baseframe(n):
 im=base.copy()
 d=ImageDraw.Draw(im)
 d.rounded_rectangle((86,121,993,1622),46,fill='#20252f',outline='#65573f',width=2)
 stamp(im,116,67,60)
 draw(d,167,65,names[n].upper(),46,I,'h','lm')
 draw(d,987,65,('0' if n<10 else '')+str(n)+'  /  10',33,colors[n],'x','rm')
 return im
def frame(n,r,i,num):
 im=baseframe(n).copy()
 d=ImageDraw.Draw(im)
 d.line((94,1668,323,1668),fill='#42444d',width=2)
 d.line((757,1668,986,1668),fill='#42444d',width=2)
 tag='TAP' if r.get('tap') else 'ENTER' if r.get('frames') else 'RESULT' if r.get('toast') else 'GUIDE'
 draw(d,540,1666,f'{tag}    /    {i:02d} OF {num:02d}',30,colors[n],'x')
 paragraph(d,r['text'],1792,951,47,208)
 return im
def withscreen(bg,r,file):
 im=bg.copy()
 screen=Image.open(root/file).convert('RGB')
 im.paste(screen,(90,125),mask)
 return im
def indicator(im,r,amount,touch=0):
 if not r.get('rect'):return im
 x,y,w,h=[r['rect'][k]*2.25 for k in ['x','y','width','height']]
 x+=90;y+=125
 overlay=im.copy()
 d=ImageDraw.Draw(overlay,'RGBA')
 a=max(93,int(x)-8);bb=max(129,int(y)-8);c=min(985,int(x+w)+8);dd=min(1614,int(y+h)+8)
 d.rounded_rectangle((a,bb,c,dd),min(28,(dd-bb)//2),fill=(255,209,110,10),outline=(255,208,116,255),width=5)
 ax=64 if x+w/2>=540 else 1016
 ay=int(y+h/2)
 sign=1 if ax<540 else -1
 d.polygon([(ax+sign*11,ay),(ax-sign*11,ay-15),(ax-sign*11,ay+15)],fill=G)
 if touch:
  xx=int(x+w*(.8 if w>240 else .5)); yy=int(y+h/2)
  z=touch
  R=int(24+52*z)
  d.ellipse((xx-R,yy-R,xx+R,yy+R),fill=(255,206,110,int(80*(1-z))),outline=(255,224,159,int(240*(1-z))),width=6)
  R=round(20-8*math.sin(z*math.pi))
  d.ellipse((xx-R,yy-R,xx+R,yy+R),fill=(255,255,255,225),outline=(57,45,25,240),width=3)
 return overlay if amount==1 else Image.blend(im,overlay,amount)
@lru_cache(None)
def scenic(name):
 pic=Image.open('public/'+name+'.webp').convert('RGB')
 img=ImageOps.fit(pic,(1080,1920),centering=({'ascent':.789,'citadel':.72,'library':.80,'training':.74}.get(name,.5),.5))
 gradient=np.interp(np.arange(H),[0,420,840,1160,1550,1920],[.87,.22,.03,.65,.96,1.0])
 return Image.composite(Image.new('RGB',(W,H),D),img,Image.fromarray((gradient[:,None]*np.ones((1,W))*255).astype('uint8')))
def card(n,r):
 isinstall=r['art']=='install'
 im=scenic('citadel' if isinstall else r['art']).copy()
 d=ImageDraw.Draw(im,'RGBA')
 if isinstall:
  im=Image.blend(im,Image.new('RGB',(W,H),D),.56);d=ImageDraw.Draw(im,'RGBA')
  stamp(im,540,190,124)
  draw(d,540,330,'I P H O N E    S E T U P',39,G,'x')
  fitted(d,r['title'].upper(),510,940,108)
  icons=['Share','Add to Home Screen'] if r['title'].startswith('Install') else ['Open as Web App','Add']
  for i,label in enumerate(icons):
   cy=845+i*205
   d.rounded_rectangle((78,cy-82,1002,cy+82),36,fill=(29,34,44,255),outline=(227,185,104,120),width=2)
   draw(d,164,cy,str(i+(1 if icons[0]=='Share' else 3)).zfill(2),51,G,'h')
   draw(d,246,cy,label,54,I,'b','lm')
   if label=='Open as Web App':
    d.rounded_rectangle((827,cy-30,938,cy+30),30,fill='#60b68e')
    d.ellipse((881,cy-26,933,cy+26),fill=I)
   else:draw(d,895,cy,'›',85,G,'b')
  paragraph(d,r['text'],1435,915,55,340)
  draw(d,540,1747,'SAFARI     /     HOME SCREEN',32,G,'x')
  return im
 stamp(im,540,223,145)
 draw(d,540,365,'L I M I T B R E A K' if n!=1 else 'I P H O N E    G U I D E',38,G,'x')
 if n==1:
  fitted(d,'LIMITBREAK',1338,975,188,'i')
  draw(d,540,1515,'From Level 1 to your first reward',49,G,'b')
  draw(d,540,1744,'10 CHAPTERS     /     FOLLOW THE GOLD RING',30,I,'x')
 else:
  closing=r['title']=='Your next move'
  draw(d,540,1168,'NEXT OBJECTIVE' if closing else f'CHAPTER   {n:02d}',38,colors[n],'x')
  d.line((427,1231,653,1231),fill=G,width=3)
  fitted(d,r['title'].upper(),1374,943,126)
  paragraph(d,r['text'],1595,887,54,257)
 return im
def stampTime(t,delim=','):
 ms=round(t*1000/FPS)
 return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d}{delim}{ms%1000:03d}'
def render(n,preview=False):
 rows=contents(n)
 num=len([r for r in rows if 'image'in r])
 if not preview:
  dest=av.open(str(root/f'part{n}.mp4'),'w')
  stream=dest.add_stream('libx264',rate=FPS)
  stream.width=W;stream.height=H;stream.pix_fmt='yuv420p';stream.codec_context.time_base=Fraction(1,FPS)
  stream.options={'crf':'18','preset':'veryfast','bf':'0','threads':'6','g':'120','tune':'stillimage'}
 def send(im,t,key=False):
  fr=av.VideoFrame.from_image(im)
  fr.time_base=Fraction(1,FPS);fr.pts=t
  if key:fr.pict_type=av.video.frame.PictureType.I
  for packet in stream.encode(fr):dest.mux(packet)
 position=0;step=0;previous=None
 for idx,r in enumerate(rows):
  count=round(FPS*r['time'])
  if 'image' in r:
   step+=1
   bg=frame(n,r,step,num)
   raw=withscreen(bg,r,r['image'])
   best=indicator(raw,r,1)
  else:best=card(n,r)
  if preview:
   if idx<5 or idx==len(rows)-1 or (n,idx) in [(3,11),(5,10),(4,6),(9,11),(10,13)]:best.resize((432,768),Image.Resampling.LANCZOS).save(root/f'view-{n}-{idx}.png')
   continue
  events={}
  if 'image' in r:
   first=withscreen(bg,r,r['frames'][0]) if r.get('frames') else raw
   for j in range(0,6):
    events[j]=Image.blend(previous,first,(j+1)/6) if previous else first
   for j in range(6,12):
    events[j]=indicator(first,r,(j-5)/6)
   if r.get('frames'):
    for j,file in enumerate(r['frames']):
     events[15+j*4]=indicator(withscreen(bg,r,file),r,1)
    events[15+len(r['frames'])*4]=best
   if r.get('tap'):
    for j in range(15):
     events[count-15+j]=indicator(raw,r,1,(j+1)/16)
   last=events[max(events)]
   for t,im in sorted(events.items()):send(im,position+t,t==0)
   events.clear()
  else:
   for j in range(0,count,2):
    z=round(13*(1-j/count))
    im=best.crop((z,round(z*16/9),W-z,H-round(z*16/9))).resize((W,H),Image.Resampling.BILINEAR) if z else best
    if j<8 and previous:im=Image.blend(previous,im,(j+1)/8)
    send(im,position+j,j==0)
   last=best
  previous=last
  position+=count
 if not preview:
  if not rows[-1].get('tap'):send(previous,position-1)
  for packet in stream.encode():dest.mux(packet)
  dest.close()
 print(n,num,round(position/FPS,2),flush=True)
if __name__=='__main__':
 for a in sys.argv[1:]:
  if a.isdigit():render(int(a),'preview'in sys.argv)
