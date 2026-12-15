// Additional uses of roof space. Dimensions are shared with the packer,
// the swept collision body and the guide. The canopy has no false wall
// beneath its eaves. Drying mats have only the height of the goods.
export const stores=[
  [3.93,2.12,2.58], [3.78,1.97,2.43], [3.04,1.19,1.52],
  [2.36,1.03,1.325], [2.78,1.51,.258]
]
export function storeParts(style,put){
  const [w,d]=stores[style-6]
  if(style<8){
    const green=style===7
    for(const s of [-1,1])for(const t of [-1,1]){
      const h=green?2.172:2.131-.265*t
      put('stake',s*(w/2-.296),-.016,t*(d/2-.251),.109,h,.11,'post')
    }
    if(green){
      put('trellis',0,1.974,0,w,.312,d,'shade')
      put('bed',0,.0,-.732,w-.48,.49,.478,'goods')
      for(const s of [-1,1])put('stalk',s*1.475,.424,-.73,.288,1.697,.276,'post')
    }else{
      for(let i=0;i<5;i++)put('rush',0,2.033-.130*(i-2),(i-2)*d*.2,w,.263,d*.202,'shade')
      put('blind',-.484,.623,-.771,2.042,1.638,.111,'cloth')
      put('goods',.993,0,-.121,.76,.81,.791,'goods')
    }
  }else if(style===8){
    put('bench',0,-.012,0,2.952,.493,.989)
    for(const s of [-1,1])put('jar',s*1.039,.477,.01,.717,.871,.679,'goods')
    put('bundle',0,.475,.0,.947,.394,.783,'cloth')
  }else if(style===9){
    put('bed',0,-.013,.0,2.283,.413,.866)
    put('spines',0,.372,.0,2.061,.691,.676,'goods')
  }else{
    put('kernels',0,-.003,.0,2.639,.111,1.412,'goods')
  }
}
