import assert from 'node:assert/strict';
import test from 'node:test';
import {camera,corners,cylinder,ringPoints,extrudeOutline} from '../src/labs/optical3d/project.ts';

test('perspective optical-plane picking exactly inverts projected laser angles on mobile and desktop',()=>{
  for(const [w,h] of [[290,380],[356,380],[920,460]]){
    const mobile=w<500;
    const bound=[...corners([-1.89,-1.89,-.31],[1.89,1.89,-.1]),...ringPoints([0,0,.80],1.97,64)];
    const c=camera([3,-5.3,mobile?7.8:6.4],[0,0,.10],bound,w,h,mobile?4:18,37);
    for(let deg=0;deg<90;deg+=1.7){
      const a=deg*Math.PI/180,v=[-1.45*Math.sin(a),1.45*Math.cos(a),.47];
      const pos=c.project(v),at=c.plane(pos.x,pos.y,.47);
      assert.ok(at);
      assert.ok(Math.hypot(...v.map((x,i)=>x-at[i]))<1e-10);
      const result=Math.atan2(-at[0],at[1])*180/Math.PI;
      assert.ok(Math.abs(result-deg)<1e-9);
    }
  }
});

test('glass outline has real height and the source cylinder has finite axial geometry',()=>{
  const outline=ringPoints([0,0,.16],.98,56,Math.PI,Math.PI*2);
  const glass=extrudeOutline(outline,.73,[145,218,235],.24);
  assert.equal(glass[0].vertices.every(v=>v[2]===.73),true);
  assert.equal(glass[1].vertices.every(v=>v[2]===.16),true);
  assert.equal(glass.length,outline.length+2);
  const tube=cylinder([-36,0,17],[-15.5,0,17],3.7,[151,174,184],32);
  const bounds=tube.flatMap(f=>f.vertices);
  assert.equal(Math.min(...bounds.map(v=>v[0])),-36);
  assert.equal(Math.max(...bounds.map(v=>v[0])),-15.5);
  assert.ok(Math.abs(Math.max(...bounds.map(v=>v[2]))-20.7)<1e-10);
});
