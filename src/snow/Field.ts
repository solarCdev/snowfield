export const DEPTH = 1.72
export const GROUND = .018

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function hash(x: number, z: number, seed: number) {
  let n = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296 - .5
}
function noise(x: number, z: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(z)
  x -= i; z -= j
  x *= x * (3 - 2*x); z *= z * (3 - 2*z)
  return (1-z) * ((1-x)*hash(i,j,seed) + x*hash(i+1,j,seed))
    + z * ((1-x)*hash(i,j+1,seed) + x*hash(i+1,j+1,seed))
}

// Grid coordinates are anchored to the world origin, even after expansion.
export class Field {
  seed: number
  density: number
  nx = 0
  nz = 0
  h = new Float32Array(0)
  packed = new Float32Array(0)
  private lo = new Int32Array(0)
  private hi = new Int32Array(0)
  private top = Infinity
  private bottom = -1
  private indices = new Uint32Array(0)
  private weights = new Float32Array(0)
  constructor(seed: number, density = 14) {
    this.seed = seed
    this.density = density
  }
  expand(width: number, height: number) {
    const d = this.density
    const nx = Math.max(this.nx, 2*Math.ceil(width*d/2)+5)
    const nz = Math.max(this.nz, 2*Math.ceil(height*d/2)+5)
    if (nx === this.nx && nz === this.nz) return false
    const h = new Float32Array(nx*nz)
    const dx = (nx-this.nx)/2, dz = (nz-this.nz)/2
    for (let j=0; j<nz; j++) for (let i=0; i<nx; i++) {
      if (i>=dx && i<dx+this.nx && j>=dz && j<dz+this.nz) {
        h[j*nx+i] = this.h[(j-dz)*this.nx+i-dx]
      } else {
        const x=(i-(nx-1)/2)/d, z=(j-(nz-1)/2)/d
        h[j*nx+i] = DEPTH + .26*noise(x*.55,z*.65,this.seed)
          + .071*noise(x*2,z*2,this.seed) + .016*noise(x*6,z*6,this.seed)
      }
    }
    this.nx=nx; this.nz=nz; this.h=h
    this.packed = new Float32Array(nx*nz*3)
    this.lo = new Int32Array(nz)
    this.hi = new Int32Array(nz).fill(nx-1)
    this.top=0; this.bottom=nz-1
    this.flush()
    return true
  }
  // One dirty interval per touched row, including a one-cell normal halo.
  flush(upload?: (start:number,count:number)=>void) {
    const {nx,nz,h,packed,density:d} = this
    let count=0
    for(let j=this.top;j<=this.bottom;j++) {
      const a=this.lo[j], b=this.hi[j]
      if (b<a) continue
      for(let i=a;i<=b;i++) {
        const k=j*nx+i
        packed[3*k]=h[k]
        packed[3*k+1]=(h[i===0?k:k-1]-h[i===nx-1?k:k+1])*d*.5
        packed[3*k+2]=(h[j===0?k:k-nx]-h[j===nz-1?k:k+nx])*d*.5
      }
      count+=b-a+1
      upload?.((j*nx+a)*3,(b-a+1)*3)
      this.lo[j]=nx; this.hi[j]=-1
    }
    this.top=Infinity; this.bottom=-1
    return count
  }
  at(x:number,z:number) {
    const {nx,nz,density:d,h}=this
    const u=x*d+(nx-1)/2, v=z*d+(nz-1)/2
    const i=Math.floor(u), j=Math.floor(v), k=j*nx+i
    if(i<0 || j<0 || i>=nx-1 || j>=nz-1) return DEPTH
    const a=u-i,b=v-j
    // Match PlaneGeometry's triangle diagonal.
    return a+b<=1 ? h[k]*(1-a-b)+h[k+1]*a+h[k+nx]*b
      : h[k+nx+1]*(a+b-1)+h[k+1]*(1-b)+h[k+nx]*(1-a)
  }
  press(x:number,z:number,r:number,ux:number,uz:number,power:number) {
    const {nx,nz,density:d,h}=this
    const radius=r*d, cx=x*d+(nx-1)/2, cz=z*d+(nz-1)/2
    const edge=radius*1.53
    const a=Math.max(0,Math.floor(cx-edge)), b=Math.min(nx-1,Math.ceil(cx+edge))
    const l=Math.max(0,Math.floor(cz-edge)), m=Math.min(nz-1,Math.ceil(cz+edge))
    if (a>b || l>m) return 0
    if(this.indices.length < (m-l+1)*(b-a+1)) {
      this.indices=new Uint32Array(2*(m-l+1)*(b-a+1))
      this.weights=new Float32Array(this.indices.length)
    }
    let removed=0, total=0, n=0
    for(let j=l;j<=m;j++) for(let i=a;i<=b;i++) {
      const dx=(i-cx)/radius, dz=(j-cz)/radius, q=dx*dx+dz*dz
      if(q>2.341) continue
      const k=j*nx+i
      if(q<1) {
        const v=Math.min(h[k], power*(1-q)*(1-q))
        h[k]-=v
        removed+=v
      } else {
        const len=Math.sqrt(q), t=(len-1.265)/.265
        const dot=(dx*ux+dz*uz)/len
        const grain=hash(i-(nx-1)/2,j-(nz-1)/2,this.seed)
        const w=(1-t*t)**2 * Math.max(.01,1+.29*dot-.95*dot*dot)*(1+.23*grain)
        total+=w
        this.indices[n]=k; this.weights[n++]=w
      }
    }
    if(!removed) return 0
    const amount=removed*.67/Math.max(.01,total)
    for(let i=0;i<n;i++) {
      const k=this.indices[i]
      h[k]=Math.min(DEPTH*1.52,h[k]+amount*this.weights[i])
    }
    const j0=Math.max(0,l-1), j1=Math.min(nz-1,m+1)
    this.top=Math.min(this.top,j0); this.bottom=Math.max(this.bottom,j1)
    for(let j=j0;j<=j1;j++) {
      this.lo[j]=Math.min(this.lo[j],Math.max(0,a-1))
      this.hi[j]=Math.max(this.hi[j],Math.min(nx-1,b+1))
    }
    return removed
  }
}

export function sweep(field:Field,x:number,z:number,toX:number,toZ:number,r:number,ms:number,
  spray?:(x:number,z:number,ux:number,uz:number,speed:number,weight:number)=>void) {
  const dx=toX-x, dz=toZ-z, dist=Math.hypot(dx,dz)
  if(dist<.0001) return
  const steps=Math.ceil(dist/(r*.24))
  const ux=dx/dist,uz=dz/dist,step=dist/steps/r
  const speed=Math.min(1,dist*38/Math.max(1,ms)/r)
  for(let i=0;i<steps;i++) {
    const px=x+dx*(i+.5)/steps, pz=z+dz*(i+.5)/steps
    const removed=field.press(px,pz,r,ux,uz,step*.665)
    if(removed>0) spray?.(px,pz,ux,uz,speed,step)
  }
}
