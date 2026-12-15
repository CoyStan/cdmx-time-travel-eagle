// Shared by the street simulation, boat dynamics, joint solver, cloth
// dispatch and contact shadows. One record per visible moving instance.
export const cueStride=16
export const cueLayout='struct Cue { actor:vec4f, action:vec4f, task:vec4f, reaction:vec4f }\n'
