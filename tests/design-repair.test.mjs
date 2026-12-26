import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisRange, axisTicks, chartFormat, finitePoints, mapPoint } from '../src/components/common/chartMath.ts';

test('graph domain includes signed observations even if previous bounds were positive',()=>{
  assert.deepEqual(axisRange([-60,60],0,120), {min:-60,max:120});
  const p=mapPoint({x:15,y:-60},axisRange([15],0,120),axisRange([-60,60],0,120),{left:40,top:20,width:120,height:180});
  assert.deepEqual(p,{x:55,y:200});
});
test('measured gas pressure and Kepler values expand domain rather than being silently clipped',()=>{
  assert.deepEqual(axisRange([1596.3],0,320),{min:0,max:1596.3});
  assert.deepEqual(axisRange([1,15.625],0,12),{min:0,max:15.625});
});
test('fractional end points are not rounded to integers',()=>{
  assert.equal(chartFormat(3.5),'3,5');
  assert.equal(chartFormat(3.2),'3,2');
  assert.equal(chartFormat(-2.5),'-2,5');
  assert.deepEqual(axisTicks({min:0,max:3.5},2),[0,1.75,3.5]);
});
test('nonfinite samples excluded; domains and mapped offsets remain finite',()=>{
  assert.deepEqual(finitePoints([{x:0,y:5},{x:1,y:NaN},{x:Infinity,y:1}]),[{x:0,y:5}]);
  const domain=axisRange([0,NaN],0,0);
  assert.ok(domain.max > domain.min);
  const point=mapPoint({x:0,y:0},domain,domain,{left:10,top:15,width:100,height:80});
  assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y));
});
