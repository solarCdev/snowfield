import type { Stroke } from '../sharing/scene.ts'
export function paint(canvas:HTMLCanvasElement,lines:Stroke[]) {
  const ctx=canvas.getContext('2d')!
  ctx.save()
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.scale(canvas.width/255,canvas.height/255)
  ctx.lineCap=ctx.lineJoin='round'
  for(const stroke of lines) {
    ctx.globalCompositeOperation=stroke.mode==='erase'?'destination-out':'source-over'
    ctx.lineWidth=stroke.width
    ctx.strokeStyle=stroke.color
    const [x,y]=stroke.points[0]
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.01,y)
    for(const [u,v] of stroke.points)ctx.lineTo(u,v)
    ctx.stroke()
  }
  ctx.restore()
}
