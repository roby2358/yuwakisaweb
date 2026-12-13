'use strict';

// Deterministic layered mountain silhouettes, stars and drifting embers.
function paintSky() {
    const sky = document.querySelector('#sky');
    const ctx = sky.getContext('2d');
    const w = sky.width = innerWidth, h = sky.height = innerHeight;
    const mobile = w/h<=.8, x = w*(mobile?.5:.71), y = h*(mobile?.26:.45);
    const noise = Models.noise;
    const gradient = ctx.createRadialGradient(x,y,0,x,y,Math.max(w*.58,h*.72));
    ['#71c6c4','#306983','#142b4a','#0a162d','#070e20'].forEach((c,i)=>gradient.addColorStop(i/4,c));
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,w,h);
    for(let i=0;i<w*h/2100;i++) {
        ctx.fillStyle=`rgba(225,247,255,${noise(i+8)*.78})`;
        ctx.beginPath();
        ctx.arc(w*noise(i),h*noise(i+1),noise(i+6)**3*1.35+.32,0,Math.PI*2);
        ctx.fill();
    }
    for(let i=0;i<4;i++) {
        const level=h*(.54+i*.117);
        ctx.fillStyle=['#25456399','#1b3150cf','#101e39','#091327'][i];
        ctx.beginPath();
        ctx.moveTo(0,h);
        for(let j=0;j<=200;j++) {
            const ridge = Math.sin(j*.145+i*4)*.073+Math.sin(j*.35+i*9)*.033+noise(j+i)*.035;
            const py=level+h*(ridge-.18*Math.abs(j/100-1)**4);
            ctx.lineTo(w*j/200,py);
            if(i<2) continue;
            for(let n=0;n<4;n++) {
                const px=w*(j+n/4)/200, size=h*(.018+noise(j*n+i+j)*.09)*(i-1);
                ctx.lineTo(px-size*.17,py+10);
                ctx.lineTo(px,py-size);
                ctx.lineTo(px+size*.17,py+10);
                ctx.lineTo(px,py+10);
            }
        }
        ctx.lineTo(w,h);
        ctx.fill();
    }
    const shade=ctx.createLinearGradient(0,0,mobile?0:w*.6,mobile?h:0);
    shade.addColorStop(0,mobile?'#060d2100':'#070d20aa');
    shade.addColorStop(1,mobile?'#060d21ef':'#070d2000');
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,w,h);
    ctx.shadowColor='#ffc738';
    ctx.shadowBlur=8;
    for(let i=0;i<100;i++){
        ctx.fillStyle=`rgba(255,211,104,${.2+.8*noise(i+120)})`;
        const px=w*noise(540+i), py=h*noise(i+654);
        const s = .5+noise(i+120)**4*2;
        ctx.beginPath();
        ctx.moveTo(px,py-2*s);
        ctx.lineTo(px+s,py);
        ctx.lineTo(px,py+2*s);
        ctx.lineTo(px-s,py);
        ctx.fill();
    }
}

function setupMenu() {
    paintSky();
    const glow = document.createElement('div');
    glow.id='fireflies';
    for(let i=0;i<32;i++) {
        const spark=document.createElement('i');
        spark.style.left=`${Models.noise(i+118)*100}%`;
        spark.style.top=`${Models.noise(i+292)*95+5}%`;
        spark.style.animationDelay=`${-Models.noise(i)*8}s`;
        glow.appendChild(spark);
    }
    document.querySelector('#intro-overlay').prepend(glow);
    window.addEventListener('resize',paintSky);
    const stop = titleScene(view.realm);
    function leave() {
        stop();
        window.removeEventListener('resize',paintSky);
        sound.init();
    }
    for(const id of ['intro-new','intro-continue']) document.getElementById(id).addEventListener('click',leave,{capture:true,once:true});
    document.querySelector('#guide').onclick=()=>document.querySelector('#manual').showModal();
    document.querySelector('#full').onclick=()=>document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    const audio = document.querySelector('#audio');
    audio.onclick=()=>{
        sound.muted=!sound.muted;
        audio.classList.toggle('muted',sound.muted);
        audio.title=sound.muted?'Enable sound':'Mute sound';
        audio.setAttribute('aria-label',audio.title);
        sound.init();
        sound.tick();
    };
}
setupMenu();
new ResizeObserver(([entry])=>{
    document.body.style.setProperty('--hud-height',`${entry.target.offsetHeight+10}px`);
}).observe(document.querySelector('#hud'));
