"""Blender 5.1 background asset build. Metres. X along shore, -Y toward water, Z up."""
import bpy, bmesh, os, json, base64, struct, math, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
r = random.Random(1521)
u = r.uniform
out = {}
def xyz(v):
    return Vector((v[0],-v[2],v[1]))
def part(pos, dims, bevel=.024, irregular=.0, sides=0, turn=0, tint=1.0, lean=0):
    obj = bmesh.new()
    if sides:
        bmesh.ops.create_cone(obj, cap_ends=True, cap_tris=False, segments=sides,
                              radius1=dims[0]/2,radius2=dims[2]/2,depth=dims[1])
    else:
        bmesh.ops.create_cube(obj,size=1)
        for v in obj.verts:
            v.co.x *= dims[0]
            v.co.z *= dims[1]
            v.co.y *= dims[2]
    for v in obj.verts:
        v.co += Vector([u(-irregular,irregular) for i in range(3)])
    if bevel:
        bmesh.ops.bevel(obj,geom=list(obj.edges),offset=bevel,segments=1,profile=.5,affect='EDGES',clamp_overlap=True)
    mat = Matrix.Rotation(turn,3,'Z') @ Matrix.Rotation(lean,3,'Y')
    shade = u(.76,1.17)*tint
    verts = {}
    for v in obj.verts:
        pos3 = xyz(pos)+mat @ v.co
        verts[v]=bm.verts.new(pos3)
        verts[v][layer] = shade
    for face in obj.faces: bm.faces.new([verts[v] for v in face.verts])
    obj.free()
def begin():
    global bm,layer
    bm = bmesh.new()
    layer = bm.verts.layers.float.new('variation')
def finish(name, offset,stone=False):
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    # Occlusion baked into vertex albedo, including occlusion between neighbouring parts.
    tree = BVHTree.FromBMesh(bm,epsilon=.0001)
    ao = bm.verts.layers.float.new('AO')
    for v in bm.verts:
        n=v.normal.normalized()
        ax=n.orthogonal().normalized()
        ay=n.cross(ax)
        occ=0
        for j in range(28):
            z=(j+.4)/28
            a=j*2.399963
            ray=n*z + (ax*cos(a)+ay*sin(a))*math.sqrt(1-z*z)
            d=tree.ray_cast(v.co+n*.018,ray,1.0)[3]
            if d is not None: occ+=(1-d)**1.3
        v[ao] = max(.25,1-occ*.053)
    col = bm.loops.layers.float_color.new('Albedo')
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        axis = max(range(3),key=lambda i:abs(f.normal[i]))
        for loop in f.loops:
            v = loop.vert
            x,y,z = v.co
            uv2 = ((y,z),(x,z),(x,y))[axis]
            loop[uv].uv = Vector(uv2) / (2.1 if stone else 2.55)
            wet = min(1,max(0,(z-.03)*2.2))
            shade = v[ao]*v[layer]*(.44+.56*wet)
            loop[col] = (.58*shade,.51*shade,.43*shade,1)
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=offset
    material = bpy.data.materials.new(name)
    material.use_nodes=True
    nodes=material.node_tree.nodes
    color=nodes.new('ShaderNodeVertexColor')
    color.layer_name='Albedo'
    color.location=(-430,300)
    material.node_tree.links.new(color.outputs[0], nodes.get('Principled BSDF').inputs['Base Color'])
    data.materials.append(material)
    # Quantize local positions to 1mm, pack loop normals and occlusion into bytes.
    idx, buffer = {},bytearray()
    for loop in data.loops:
        x,y,z = data.vertices[loop.vertex_index].co
        nx,ny,nz = data.corner_normals[loop.index].vector
        shade=data.color_attributes['Albedo'].data[loop.index].color[0]/.58
        vt = struct.pack('<hhhbbbB',round(x*1000),round(z*1000),round(-y*1000),
                         round(nx*127),round(nz*127),round(-ny*127),min(255,round(shade*150)))
        if vt not in idx:
            idx[vt]=len(idx)
            buffer+=vt
        idx[loop.index] = idx[vt]
    data.calc_loop_triangles()
    offset = len(buffer)
    # Distinct key types above. Compact indices after deduplication.
    remap={k:i for i,k in enumerate(dict.fromkeys(idx[l.index] for l in data.loops))}
    for tri in data.loop_triangles:
        buffer += struct.pack('<HHH',*(remap[idx[l]] for l in tri.loops))
    out[name]=[offset,base64.b64encode(buffer).decode()]
    print(name, offset//10,'verts',len(data.loop_triangles),'triangles')
def tie(x,y,z,d,n=4):
    for i in range(n):
        part((x,y+i*.037,z),(d,.034,d),0,.003,12,tint=1.8)
for i in range(3):
    begin()
    for k in range(5):
        height=.43 if k!=4 else .33
        left=-3
        while left < 2.999:
            width=min(u(.53,1.28),3-left)
            if 3-left-width<.41: width=3-left
            center=-.25+k*.42+height/2
            part((left+width/2,center,u(-.078,-.028)),(width-.009,height,.48 if k!=4 else .56),u(.024,.051),.023,turn=u(-.023,.023),lean=u(-.018,.018))
            left+=width
    finish('Basalt'+str(i),(0,i*1.5,0),True)
begin()
for i in (-1,1):
    x=i*1.95
    h=u(1.9,2.54)
    part((x,h*.5-.21,.29),(.285,h,.23),.018,.013,9,lean=i*.033)
    tie(x+.024*i,1.16,.29,.316)
    tie(x-.013*i,.41,.29,.31,3)
for y in (.48,1.21): part((0,y,.13),(4.5,.17,.19),.02,.009,lean=.013)
finish('Fenders',(0,-2,0))
begin()
for i in range(10):
    part((0,.52+u(-.016,.016),.27+.169*i),(3.62,.105,.158),.018,.008,turn=u(-.003,.003))
for x in (-1.61,0,1.61):
    part((x,.36,1.03),(.22,.22,2.35),.019,.016)
    part((x,.43,1.99),(.21,u(1.65,2.1),.17),.016,.013,9)
    tie(x,.75,1.99,.236)
for i in range(5):
    part((0,.645+i*.23,1.07-i*.257),(1.77,.183,.305),.016,.011)
for x in (-.7,.7):
    for i in range(2):
        part((x,.85,.39+i*.44),(.16,.86-i*.37,.18),.015,.006,8)
finish('Steps',(0,-4,0))
begin()
for i in range(54):
    part(((i-26.5)*16/54,3.405+u(-.008,.008),u(-.038,.038)),(.29,.16,u(3.58,3.79)),.018,.008,turn=u(-.003,.003))
for i in (-1,1):
    for s in (-1,1):
        x,z=i*6.24,s*1.53
        part((x,2.08,z),(.489,4.78,.46),.03,.01,10)
        for y in (2.63,3.59,4.05):tie(x,y,z,.519)
        part((i*6.25,2.942,0),(.39,.31,3.97),.021,.006)
        part((i*5.78,2.51,s*1.69),(.165,1.5,.198),.02,.008,lean=-.72*i)
    for k in range(3):
        part((0,3.079,i*(1.75-.172*k)),(16.2,.31,.165),.025,.01)
    for j in range(1,15):
        part(((j-7.5)*1.091,3.01,i*1.72),(.13,.46,.24),.01,.006)
finish('Span',(0,7,0))
with open(os.path.join(root,'src','waterfront-data.js'),'w') as f:
    f.write('// Generated by scripts/waterfront.py in Blender.\nexport default '+json.dumps(out,separators=(',',':'))+'\n')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,'art','Waterfront.blend'),compress=True)
