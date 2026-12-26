import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisRange, axisTicks, niceAxis, chartFormat, finitePoints, mapPoint } from '../src/components/common/chartMath.ts';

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

test('nice axis ticks use simple decimal divisions and preserve all observations',()=>{
  const x=niceAxis({min:0,max:3.5},2);
  assert.deepEqual(x,{range:{min:0,max:4},ticks:[0,2,4]});
  const y=niceAxis({min:-60,max:150},3);
  assert.ok(y.range.min<=-60 && y.range.max>=150);
  assert.ok(y.ticks.includes(0));
  assert.ok(y.ticks.every(v=>Number.isInteger(v)));
  const pressures=niceAxis({min:0,max:1596.3},3);
  assert.ok(pressures.range.max>=1596.3);
  const point=mapPoint({x:3.5,y:1596.3},x.range,pressures.range,{left:40,top:20,width:120,height:100});
  assert.ok(point.x<160 && point.y>20);
});
test('rolling time ticks stay within the exact observed time interval',()=>{
  const exact={min:1.37,max:6.91};
  const axis=niceAxis(exact,4,false);
  assert.deepEqual(axis.range,exact);
  assert.ok(axis.ticks.length>1 && axis.ticks.every(t=>t>=exact.min && t<=exact.max));
});
test('small decimal nice ticks do not display binary rounding artifacts',()=>{
  assert.deepEqual(niceAxis({min:0,max:0.3},3).ticks,[0,0.1,0.2,0.3]);
});
