(() => {
  // ---------- Custodian Protocol (FPS) ----------
  const cvs = document.getElementById('game');
  const ctx = cvs.getContext('2d');
  const W = cvs.width, H = cvs.height;
  const RAYS = W;        // one per column

  const UI = {
    root: document.getElementById('ui'),
    startBtn: document.getElementById('startBtn'),
    loreBox: document.getElementById('loreBox'),
    loreTitle: document.getElementById('loreTitle'),
    loreText: document.getElementById('loreText'),
    btnLoreClose: document.getElementById('loreClose'),
    hp: document.getElementById('hp'),
    ammo: document.getElementById('ammo'),
    frags: document.getElementById('frags'),
    obj: document.getElementById('obj'),
  };

  // Map legend: '1' wall, '0' floor, 'T' terminal (intel), 'H' hostile, 'S' spawn, 'P' pistol locker, 'X' exit
  const mapRaw = [
    '1111111111111111',
    '1S0000P0000000X1',
    '1000111100010001',
    '1T00100H00001001',
    '1000100011100001',
    '1000000000T00001',
    '1000011111000001',
    '1000000000000001',
    '1H0001111000T001',
    '1000000000000001',
    '1111111111111111'
  ];
  const MAP_W = mapRaw[0].length, MAP_H = mapRaw.length;
  let map = mapRaw.map(r=>r.split(''));

  const loreEntries = [
    {id:'brief', title:'Briefing', text:
`You are the janitor of Annex K.
A paramilitary cell has breached the lobby.
Security failed. Staff fled. You stayed.

Find the locker with a sidearm.
Gather six intel memos left on terminals.
Then reach the Crisis Room (marked X) to lock down the building.`},
    {id:'m1', title:'Memo 1', text:`The attackers call themselves the Black Process. They believe government is malware and chaos is purity.`},
    {id:'m2', title:'Memo 2', text:`Their leader, codename IRONCLAD, once worked here. He still has badge access to the lower levels.`},
    {id:'m3', title:'Memo 3', text:`The pistol lockers are old biometric models. Luckily the janitor master key overrides them.`},
    {id:'m4', title:'Memo 4', text:`Hostiles wear stolen guard uniforms. Watch the walk, not the badge.`},
    {id:'m5', title:'Memo 5', text:`Annex schematics show the Crisis Room has a dead-man switch. Secure it, and the whole building goes into lockdown.`},
    {id:'m6', title:'Memo 6', text:`Do not underestimate IRONCLAD. He knows the corridors as well as you.`},
  ];
  const discovered = new Set();

  function showLore(id){
    const entry = loreEntries.find(e=>e.id===id);
    if(!entry) return;
    UI.loreTitle.textContent = entry.title;
    UI.loreText.textContent = entry.text;
    UI.loreBox.style.display = 'flex';
    overlayOpen = true;
  }

  // Player state
  let player = {x:1.5, y:1.5, dir:0, hp:100, ammo:0, pistol:false, flashlight:true};
  for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++) if(map[y][x]==='S'){player.x=x+.5; player.y=y+.5;}

  // Hostiles
  const hostiles = {};
  for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++) if(map[y][x]==='H') hostiles[`${x},${y}`]={hp:3,cool:0};

  let keys = {}; let overlayOpen=false; let mapOpen=false; let running=false; let win=false; let lose=false;
  function tile(x,y){ return map[y]?.[x] ?? '1'; }
  function isWall(x,y){ return tile(x,y)==='1'; }

  // UI hooks
  UI.startBtn.onclick = (e)=>{ e.preventDefault(); start(); };
  UI.btnLoreClose.onclick = (e)=>{ e.preventDefault(); UI.loreBox.style.display='none'; overlayOpen=false; };
  window.addEventListener('keydown', (e)=>{
    if(!running){ start(); return; }
    keys[e.key]=true;
    if(e.key==='Escape'){ UI.loreBox.style.display='none'; overlayOpen=false; mapOpen=false; }
    if(overlayOpen) return;
    if(e.key===' '){ shoot(); }
    if(e.key==='f'||e.key==='F'){ player.flashlight=!player.flashlight; }
    if(e.key==='e'||e.key==='E'){ tryUse(); }
    if(e.key==='m'||e.key==='M'){ mapOpen=!mapOpen; }
  });
  window.addEventListener('keyup',(e)=>{ keys[e.key]=false; });
  window.addEventListener('click', ()=>{ if(!running){ start(); } else if(!overlayOpen){ shoot(); }})

  function start(){ if(running) return; running=true; UI.root.style.display='none'; showLore('brief'); loop(0); }

  // Movement
  function move(dt){
    const spd=3.0, rot=2.2;
    let dx=Math.cos(player.dir), dy=Math.sin(player.dir);
    let fx=0, fy=0;
    if(keys['w']||keys['W']||keys['ArrowUp']){ fx+=dx; fy+=dy; }
    if(keys['s']||keys['S']||keys['ArrowDown']){ fx-=dx; fy-=dy; }
    if(keys['a']||keys['A']){ fx+=-dy; fy+=dx; }
    if(keys['d']||keys['D']){ fx+=dy; fy+=-dx; }
    const len=Math.hypot(fx,fy)||1; fx/=len; fy/=len;
    const step=spd*dt; tryMove(player.x+fx*step, player.y+fy*step);
    if(keys['q']||keys['Q']||keys['ArrowLeft']) player.dir-=rot*dt;
    if(keys['e']||keys['E']||keys['ArrowRight']) player.dir+=rot*dt;
  }
  function tryMove(nx,ny){
    const r=0.2;
    if(!solid(nx, player.y)) player.x=nx;
    if(!solid(player.x, ny)) player.y=ny;
    function solid(x,y){
      const cells=[[x-r,y-r],[x+r,y-r],[x-r,y+r],[x+r,y+r]];
      return cells.some(([cx,cy])=> isWall(cx|0, cy|0) || tile(cx|0,cy|0)==='H');
    }
  }

  function tryUse(){
    const around=[[0,0],[1,0],[-1,0],[0,1],[0,-1]];
    for(const [ox,oy] of around){
      const tx=(player.x+ox)|0, ty=(player.y+oy)|0;
      const t=tile(tx,ty);
      if(t==='P'){ player.pistol=true; player.ammo=12; UI.ammo.textContent=player.ammo; UI.obj.textContent="Collect intel memos"; map[ty][tx]='0'; return; }
      if(t==='T'){ 
        const pool=['m1','m2','m3','m4','m5','m6'].filter(id=>!discovered.has(id));
        if(pool.length){ discovered.add(pool[0]); showLore(pool[0]); UI.frags.textContent=`${discovered.size}/6`; }
        map[ty][tx]='0'; return;
      }
      if(t==='X' && discovered.size>=6 && player.pistol){ win=true; return; }
    }
  }

  function shoot(){
    if(!player.pistol||player.ammo<=0) return;
    player.ammo--; UI.ammo.textContent=player.ammo;
    const hit=castRay(player.dir);
    if(!hit) return;
    const {mx,my}=hit;
    if(tile(mx,my)==='H'){
      const h=hostiles[`${mx},${my}`];
      if(h){ h.hp--; if(h.hp<=0){ delete hostiles[`${mx},${my}`]; map[my][mx]='0'; } }
    }
  }

  function enemyAI(dt){
    for(const key in hostiles){
      const [x,y]=key.split(',').map(Number);
      const h=hostiles[key];
      h.cool-=dt;
      const dx=(x+0.5)-player.x, dy=(y+0.5)-player.y; const dist=Math.hypot(dx,dy);
      if(dist<7 && visible(x+0.5,y+0.5, player.x, player.y)){
        if(h.cool<=0){ player.hp-=8; UI.hp.textContent=Math.max(0,player.hp); h.cool=1.1; screenFlash=140; if(player.hp<=0) lose=true; }
      }
    }
  }

  function visible(x0,y0,x1,y1){
    let dx=x1-x0, dy=y1-y0; const steps=Math.ceil(Math.hypot(dx,dy)*8);
    dx/=steps; dy/=steps; let cx=x0, cy=y0;
    for(let i=0;i<steps;i++){ cx+=dx; cy+=dy; const t=tile(cx|0,cy|0); if(t==='1') return false; }
    return true;
  }

  function castRay(angle){
    let sin=Math.sin(angle), cos=Math.cos(angle);
    let x=player.x, y=player.y;
    for(let i=0;i<64;i++){
      x+=cos*0.1; y+=sin*0.1; const mx=x|0, my=y|0; const t=tile(mx,my);
      if(t!=='0' && t!=='S') return {mx,my,t,dist:Math.hypot(x-player.x,y-player.y)};
    }
    return null;
  }

  let last=0, screenFlash=0;
  function loop(t){
    const dt=Math.min(0.033,(t-last)/1000||0.016); last=t;
    if(running&&!overlayOpen){ move(dt); enemyAI(dt); }
    render();
    if(running&&!win&&!lose) requestAnimationFrame(loop);
  }

  function shade([r,g,b],f){ f=Math.max(0,Math.min(1,f)); return `rgb(${(r*f)|0},${(g*f)|0},${(b*f)|0})`; }

  function render(){
    ctx.fillStyle='#0c0f14'; ctx.fillRect(0,0,W,H/2);
    ctx.fillStyle='#0a0d10'; ctx.fillRect(0,H/2,W,H/2);
    for(let col=0; col<RAYS; col++){
      const camX=2*col/RAYS-1;
      const rayDirX=Math.cos(player.dir)+camX*Math.cos(player.dir+Math.PI/2);
      const rayDirY=Math.sin(player.dir)+camX*Math.sin(player.dir+Math.PI/2);
      let mapX=player.x|0, mapY=player.y|0;
      const deltaDistX=Math.abs(1/(rayDirX||1e-6));
      const deltaDistY=Math.abs(1/(rayDirY||1e-6));
      let stepX, stepY, sideDistX, sideDistY;
      if(rayDirX<0){ stepX=-1; sideDistX=(player.x-mapX)*deltaDistX; } else { stepX=1; sideDistX=(mapX+1.0-player.x)*deltaDistX; }
      if(rayDirY<0){ stepY=-1; sideDistY=(player.y-mapY)*deltaDistY; } else { stepY=1; sideDistY=(mapY+1.0-player.y)*deltaDistY; }
      let hit=false, side=0, t='1';
      for(let i=0;i<64;i++){ 
        if(sideDistX<sideDistY){ sideDistX+=deltaDistX; mapX+=stepX; side=0; }
        else { sideDistY+=deltaDistY; mapY+=stepY; side=1; }
        t=tile(mapX,mapY); if(t!=='0'&&t!=='S'){ hit=true; break; }
      }
      if(hit){
        let perpWallDist=(side===0? (mapX-player.x+(1-stepX)/2)/rayDirX : (mapY-player.y+(1-stepY)/2)/rayDirY);
        if(perpWallDist<=0) perpWallDist=0.1;
        const lineH=(H/perpWallDist)|0;
        const drawStart=((H-lineH)/2)|0, drawEnd=((H+lineH)/2)|0;
        let base=[110,125,160];
        if(t==='T') base=[160,120,200];
        if(t==='H') base=[200,110,110];
        if(t==='X') base=[200,200,120];
        if(t==='P') base=[120,200,120];
        let brightness=1/(1+perpWallDist*0.3);
        if(side) brightness*=0.7;
        if(!player.flashlight) brightness*=0.55;
        ctx.fillStyle=shade(base,brightness);
        ctx.fillRect(col,drawStart,1,drawEnd-drawStart);
      }
    }
    ctx.fillStyle='#111'; ctx.fillRect(W/2-70,H-80,140,60);
    ctx.fillStyle='#444'; ctx.fillRect(W/2-60,H-70,120,16);
    if(screenFlash>0){ ctx.fillStyle=`rgba(255,80,80,${Math.min(0.35,screenFlash/255)})`; ctx.fillRect(0,0,W,H); screenFlash-=8; }
    if(mapOpen) drawMiniMap();
    if(lose){ drawBanner('Custodian down. Press any key to reload.'); document.onkeydown=()=>location.reload(); }
    if(win){ drawBanner('Crisis Room secured. Takeover averted. You win. Press any key to play again.'); document.onkeydown=()=>location.reload(); }
  }

  function drawMiniMap(){
    const s=8, ox=10, oy=10;
    ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillRect(ox-6,oy-6, MAP_W*s+12, MAP_H*s+12);
    for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++){
      const t=map[y][x];
      ctx.fillStyle=t==='1'?'#6b6f84': t==='T'?'#a98ccf': t==='H'?'#c66': t==='X'?'#ddd': t==='P'?'#6f6':'#23262f';
      ctx.fillRect(ox+x*s, oy+y*s, s-1, s-1);
    }
    ctx.fillStyle='#6ef3ff'; ctx.fillRect(ox+player.x*s-2, oy+player.y*s-2,4,4);
  }

  function drawBanner(text){
    ctx.fillStyle='rgba(10,12,16,.8)'; ctx.fillRect(W*0.1,H*0.4,W*0.8,H*0.2);
    ctx.strokeStyle='rgba(255,255,255,.2)'; ctx.strokeRect(W*0.1,H*0.4,W*0.8,H*0.2);
    ctx.font='16px sans-serif'; ctx.fillStyle='#e6edf3'; ctx.textAlign='center';
    ctx.fillText(text,W/2,H*0.5);
  }

  setInterval(()=>{ UI.hp.textContent=player.hp; UI.ammo.textContent=player.ammo;
    UI.frags.textContent=`${Math.min(discovered.size,6)}/6`; },200);

})();