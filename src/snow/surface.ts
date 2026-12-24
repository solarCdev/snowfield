import * as T from 'three'
import { Field, GROUND,random } from './Field.ts'

const common = `
  varying vec2 world;
  varying float height;
  varying vec2 slope;
  uniform sampler2D grain;
  float noise(vec2 p) {
    return texture2D(grain,p/256.).r-.5;
  }
`

export function grainMap(seed:number) {
  const rand=random(seed)
  const pixels=new Uint8Array(256*256)
  for(let i=0;i<pixels.length;i++) pixels[i]=rand()*256
  const map=new T.DataTexture(pixels,256,256,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export function snowMaterial(grain:T.Texture) {
  return new T.ShaderMaterial({
    uniforms:{grain:{value:grain},fill:{value:1}},
    vertexShader:common+`
      attribute vec3 field;
      uniform float fill;
      void main(){
        world=position.xz;
        height=field.x*fill;
        slope=field.yz*fill;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,height,position.z,1.);
      }`,
    fragmentShader:common+`
      void main(){
        vec2 p=world;
        float g=noise(p*44.);
        float grit=noise(p*103.);
        float m=noise(p*14.2);
        float h=height+(.036*g+.022*m)*smoothstep(.0,.08,height);
        if(h<${GROUND}) discard;
        float roughness=smoothstep(.16,.84,length(slope));
        vec3 n=normalize(vec3(slope+vec2(g,m)*(.078+roughness*.22),1.));
        float light=dot(n,normalize(vec3(-.64,-.68,.39)));
        float ao=smoothstep(.0,1.8,h);
        float bank=smoothstep(1.8,2.5,h);
        float fleck=.057*g+.052*grit+.028*m+.019*noise(p*3.);
        float shine=smoothstep(.34,.49,g)*(.12+max(.0,light)*.26);
        float cloud=.038*noise(p*.66)+.014*noise(p*1.8);
        vec3 col=mix(vec3(.48,.61,.75),vec3(1.,.997,.979),
          smoothstep(-.96,.82,light+.09));
        col+=cloud+fleck+shine+.024*bank;
        col-=vec3(.21,.17,.12)*(1.-ao);
        col-=vec3(.19,.16,.13)*(1.-smoothstep(.0,.2,h));
        gl_FragColor=vec4(col,1.);
      }`
  })
}

export function surface(field:Field,mat:T.ShaderMaterial) {
  const {nx,nz,density:d}=field
  const geo=new T.PlaneGeometry((nx-1)/d,(nz-1)/d,nx-1,nz-1)
  geo.rotateX(-Math.PI/2)
  const attr=new T.BufferAttribute(field.packed,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('field',attr)
  return new T.Mesh(geo,mat)
}

export function earth(grain:T.Texture) {
  const mat=new T.ShaderMaterial({
    uniforms:{grain:{value:grain}},
    vertexShader:common+`
      void main(){
        world=(modelMatrix*vec4(position,1.)).xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:common+`
      void main(){
        float rough=noise(world*3.)*.063+noise(world*16.)*.082+noise(world*42.)*.12+noise(world*89.)*.11;
        vec3 base=vec3(.276,.192,.151)+noise(world*.64)*.065;
        gl_FragColor=vec4(base+rough*vec3(1.,.84,.65),1.);
      }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),mat)
  mesh.renderOrder=3
  return mesh
}
