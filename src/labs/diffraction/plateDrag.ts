import type { Camera, V3 } from '../optical3d/project';

type Point = {x: number; y: number};
const MIN_L = 20, MAX_L = 50;
const FACE_X = -.19;

/** Pick the projected physical slit plate, not empty canvas. Invert the camera
 * ray against its vertical face so an off-centre grasp retains its offset. */
export function graspSlitPlate(camera:Camera, distance:number, point:Point):((dx:number)=>number)|null {
  const p=camera.plane(point.x,point.y,0),q=camera.plane(point.x,point.y,14);
  if (!p || !q || Math.abs(q[0]-p[0])<1e-8) return null;
  const t=(distance+FACE_X-p[0])/(q[0]-p[0]);
  const y=p[1]+t*(q[1]-p[1]),z=t*14;
  if (Math.abs(y)>12.2 || z<2.55 || z>14.4) return null;
  const xOnRail=(l:number)=>camera.project([l+FACE_X,y,z] as V3).x;
  // Perspective is monotone but not linear along this rail.
  return (dx:number)=>{
    if (!Number.isFinite(dx)) return distance;
    const desired=xOnRail(distance)+dx;
    let lo=MIN_L,hi=MAX_L;
    const increasing=xOnRail(hi)>xOnRail(lo);
    for (let i=0;i<18;i++){
      const mid=(lo+hi)/2;
      if ((xOnRail(mid)<desired)===increasing) lo=mid; else hi=mid;
    }
    return Math.round((lo+hi)/2);
  };
}
