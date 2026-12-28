from PIL import Image,ImageDraw
import json,sys,pathlib
r=pathlib.Path('test-results/guide')
for n in range(int(sys.argv[1]),int(sys.argv[2])+1):
 f=r/f'{n}.json'
 if not f.exists():continue
 a=json.loads(f.read_text(encoding='utf-8-sig'))
 out=Image.new('RGB',(900,((len(a)+5)//6)*262),'#14161a')
 for i,x in enumerate(a):
  if 'image' not in x:continue
  im=Image.open(r/x['image']).convert('RGB').resize((148,246))
  d=ImageDraw.Draw(im)
  box=x.get('rect')
  if box:
   X,Y,W,H=[box[k]*.37 for k in ['x','y','width','height']]
   d.rectangle((X,Y,X+W,Y+H),'#FFAD3430' if False else None,'#FFDF6B',1)
  X,Y=i%6*150,i//6*262
  out.paste(im,(X,Y));ImageDraw.Draw(out).text((X+56,Y+246),str(i+1))
 out.save(r.parent/f'contact{n}.png')
