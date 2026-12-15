// Half breadth at the sheer in metres. The three tethered designs reuse
// logs 1, 0 and 3. Both the authoring mesh and its pressure field use it.
export const halfBeam=[.483,.494,.442,.485,.347,.451]
export const tethered=[1,0,3]
export const waterBeam=kind=>.972*halfBeam[kind<6?kind:tethered[kind-6]]
