const test = require('node:test');
const A = require('node:assert/strict');
const C = require('../core.js');

test('forward, strafe, diagonal normalization and walls', () => {
  const x=C.create(), y=C.create();
  C.step(x,.05,{y:1}); C.step(y,.05,{x:1,y:1});
  A.ok(x.p.y<26.5); A.ok(y.p.x>20.5);
  A.ok(Math.abs(Math.hypot(y.p.x-20.5,y.p.y-26.5)-.16)<1e-8);
  const p={x:1.3,y:5}; C.move(x,p,-.2,0,.23); A.equal(p.x,1.3);
  A.equal(C.ray(x,p.x,p.y,-1,0).type,1);
});

test('drone takes two aimed hits and players can reload', () => {
  const g=C.create();
  A.deepEqual(C.step(g,.016,{fire:true}),['fire','hit']);
  for(let i=0;i<4;i++) C.step(g,.05,{fire:true});
  A.equal(g.kills,1);A.equal(g.p.clip,22);
  C.step(g,.05,{reload:true});
  for(let i=0;i<24;i++) C.step(g,.05);
  A.equal(g.p.clip,24);A.equal(g.p.reserve,94);
});

test('cover blocks shots and looking up changes aim', () => {
  const g=C.create();g.tiles[24*C.SIZE+20]=2;
  A.deepEqual(C.step(g,.016,{fire:true}),['fire']);
  const y=C.create();C.turn(y,0,.6);
  A.deepEqual(C.step(y,.016,{fire:true}),['fire']);
});

test('walking over supplies picks them up', () => {
  const g=C.create();g.p.x=19.5;g.p.y=25.2;
  A.ok(C.step(g,.05,{y:1}).includes('supply'));
  A.equal(g.p.reserve,132);
  g.p.x=23.5;g.p.y=21.5;g.p.hp=78;
  A.ok(C.step(g,.01).includes('supply'));A.equal(g.p.hp,100);
});

test('final kill wins; shrinking zone can end a match', () => {
  const g=C.create();g.drones.slice(1).forEach(d=>{d.hp=0;});g.kills=C.N-1;
  for(let i=0;i<6;i++) C.step(g,.05,{fire:true});
  A.equal(g.result,'won');const t=g.t;C.step(g,.05);A.equal(g.t,t);
  const y=C.create();y.t=C.ZONE_TIME;y.p.hp=.1;y.p.x=3;y.p.y=3;
  C.step(y,.05);A.equal(y.result,'lost');A.equal(y.p.hp,0);
});

test('all drones can be reached and defeated in a full match', () => {
  const g = C.create(), p = g.p;
  for (let i = 0; i < 3600 && !g.result; i++) {
    const live = g.drones.filter(d => d.hp).map(d => {
      const dx = d.x-p.x, dy = d.y-p.y;
      return {d, dx, dy, dist:Math.hypot(dx,dy)};
    });
    const target = live.filter(o => o.dist > .01 &&
      C.ray(g,p.x,p.y,o.dx/o.dist,o.dy/o.dist).t > o.dist).sort((a,b) => a.dist-b.dist)[0];
    if (target) {
      p.a = Math.atan2(target.dy,target.dx);
      p.pitch = Math.atan2(target.d.z-1.03,target.dist);
    }
    C.step(g,1/60,{fire:!!target});
  }
  A.equal(g.result,'won',`eliminated ${g.kills}/${C.N}, with ${p.hp} HP left`);
});
