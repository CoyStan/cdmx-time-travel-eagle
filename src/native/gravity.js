// Linear gravity-wave response to an impulse of Gaussian pressure, SI units.
// For each radial wave number k, h'' + omega^2 h = -k tanh(kd) pressure/rho.
// The radial inverse Fourier transform J0(k r) sums all azimuths. Unlike a
// non-dispersive ripple equation the short waves travel more slowly.
// Tabulate ONE unit of pressure head. The GPU integrates it over moving
// hull segments at startup. No physics or artwork is loaded from a service.
const {sqrt,cos,sin,PI,tanh,exp}=Math
function bessel(x){
  if(x<11){
    const q=-x*x*.25
    let term=1,sum=1
    for(let i=1;i<24;i++){
      term*=q/(i*i)
      sum+=term
      if(Math.abs(term)<1e-13)break
    }
    return sum
  }
  // Asymptotic Bessel series, through order x^-4.
  const u=1/(8*x),v=u*u,a=x-PI*.25
  return sqrt(2/(PI*x))*((1-4.5*v+459.375*v*v)*cos(a)+u*(1-37.5*v)*sin(a))
}
export function impulse(sigma=.248,depth=1.41){
  const modes=256,points=704,step=.073,dr=1/25,times=160,dt=.05
  const amplitude=new Float64Array(modes),frequency=amplitude.slice(),friction=amplitude.slice()
  const rings=new Float32Array(points*modes)
  for(let i=0;i<modes;i++){
    const k=(i+.5)*step
    const omega=sqrt(9.81*k*tanh(k*depth))
    frequency[i]=omega
    friction[i]=.17+.013*k
    amplitude[i]=-k*omega*sigma*sigma*exp(-.5*sigma*sigma*k*k)*step
    for(let j=0;j<points;j++)rings[j*modes+i]=bessel(k*j*dr)
  }
  const source=new Float64Array(modes)
  const result=new Float32Array(2*times*points)
  for(let t=0;t<times;t++){
    const age=dt*(t+.5)
    for(let i=0;i<modes;i++)source[i]=amplitude[i]*sin(frequency[i]*age)*exp(-friction[i]*age)*dt
    for(let j=0,k=0;j<points;j++){
      let height=0
      for(let i=0;i<modes;i++)height+=source[i]*rings[k++]
      result[2*(t*points+j)]=height
    }
    for(let j=1;j<points-1;j++){
      const p=2*(t*points+j)
      result[p+1]=(result[p+2]-result[p-2])*(.5/dr)
    }
  }
  return result
}
