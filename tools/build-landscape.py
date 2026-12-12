"""Build the locally hosted relief. Requires numpy, scipy and Pillow.

Downloads public Terrarium elevation tiles once into a temporary cache.
Run from any directory: python tools/build-landscape.py
"""
import math,json,urllib.request,concurrent.futures,pathlib,tempfile
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
out=pathlib.Path(__file__).resolve().parents[1]/'assets'
cache=pathlib.Path(tempfile.gettempdir())/'urquijo-terrain-tiles';cache.mkdir(exist_ok=True)
z=11;n=2**z;R=6378137.;world=2*math.pi*R
# One shared Mercator mosaic, with a generous surround for rotated mobile views.
west,south,east,north=-101.12,24.86,-99.45,26.18
xt=lambda lon:(lon+180)/360*n
yt=lambda lat:(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
x0,x1=math.floor(xt(west)),math.floor(xt(east)); y0,y1=math.floor(yt(north)),math.floor(yt(south))
coords=[(x,y) for y in range(y0,y1+1) for x in range(x0,x1+1)]
def tile(p):
 x,y=p; f=cache/f'{z}-{x}-{y}.png'
 if not f.exists():
  data=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=40).read();f.write_bytes(data)
 a=np.array(Image.open(f).convert('RGB'),dtype=np.float32);return x,y,a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
h=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
 for x,y,t in pool.map(tile,coords):h[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=t
print('tiles',len(coords),'shape',h.shape,'range',float(h.min()),float(h.max()),flush=True)
# A printed-looking relief: local slopes, ridges, contour bands and seeded grain.
sm=gaussian_filter(h,.65); dy,dx=np.gradient(sm)
meters=world/n/256*math.cos(math.radians(25.5)); slope=np.hypot(dx,dy)/meters
shade=(-dx*.68-dy*.55+meters*.55)/np.sqrt(dx*dx+dy*dy+meters*meters*.55**2)
shade=np.clip(shade,-.5,1)
yy,xx=np.indices(h.shape); rng=np.random.default_rng(1234);grain=rng.random(h.shape)
macro=gaussian_filter(rng.normal(size=h.shape).astype(np.float32),45);macro/=max(macro.std(),.00001)
relief=np.clip(slope*2.6,0,1); ridge=np.clip((sm-gaussian_filter(sm,8))/65,-1,1)
contour=(.5+.5*np.cos(sm*2*np.pi/85))**16
# Distribute broad pigment fields across the region, independently of altitude.
# Equal-area phase mapping gives the flat valleys as much hue variety as ridges.
field=.22*np.sin(xx/160+yy/190)+.20*np.cos(yy/130-xx/200)+macro*.10+sm/16000
quantiles=np.percentile(field,np.linspace(0,100,257))
phase=np.interp(field,quantiles,np.linspace(0,1,257))
stops=np.array([0,.16,.30,.45,.60,.80,.90,1],np.float32)
palette=np.array([[26,220,225],[26,220,225],[161,73,240],[246,65,181],
                  [246,65,181],[26,220,225],[53,96,244],[26,220,225]],np.float32)
color=np.stack([np.interp(phase,stops,palette[:,channel]) for channel in range(3)],axis=-1)
# Flat valleys hold a quiet graphite ground; illuminated ridges gather the pigment.
coverage=np.clip(.56+relief*.38+np.maximum(ridge,0)*.06,0,1)
light=np.clip(.72+.34*shade+.11*ridge,.13,1.1)
ink=(grain<(.16+relief*.42)).astype(np.float32)
factor=light*(.82+.18*ink)+contour*.12
base=np.stack([20+grain*12,24+grain*12,28+grain*12],axis=-1)
color=base*(1-coverage[...,None])+color*factor[...,None]*coverage[...,None]
color+=(contour*relief*12)[...,None]
color=np.clip(color,20,215).astype('uint8')
surface=Image.fromarray(color)
surface=surface.resize((2304,round(surface.height*2304/surface.width)),Image.Resampling.LANCZOS)
surface.save(out/'monterrey-landscape.webp',quality=78,method=6)
# World rectangle is independent of display camera and device aspect ratio.
meta={'image':'monterrey-landscape.webp','west':x0/n*world-world/2,'north':world/2-y0/n*world,'width':(x1-x0+1)/n*world,'height':(y1-y0+1)/n*world,'source':'Mapzen / AWS Terrain Tiles; Mexico terrain: INEGI, Continental relief, 2016','zoom':z}
(out/'monterrey-landscape.json').write_text(json.dumps(meta,separators=(',',':'))+'\n')
print(meta,'asset bytes',(out/'monterrey-landscape.webp').stat().st_size,flush=True)
