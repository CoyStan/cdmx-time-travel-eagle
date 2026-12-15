"""Measure downstroke band power against the pilot's logged oscillator."""
import json, math, subprocess, sys
import numpy as np
from pathlib import Path
clip=Path(sys.argv[1])
history=json.loads(clip.with_suffix('.json').read_text())['history']
edges=[frame[0] for prev,frame in zip(history,history[1:]) if frame[14]>prev[14]]
x=subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(clip),'-vn','-ac','1','-ar','12000','-f','f32le','-'])
data=np.frombuffer(x,dtype='<f4')
levels=[]
for t in edges:
    idx=int(t*12000)
    if idx<2530 or idx+3530>len(data):continue
    level=[]
    for step in range(-18,24):
        start=idx+step*120
        seg=data[start-256:start+256]
        band=np.abs(np.fft.rfft(seg*np.hanning(512)))[54:161]
        level.append(np.sum(band**2))
    levels.append(level)
if not levels:
    print('No complete strokes in sample')
    sys.exit(1)
power=np.array(levels)
mean=np.mean(power,axis=0)
gain=10*math.log10(np.mean(mean[22:33])/np.mean(mean[:11]))
print(len(levels),'strokes. Mean 1265–3750 Hz level during vs between downstrokes %+0.2f dB'%gain)
print('Peak at',10*(np.argmax(mean)-18),'ms after shoulder reversal event')
