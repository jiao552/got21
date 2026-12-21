(function (root) {
  'use strict';
  const SIZE = 42, CENTER = SIZE / 2, N = 8, MAG = 24, ZONE_TIME = 145;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const zoneRadius = t => 19 - 14 * clamp((t - 12) / (ZONE_TIME - 12), 0, 1);
  function rng(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }
  function create() {
    const random = rng(707), tiles = new Uint8Array(SIZE * SIZE), scenery = [];
    const set = (x, y, v) => { tiles[y * SIZE + x] = v; };
    for (let i = 0; i < SIZE; i++) { set(i, 0, 1); set(i, SIZE-1, 1); set(0, i, 1); set(SIZE-1, i, 1); }
    for (const [x, y, w, h, type] of [[10,9,7,5,2],[24,10,6,6,3],[27,23,8,5,2],[8,26,7,7,3],[17,18,6,3,3],[18,31,5,4,2]]) {
      for (let i = 0; i < w; i++) { set(x+i, y, i === w-2 ? 0 : type); set(x+i, y+h-1, i === 1 ? 0 : type); }
      for (let i = 1; i < h-1; i++) { set(x, y+i, type); set(x+w-1, y+i, i === 2 ? 0 : type); }
    }
    for (let i = 0; i < 310; i++) {
      const x = 1.6+random()*38.7, y = 1.6+random()*38.7;
      if (tiles[(y|0)*SIZE+(x|0)] || Math.abs(x-20.5)<1.5 || Math.hypot(x-20.5,y-26.5)<3) continue;
      const roll = random();
      scenery.push({x,y,kind:roll<.24?'tree':roll<.48?'pine':'grass',scale:.62+random()*.75});
    }
    const drones = [[20.5,21.9],[23,23.7],[16.7,22.9],[22.7,17],[19,15],[25,19.4],[15.5,25.2],[22,28.8]].map(([x,y],i) => ({x,y,hp:2,cd:1+i*.24,phase:i*.81,z:.95}));
    const supplies = [[19.5,24.5,'ammo'],[23.5,21.5,'heal'],[16.5,16.5,'ammo'],[23.5,30.5,'heal'],[27.5,19.5,'heal']].map(([x,y,kind])=>({x,y,kind}));
    return {tiles,scenery,drones,supplies,t:0,result:null,flash:0,hurt:0,hit:0,msg:'',msgTime:0,shots:0,kills:0,
      p:{x:20.5,y:26.5,a:-Math.PI/2,pitch:0,hp:100,clip:MAG,reserve:96,cd:0,reload:0,walk:0}};
  }
  function tile(g, x, y) { return x<0||y<0||x>=SIZE||y>=SIZE ? 1 : g.tiles[y*SIZE+x]; }
  function ray(g, x, y, dx, dy) {
    let ix=Math.floor(x), iy=Math.floor(y), t=0, side=0;
    const sx=dx<0?-1:1, sy=dy<0?-1:1, ax=dx===0?Infinity:Math.abs(1/dx), ay=dy===0?Infinity:Math.abs(1/dy);
    let tx=dx===0?Infinity:(dx<0?x-ix:ix+1-x)*ax, ty=dy===0?Infinity:(dy<0?y-iy:iy+1-y)*ay;
    for (let i=0;i<90;i++) {
      if (tx<ty) { t=tx; tx+=ax; ix+=sx; side=0; } else { t=ty; ty+=ay; iy+=sy; side=1; }
      const type=tile(g,ix,iy);
      if (type) { const edge=side?x+dx*t:y+dy*t; return {t,side,type,u:edge-Math.floor(edge)}; }
    }
    return {t:65,side:0,type:1,u:0};
  }
  function move(g, o, dx, dy, r) {
    const open = (x,y) => !tile(g,Math.floor(x-r),Math.floor(y-r)) && !tile(g,Math.floor(x+r),Math.floor(y-r)) && !tile(g,Math.floor(x-r),Math.floor(y+r)) && !tile(g,Math.floor(x+r),Math.floor(y+r));
    if (open(o.x+dx,o.y)) o.x+=dx;
    if (open(o.x,o.y+dy)) o.y+=dy;
  }
  function message(g, text) { g.msg=text; g.msgTime=2.1; }
  function navigation(g) {
    const px=g.p.x|0, py=g.p.y|0, target=py*SIZE+px;
    if(g.nav?.target===target)return g.nav;
    const next=new Int16Array(SIZE*SIZE).fill(-1), queue=[target]; next[target]=target;
    for(let i=0;i<queue.length;i++){
      const k=queue[i];
      for(const n of [k-1,k+1,k-SIZE,k+SIZE])if(next[n]===-1&&!g.tiles[n]){next[n]=k;queue.push(n);}
    }
    return g.nav={target,next};
  }
  function turn(g, dx, dy) {
    g.p.a=(g.p.a+dx)%(Math.PI*2);
    g.p.pitch=clamp(g.p.pitch+dy,-.60,.60);
  }
  function reload(g) {
    const p=g.p;
    if (p.reload||p.clip===MAG||p.reserve===0) return;
    p.reload=1.15;
  }
  function fire(g, events) {
    const p=g.p;
    if (p.cd||p.reload) return;
    if (!p.clip) { reload(g); if(!p.reload){p.cd=.4;message(g,'弹药耗尽 · 寻找补给');} return; }
    p.cd=.15; p.clip--; g.flash=.105; g.shots++; events.push('fire');
    const dx=Math.cos(p.a), dy=Math.sin(p.a), max=ray(g,p.x,p.y,dx,dy).t;
    let best=null, near=max;
    for (const d of g.drones) {
      if (!d.hp) continue;
      const x=d.x-p.x, y=d.y-p.y, along=x*dx+y*dy;
      const across=x*dy-y*dx, vertical=d.z-(1.03+Math.tan(p.pitch)*along);
      if(along>0 && along<near && Math.hypot(across,vertical)<.43) { best=d; near=along; }
    }
    if(best) { best.hp--; g.hit=.18; events.push('hit'); if (!best.hp) { g.kills++; message(g,`目标击落 · ${g.kills} / ${N}`); } }
    if (!p.clip) reload(g);
  }
  function step(g, dt, input={}) {
    const events=[];
    if(g.result) return events;
    dt=clamp(dt,0,.06);
    const p=g.p;
    g.t+=dt;
    for(const key of ['flash','hurt','hit','msgTime']) g[key]=Math.max(0,g[key]-dt);
    p.cd=Math.max(0,p.cd-dt);
    if(p.reload) {
      p.reload=Math.max(0,p.reload-dt);
      if(!p.reload) { const k=Math.min(MAG-p.clip,p.reserve); p.clip+=k; p.reserve-=k; events.push('reload'); }
    }
    if(input.reload) reload(g);
    let x=input.x||0, y=input.y||0;
    const len=Math.hypot(x,y);
    if(len>1){x/=len;y/=len;}
    const speed=input.sprint?4.5:3.2, ca=Math.cos(p.a), sa=Math.sin(p.a);
    if(len>.03) { move(g,p,(ca*y-sa*x)*speed*dt,(sa*y+ca*x)*speed*dt,.23); p.walk+=dt*(input.sprint?13:9); }
    if(input.fire) fire(g,events);
    for (const s of g.supplies) {
      if(s.used||Math.hypot(s.x-p.x,s.y-p.y)>.67) continue;
      if(s.kind==='heal'&&p.hp>=99) continue;
      s.used=true; events.push('supply');
      if(s.kind==='ammo') {p.reserve+=36;message(g,'补给 · 弹药 +36');}
      else {p.hp=Math.min(100,p.hp+36);message(g,'补给 · 生命值恢复');}
    }
    for (const d of g.drones) {
      if (!d.hp) continue;
      d.z=.98+Math.sin(g.t*3+d.phase)*.14;
      const dx=p.x-d.x,dy=p.y-d.y,dist=Math.hypot(dx,dy)||.001;
      const nx=dx/dist,ny=dy/dist;
      const gap=ray(g,d.x,d.y,nx,ny).t;
      const seen=gap>dist;
      if(seen){
        const approach=dist>3.4?.9:dist<1.65?-.52:0, weave=Math.sin(g.t*1.65+d.phase)*.52;
        move(g,d,(nx*approach-ny*weave)*dt,(ny*approach+nx*weave)*dt,.25);
      }else{
        const next=navigation(g).next[(d.y|0)*SIZE+(d.x|0)];
        if(next>=0){const x=next%SIZE+.5-d.x,y=Math.floor(next/SIZE)+.5-d.y, len=Math.hypot(x,y)||1;move(g,d,x/len*.93*dt,y/len*.93*dt,.25);}
      }
      d.cd-=dt;
      if(seen&&dist<6&&d.cd<=0){d.cd=1.8+(d.phase%1)*.6;p.hp-=dist<2.2?7:5;g.hurt=.24;events.push('hurt');}
    }
    if(Math.hypot(p.x-CENTER,p.y-CENTER)>zoneRadius(g.t)) {p.hp-=dt*8;g.hurt=Math.max(g.hurt,.10);}
    if(p.hp<=0){p.hp=0;g.result='lost';}
    else if(g.kills===N)g.result='won';
    return events;
  }
  const api={SIZE,CENTER,N,MAG,ZONE_TIME,clamp,zoneRadius,create,tile,ray,move,turn,step};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.LastLight=api;
})(globalThis);
