(() => {
  'use strict';
  const C=LastLight, $=id=>document.getElementById(id), app=$('app'), canvas=$('view');
  const ctx=canvas.getContext('2d',{alpha:false}), map=$('map').getContext('2d');
  const hud=$('hud'), menu=$('menu'), start=$('start'), keys=new Set();
  const coarse=matchMedia('(pointer: coarse)');
  let g=C.create(), state='menu', touch=coarse.matches, pressed=false, reload=false, drag=null, joy=null, look=null, fireId=null;
  let stickX=0,stickY=0, last=0, hudAt=0, audio, depth, sky, ground, fallback=false;
  const cam=.79, eye=1.03, COLORS=[[0,0,0],[92,106,81],[163,131,84],[126,139,121]];
  const GROUND_SHADES=['#a1a07334','#242d2440','#a5a16f2e','#73805460'];
  const messages={menu:['余晖禁区','L A S T   L I G H T','安全区正在收缩。搜索林地与废弃营地，消灭 8 架巡逻无人机，活到最后。','进入禁区'],
    paused:['行动暂停','O P E R A T I O N   H O L D','行动计时已暂停，准备好后可以继续探索。','继续行动'],
    won:['撤离成功','M I S S I O N   C L E A R','所有巡逻无人机已被消灭。','再次进入'],
    lost:['行动终止','S I G N A L   L O S T','留意安全区，并利用掩体和补给。','重新部署']};
  function resize(){
    const width=app.clientWidth,height=app.clientHeight;
    const scale=Math.min(.76,960/Math.max(1,width));
    canvas.width=Math.max(1,Math.round(width*scale)); canvas.height=Math.max(1,Math.round(height*scale));
    depth=new Float32Array(Math.ceil(canvas.width/2));
    sky=ctx.createLinearGradient(0,0,0,canvas.height*.64);
    sky.addColorStop(0,'#697d7a');sky.addColorStop(.63,'#aaa385');sky.addColorStop(1,'#eed0a0');
  }
  function silhouette(kind){
    const c=document.createElement('canvas');c.width=96;c.height=96;
    const a=c.getContext('2d');
    const poly=(color,...xy)=>{a.fillStyle=color;a.beginPath();a.moveTo(xy[0],xy[1]);for(let i=2;i<xy.length;i+=2)a.lineTo(xy[i],xy[i+1]);a.closePath();a.fill();};
    if(kind==='tree'||kind==='pine'){
      poly('#433e2c',44,96,47,38,53,34,55,96);
      if(kind==='tree'){
        poly('#334431',7,52,13,31,25,28,24,17,39,10,55,13,67,7,82,19,82,29,92,37,83,57,68,61,61,68,44,62,32,68,19,61);
        poly('#566147',9,48,17,33,30,29,25,20,40,11,52,17,65,10,76,17,72,27,56,23,48,37,35,36,30,47);
        poly('#647053',21,26,30,18,44,15,48,21,35,23,31,32);
      }else{
        poly('#2d4034',50,3,71,32,64,30,85,56,73,54,91,76,52,72,9,80,22,55,15,58,35,31,29,33);
        poly('#50604a',50,3,50,38,26,75,9,80,22,55,15,58,35,31,29,33);
      }
    }else if(kind==='grass'){
      for(let i=0;i<18;i++){const x=9+(i*31)%78,h=22+(i*17)%69;poly(['#62764b','#43583a','#7c8050'][i%3],x,96,x-6+(i*11)%22,96-h,x+5,96);}
    }else if(kind==='drone'){
      a.fillStyle='#222927';a.fillRect(10,43,76,8);a.fillStyle='#747b6c';a.fillRect(1,32,28,5);a.fillRect(67,32,28,5);
      poly('#121c1b',26,41,37,33,59,33,70,41,66,61,54,71,42,71,30,61);
      poly('#a3aa96',26,41,37,33,59,33,70,41,58,48,39,48);
      a.fillStyle='#ef8767';a.fillRect(40,50,16,9);a.fillStyle='#ffe0af';a.fillRect(45,52,7,4);
      a.fillStyle='#9ea78e';a.fillRect(9,53,11,3);a.fillRect(75,53,11,3);
    }else{
      const green=kind==='heal';
      poly(green?'#355b49':'#6d5b38',14,44,81,44,81,90,14,90);
      poly(green?'#90caa2':'#d9b874',14,44,25,32,88,32,81,44);
      poly('#29372b',81,44,88,32,88,79,81,90);
      a.fillStyle='#f5e7b7';
      if(green){a.fillRect(42,54,10,28);a.fillRect(33,63,28,9);}
      else for(let i=0;i<3;i++)a.fillRect(31+i*13,54,7,25);
    }
    return c;
  }
  const sprites=Object.fromEntries(['tree','pine','grass','drone','ammo','heal'].map(k=>[k,silhouette(k)]));
  function draw(){
    const w=canvas.width,h=canvas.height,p=g.p;
    const a=state==='menu'?-1.48+Math.sin(performance.now()/6200)*.14:p.a;
    const pitch=state==='menu'?.08:p.pitch, f=w/(2*cam), horizon=h/2+Math.tan(pitch)*f;
    const cy=Math.cos(a),sy=Math.sin(a), band=Math.max(0,Math.min(h,horizon));
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    const sunX=w*.72+(a+1.5)*w*.12,sunY=horizon-h*.22;
    if(sunY>0&&sunY<h){ctx.fillStyle='#efd6a3';ctx.beginPath();ctx.arc(sunX,sunY,h*.039,0,Math.PI*2);ctx.fill();}
    for(let layer=0;layer<3;layer++){
      ctx.fillStyle=['#92947b','#7e896e','#69785e'][layer];ctx.beginPath();ctx.moveTo(0,band);
      for(let x=0;x<=w+12;x+=12){const n=x/w*7+a*.9;ctx.lineTo(x,band-h*(.04+layer*.018+Math.sin(n*2.1+layer)*.026+Math.sin(n*4.2+layer)*.012));}
      ctx.lineTo(w,band);ctx.fill();
    }
    if(band<h){
      ground=ctx.createLinearGradient(0,band,0,h);ground.addColorStop(0,'#81825b');ground.addColorStop(1,'#424e34');
      ctx.fillStyle=ground;ctx.fillRect(0,band,w,h-band);
      const zone=C.zoneRadius(g.t), inner=(zone-.37)**2, outer=(zone+.37)**2;
      for(let y=Math.max(0,Math.ceil(band/5)*5);y<h;y+=5){
        const z=eye*f/Math.max(1,y-horizon);if(z>35)continue;
        for(let x=0;x<w;x+=12){
          const s=(x+6-w*.5)/f*z, wx=p.x+cy*z-sy*s, wy=p.y+sy*z+cy*s;
          const gx=wx*3|0, gy=wy*3|0, n=(Math.imul(gx,91815541)^Math.imul(gy,62413573))>>>0;
          const r2=(wx-C.CENTER)**2+(wy-C.CENTER)**2;
          ctx.fillStyle=state!=='menu'&&r2>=inner&&r2<=outer?'#e2db81bd':Math.abs(wx-20.5)<1.1?'#b7a17466':GROUND_SHADES[(n>>>4)%4];
          ctx.fillRect(x,y,12,5);
        }
      }
    }
    for(let x=0;x<w;x+=2){
      const c=(x+.5-w*.5)/f, r=C.ray(g,p.x,p.y,cy-sy*c,sy+cy*c), z=Math.max(.05,r.t);
      depth[x>>1]=z;
      const top=horizon-(1.94-eye)*f/z,bottom=horizon+eye*f/z;
      if(bottom<0||top>h)continue;
      const color=COLORS[r.type], shade=(r.side?.82:1)*(r.u<.055?.77:1)*Math.max(.30,1-z*.029);
      const fog=Math.min(.73,z*.016), rgb=color.map((v,i)=>Math.round(v*shade*(1-fog)+[132,138,111][i]*fog));
      ctx.fillStyle=`rgb(${rgb.join(',')})`;ctx.fillRect(x,top,2,bottom-top+1);
      ctx.fillStyle='#131b1a36';
      for(let i=1;i<=3;i++){const y=top+(bottom-top)*i/4;ctx.fillRect(x,y,2,Math.max(1,.014*f/z));}
      ctx.fillStyle='#ebdabc58';ctx.fillRect(x,top,2,Math.max(1,.029*f/z));
    }
    const objects=[];
    function add(o,kind,size,center){
      const dx=o.x-p.x,dy=o.y-p.y,z=dx*cy+dy*sy;
      if(z<.22||z>42)return;
      const screen=w*.5+(-dx*sy+dy*cy)*f/z, pixels=size*f/z;
      if(screen+pixels*.5<0||screen-pixels*.5>w)return;
      objects.push({z,kind,pixels,x:screen-pixels*.5,y:horizon-(center-eye)*f/z-pixels*.5});
    }
    for(const o of g.scenery){const size=(o.kind==='grass'?.52:3.55)*o.scale;add(o,o.kind,size,size*.5);}
    for(const o of g.supplies)if(!o.used)add(o,o.kind,.62,.31);
    for(const o of g.drones)if(o.hp)add(o,'drone',.98,o.z);
    objects.sort((a,b)=>b.z-a.z);
    for(const o of objects){
      const sprite=sprites[o.kind],from=Math.max(0,Math.ceil(o.x/2)*2),to=Math.min(w,o.x+o.pixels);
      let begin=null;
      for(let x=from;x<=to+2;x+=2){
        const visible=x<to&&depth[x>>1]>o.z;
        if(visible&&begin===null)begin=x;
        if(!visible&&begin!==null){const dx=Math.min(x,to)-begin, sx=(begin-o.x)/o.pixels*96;if(dx>0) ctx.drawImage(sprite,sx,0,dx/o.pixels*96,96,begin,o.y,dx,o.pixels);begin=null;}
      }
    }
    if(state!=='menu')drawTool(w,h,p);
    if(g.hurt&&state!=='menu'){
      const edge=ctx.createRadialGradient(w*.5,h*.5,h*.16,w*.5,h*.5,Math.max(w,h)*.62);
      edge.addColorStop(0,'#8a241700');edge.addColorStop(1,`rgba(172,47,30,${Math.min(.85,g.hurt*3.4)})`);
      ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    }
  }
  function drawTool(w,h,p){
    const scale=Math.min(w*.0042,h*.0052),bob=Math.sin(p.walk)*3+(g.flash?5:0);
    ctx.save();ctx.translate(w*.59+Math.cos(p.walk*.5)*4,h+bob+(p.reload?Math.sin(p.reload/1.15*Math.PI)*h*.34:0));ctx.scale(scale,scale);
    const shape=(c,points)=>{ctx.fillStyle=c;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();};
    shape('#322e22',[[-32,8],[-26,-21],[-15,-33],[-2,-28],[34,-19],[61,0]]);
    shape('#252e2c',[[-28,-16],[-54,-70],[-50,-85],[-37,-86],[-6,-58],[18,-42],[30,-13],[21,2]]);
    shape('#677369',[[-51,-77],[-50,-85],[-37,-86],[-6,-58],[13,-50],[18,-42],[2,-43],[-26,-58]]);
    shape('#acbb7d',[[-35,-72],[-12,-56],[-9,-51],[-30,-65]]);
    shape('#111e1a',[[-53,-84],[-56,-93],[-51,-97],[-42,-90],[-41,-84]]);
    if(g.flash){shape('#f6b36d',[[-51,-89],[-71,-96],[-63,-102],[-66,-120],[-53,-108],[-43,-115],[-44,-101],[-36,-98]]);shape('#fff4b9',[[-52,-91],[-61,-103],[-55,-109],[-45,-98]]);}
    ctx.restore();
  }
  function updateHUD(){
    const p=g.p, deg=(Math.round(p.a*180/Math.PI)+450)%360;
    $('bearing').textContent=`${['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8]} · ${String(deg).padStart(3,'0')}°`;
    $('hp').textContent=Math.ceil(p.hp);$('hp-bar').style.width=`${p.hp}%`;
    $('clip').textContent=p.reload?'…':p.clip;$('reserve').textContent=p.reserve;
    $('remaining').textContent=String(C.N-g.kills).padStart(2,'0');
    $('feed').textContent=p.reload?'正在换弹':g.msgTime?g.msg:fallback&&!touch?'拖动鼠标瞄准 / 空格开火':g.t<2?'清除巡逻无人机':' ';$('cross').classList.toggle('hit',g.hit>0);
    const radius=C.zoneRadius(g.t),outside=Math.hypot(p.x-C.CENTER,p.y-C.CENTER)>radius, seconds=Math.max(0,Math.ceil(C.ZONE_TIME-g.t));
    $('zone').textContent=outside?'警告 · 安全区外':seconds?`收圈 · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`:'最终安全区';$('zone').classList.toggle('danger',outside);
    const m=144/C.SIZE;
    map.fillStyle='#19271e';map.fillRect(0,0,144,144);map.fillStyle='#777b5b';
    g.tiles.forEach((v,i)=>{if(v)map.fillRect((i%C.SIZE)*m,Math.floor(i/C.SIZE)*m,m,m);});
    map.strokeStyle='#cee58a';map.lineWidth=1.3;map.beginPath();map.arc(C.CENTER*m,C.CENTER*m,radius*m,0,Math.PI*2);map.stroke();
    for(const o of g.drones){if(o.hp&&Math.hypot(p.x-o.x,p.y-o.y)<9){map.fillStyle='#ee9c76';map.fillRect(o.x*m-1,o.y*m-1,3,3);}}
    map.save();map.translate(p.x*m,p.y*m);map.rotate(p.a);map.fillStyle='#f1f4cc';map.beginPath();map.moveTo(6,0);map.lineTo(-3,-3);map.lineTo(-3,3);map.fill();map.restore();
  }
  function sound(event){
    if(!audio||audio.state!=='running')return;
    const now=audio.currentTime,o=audio.createOscillator(),v=audio.createGain(), tunes={fire:[115,31,.09,'sawtooth'],hit:[620,360,.10,'triangle'],hurt:[95,47,.17,'triangle'],reload:[360,530,.10,'triangle'],supply:[530,740,.16,'sine']};
    const [f1,f2,len,type]=tunes[event];o.type=type;o.frequency.setValueAtTime(f1,now);o.frequency.exponentialRampToValueAtTime(f2,now+len);v.gain.setValueAtTime(event==='fire'?.068:.052,now);v.gain.exponentialRampToValueAtTime(.001,now+len);o.connect(v);v.connect(audio.destination);o.start(now);o.stop(now+len);
  }
  function resetInput(){keys.clear();pressed=false;reload=false;drag=joy=look=fireId=null;stickX=stickY=0;$('knob').style.transform='';}
  function setState(next){
    state=next;app.dataset.state=next;hud.hidden=next!=='play';menu.hidden=next==='play';$('touch').hidden=!touch;
    if(next==='play'){updateHUD();return;}
    hudAt=-1;
    resetInput();if(document.pointerLockElement===canvas)document.exitPointerLock();
    const [title,sub,brief,label]=messages[next];$('title').textContent=title;$('subtitle').textContent=sub;
    $('brief').textContent=(next==='won'||next==='lost')?`存活 ${Math.floor(g.t)} 秒 · 击落 ${g.kills}/${C.N} · 发射 ${g.shots} 次。${brief}`:brief;
    start.replaceChildren(document.createTextNode(label+' '));const icon=document.createElement('span');icon.textContent='↗';start.append(icon);
    if(next!=='menu')start.focus({preventScroll:true});
  }
  function begin(){
    if(state!=='paused')g=C.create();
    setState('play');start.blur();
    try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){audio ||= new Audio();audio.resume().catch(()=>{});}}catch{}
    if(!touch){
      fallback=true;
      try{const request=canvas.requestPointerLock?.();request?.catch(()=>{});}catch{}
    }
  }
  const pause=()=>{if(state==='play')setState('paused');};
  start.addEventListener('click',begin);$('pause').addEventListener('click',pause);
  coarse.addEventListener('change',e=>{touch=e.matches;$('touch').hidden=!touch;resetInput();});
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement===canvas) fallback=false;
    else if(!fallback)pause();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('blur',pause);
  window.addEventListener('keydown',e=>{
    if(state!=='play')return;
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause();return;}
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','KeyR','KeyI','KeyJ','KeyK','KeyL'].includes(e.code)){
      e.preventDefault();keys.add(e.code);if(e.code==='KeyR'&&!e.repeat)reload=true;
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  document.addEventListener('mousemove',e=>{if(state==='play'&&document.pointerLockElement===canvas)C.turn(g,e.movementX*.00245,-e.movementY*.00245);});
  document.addEventListener('mousedown',e=>{if(state==='play'&&document.pointerLockElement===canvas&&e.button===0)pressed=true;});
  document.addEventListener('mouseup',e=>{if(e.button===0){pressed=false;drag=null;}});
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&state==='play'){touch=true;$('touch').hidden=false;return;}
    if(state==='play'&&fallback&&e.button===0){drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);}
  });
  canvas.addEventListener('pointermove',e=>{
    if(state==='play'&&fallback&&drag){C.turn(g,(e.clientX-drag[0])*.006,-(e.clientY-drag[1])*.006);drag=[e.clientX,e.clientY];}
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{drag=null;});
  function joystick(e){
    const r=$('stick').getBoundingClientRect(), radius=r.width*.35, x=(e.clientX-r.left-r.width*.5)/radius,y=(e.clientY-r.top-r.height*.5)/radius, len=Math.max(1,Math.hypot(x,y));
    stickX=x/len;stickY=-y/len;$('knob').style.transform=`translate(${stickX*radius}px,${-stickY*radius}px)`;
  }
  $('stick').addEventListener('pointerdown',e=>{if(joy===null){joy=e.pointerId;e.currentTarget.setPointerCapture(joy);joystick(e);}});
  $('stick').addEventListener('pointermove',e=>{if(e.pointerId===joy)joystick(e);});
  $('look').addEventListener('pointerdown',e=>{if(!look){look={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}});
  $('look').addEventListener('pointermove',e=>{if(look?.id===e.pointerId){C.turn(g,(e.clientX-look.x)*.006,-(e.clientY-look.y)*.006);look.x=e.clientX;look.y=e.clientY;}});
  $('fire').addEventListener('pointerdown',e=>{if(fireId===null){fireId=e.pointerId;e.currentTarget.setPointerCapture(fireId);pressed=true;}});
  $('reload').addEventListener('click',()=>{reload=true;});
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    $('stick').addEventListener(type,e=>{if(e.pointerId===joy){joy=null;stickX=stickY=0;$('knob').style.transform='';}});
    $('look').addEventListener(type,e=>{if(e.pointerId===look?.id)look=null;});
    $('fire').addEventListener(type,e=>{if(e.pointerId===fireId){fireId=null;pressed=false;}});
  }
  function frame(now){
    const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
    if(state==='play'){
      const down=(a,b)=>Number(keys.has(a)||keys.has(b));
      const aimX=down('KeyL')-down('KeyJ'),aimY=down('KeyI')-down('KeyK');
      if(aimX||aimY)C.turn(g,aimX*dt*1.75,aimY*dt*1.25);
      const events=C.step(g,dt,{x:stickX+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),y:stickY+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),sprint:keys.has('ShiftLeft')||keys.has('ShiftRight'),fire:pressed||keys.has('Space'),reload});
      reload=false;events.forEach(sound);
      if(now>hudAt){updateHUD();hudAt=now+75;}
      if(g.result)setState(g.result);
    }
    if(state==='play'||state==='menu'||hudAt===-1){draw();if(hudAt===-1)hudAt=0;}
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize',()=>{resize();hudAt=-1;});resize();setState('menu');requestAnimationFrame(frame);
})();
