"""Sample a calibrated daylight display transform, with no game image as input.

Run with Blender 5.2 background, offline and muted. The output is a
small photographic response table for live scene-referred RGB radiance.
"""
from pathlib import Path
import bpy, numpy as np, math, base64, sys, subprocess, hashlib
args=sys.argv[sys.argv.index('--')+1:]
probe=Path(args[0]).absolute()
module=Path(args[1]).absolute()
s=bpy.context.scene
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_depth='16'
s.render.image_settings.color_mode='RGB'
s.render.dither_intensity=0.
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.view_settings.use_white_balance=True
s.view_settings.white_balance_temperature=6010.
s.view_settings.white_balance_tint=1.2
s.view_settings.exposure=0.
n=40
# Independent irradiance steps from black to 64 times diffuse white.
scale=(np.exp2(np.linspace(-10.,6.,n))-1./1024.).astype('f')
b,g,r=np.meshgrid(scale,scale,scale,indexing='ij')
x=np.stack([r,g,b,np.ones_like(b)],axis=-1)
film=bpy.data.images.new('Exposure measurements',width=n*n,height=n,alpha=False,float_buffer=True)
film.pixels.foreach_set(np.ascontiguousarray(x[::-1]).ravel())
film.update()
film.save_render(str(probe),scene=s)
data=subprocess.check_output(['ffmpeg','-loglevel','error','-threads','1','-i',str(probe),'-f','rawvideo','-pix_fmt','rgb48le','-'])
state=(np.frombuffer(data,dtype='<u2').astype('f')/65535.).reshape((n,n,n,3))
print('Stops',np.round(scale[::4],4))
print('Neutral',np.round(state[np.arange(0,n,4),np.arange(0,n,4),np.arange(0,n,4),0],4))
assert state[0,0,-1,0]>state[0,0,-1,2] and state[-1,0,0,2]>state[-1,0,0,0]
assert np.all(np.diff(state[np.arange(n),np.arange(n),np.arange(n),1])>=-.00002)
assert state[0,0,0,0]<.015 and state[-1,-1,-1,0]>.968
rgba=np.full((n,n,n,4),255,dtype='u1')
rgba[:,:,:,:3]=np.rint(state*255.)
payload=rgba.tobytes()
with module.open('w') as out:
    out.write("""// Measured from a synthetic logarithmic exposure cube using
// scripts/scenery/sensitometry.py. No scene colours are stored here.
export function sensitometry(device){
  const n=%d
  const data=Uint8Array.from(atob('%s'),v=>v.charCodeAt(0))
  const size=[n,n,n]
  const volume=device.createTexture({label:'Exposure response',size,dimension:'3d',
    format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  device.queue.writeTexture({texture:volume},data,{bytesPerRow:n*4,rowsPerImage:n},size)
  return volume
}
"""%(n,base64.b64encode(payload).decode('ascii')))
print('Response table',len(payload),hashlib.sha256(payload).hexdigest())
