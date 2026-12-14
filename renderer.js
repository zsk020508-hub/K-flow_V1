const $ = (id) => document.getElementById(id);
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const defs = [
  {id:'f1',kind:'fader',code:'F1',name:'ENERGY',desc:'整体能量 / 动态强度',value:.18},
  {id:'f2',kind:'fader',code:'F2',name:'GROOVE',desc:'自由时间 → 强律动',value:.12},
  {id:'f3',kind:'fader',code:'F3',name:'STYLE',desc:'Ambient → Techno',value:.08},
  {id:'f4',kind:'fader',code:'F4',name:'TEMPO',desc:'节拍速度 / BPM',value:(82-60)/100},
  {id:'f5',kind:'fader',code:'F5',name:'DENSITY',desc:'事件数量 / 声音层数',value:.16},
  {id:'f6',kind:'fader',code:'F6',name:'PERCUSSION',desc:'鼓组与打击乐占比',value:.05},
  {id:'f7',kind:'fader',code:'F7',name:'TEXTURE',desc:'纯净 → 复杂 → 破碎',value:.12},
  {id:'f8',kind:'fader',code:'F8',name:'TRANSITION',desc:'段落发展 / 结构变化',value:.08},
  {id:'k1',kind:'knob',code:'K1',name:'SPACE',desc:'混响空间 / 延迟反馈',value:.32},
  {id:'k2',kind:'knob',code:'K2',name:'FILTER',desc:'频谱亮度 / 谐振',value:.72},
  {id:'k3',kind:'knob',code:'K3',name:'GRAIN',desc:'切片 / 颗粒化',value:.08},
  {id:'k4',kind:'knob',code:'K4',name:'DRIVE',desc:'饱和 / 失真强度',value:.04},
  {id:'k5',kind:'knob',code:'K5',name:'FORM',desc:'流体 / 粒子 / 几何',value:.22},
  {id:'k6',kind:'knob',code:'K6',name:'MOTION',desc:'视觉运动速度',value:.30},
  {id:'k7',kind:'knob',code:'K7',name:'V-DENSITY',desc:'视觉结构密度',value:.24},
  {id:'k8',kind:'knob',code:'K8',name:'COLOR',desc:'色相 / 饱和度',value:.48}
];
const params = Object.fromEntries(defs.map(d=>[d.id,d.value]));
const midiMap = JSON.parse(localStorage.getItem('flowMidiMap')||'{}');
let learnTarget = null, midiConnected = false, audio = null, running = false;
let lastMidi = '—', eventCount = 0, lastBeat = 0, beatTimer = null;

function cardHTML(d){
  const isKnob=d.kind==='knob';
  return `<div class="control-card" id="card-${d.id}"><div class="code">${d.code}</div><div class="name">${d.name}</div><div class="desc">${d.desc}</div>${isKnob?`<div class="knob-glyph" id="glyph-${d.id}"></div>`:`<div class="fader-track" id="track-${d.id}" style="--level:${d.value*100}%"><i></i><b></b></div>`}<div class="value-line"><strong id="value-${d.id}">${Math.round(d.value*100)}</strong><small>${d.id==='f4'?'BPM%':'%'}</small></div><button class="learn" id="learn-${d.id}">MIDI LEARN</button></div>`;
}
$('knobGrid').innerHTML=defs.filter(d=>d.kind==='knob').map(cardHTML).join('');
$('faderGrid').innerHTML=defs.filter(d=>d.kind==='fader').map(cardHTML).join('');
function updateUI(){
  defs.forEach(d=>{
    const v=params[d.id]; const el=$(`value-${d.id}`); if(el) el.textContent=d.id==='f4'?Math.round(60+v*100):Math.round(v*100);
    if(d.kind==='knob'){const g=$(`glyph-${d.id}`);if(g)g.style.setProperty('--angle',`${-135+v*270}deg`)}
    else {const t=$(`track-${d.id}`);if(t)t.style.setProperty('--level',`${v*100}%`)}
  });
  const bpm=Math.round(60+params.f4*100); $('bpmValue').textContent=bpm;
  $('energyRead').textContent=Math.round(params.f1*100)+'%';$('grooveRead').textContent=Math.round(params.f2*100)+'%';$('densityRead').textContent=Math.round(params.f5*100)+'%';$('styleRead').textContent=Math.round(params.f3*100)+'%';
  $('formRead').textContent=Math.round(params.k5*100);$('motionRead').textContent=Math.round(params.k6*100);$('visualDensityRead').textContent=Math.round(params.k7*100);
  const state=clamp(params.f3*.58+params.f2*.22+params.f1*.12+params.f8*.08);$('stateFill').style.width=(state*100)+'%';
  const names=[['LYRIC / OPEN SPACE','A soft, spacious starting point. Harmonic layers breathe before the pulse becomes explicit.'],['ATMOS / SLOW MOTION','Atmospheric layers and subtle pulses begin to interact.'],['GROOVE / EMERGING PULSE','A clear rhythmic identity emerges. Bass and percussion begin to organize time.'],['ELECTRONIC / DRIVING','Rhythm, low-end energy and synthetic textures become dominant.'],['EXPERIMENT / HIGH INTENSITY','Dense events, granular fragments and unstable textures reshape the musical field.']];
  const idx=Math.min(4,Math.floor(state*5));$('stateName').textContent=names[idx][0];$('stateDescription').textContent=names[idx][1];
  $('visualMode').textContent=['FLUID / ORGANIC FIELD','ATMOSPHERIC / PARTICLE DRIFT','PULSE / PARTICLE FIELD','GEOMETRIC / RHYTHMIC GRID','GLITCH / FRAGMENT FIELD'][Math.min(4,Math.floor(params.k5*5))];
  const levels={Atmos:.12+params.f1*.35+params.f3*.08,Synth:.08+params.f3*.38+params.f7*.18,Bass:.05+params.f1*.28+params.f2*.3+params.f3*.16,Rhythm:.02+params.f2*.35+params.f6*.55};
  Object.entries(levels).forEach(([k,v])=>{const e=$('meter'+k);if(e)e.style.width=(clamp(v)*100)+'%'});
  if(audio) applyAudioParams();
}
function setParam(id,v){if(!params.hasOwnProperty(id))return;params[id]=clamp(v);updateUI()}

document.querySelectorAll('.learn').forEach(btn=>btn.addEventListener('click',()=>{
  if(learnTarget){const old=$(`learn-${learnTarget}`);if(old){old.textContent='MIDI LEARN';old.classList.remove('learning')}}
  learnTarget=btn.id.replace('learn-','');btn.textContent='MOVE HARDWARE…';btn.classList.add('learning');$('learnTarget').textContent=learnTarget.toUpperCase();
}));

function appendLog(entry){const el=$('midiLog');if(!el)return;const row=document.createElement('div');row.className='log-row log-'+(entry.level||'info').toLowerCase();row.innerHTML='<span class="log-time"></span><span class="log-msg"></span>';row.querySelector('.log-time').textContent=entry.time||'';row.querySelector('.log-msg').textContent=entry.msg;el.appendChild(row);while(el.children.length>80)el.removeChild(el.firstChild);el.scrollTop=el.scrollHeight;}
window.flowAPI.onMidiLog(appendLog);
async function refreshPorts(){
  try{
    const res=await window.flowAPI.listMidi();
    const sel=$('midiPorts');
    if(res&&res.ok&&res.ports&&res.ports.length){
      sel.innerHTML='<option value="">Select MIDI input</option>'+res.ports.map(p=>`<option value="${p.index}">${p.index}: ${p.name}</option>`).join('');
      $('midiStatus').textContent=res.count+' PORT(S) FOUND';
    }else{
      sel.innerHTML='<option value="">No MIDI input found</option>';
      $('midiStatus').textContent='NO MIDI DEVICE';
    }
  }catch(e){$('midiStatus').textContent='MIDI MODULE ERROR';appendLog({level:'ERROR',msg:String(e&&e.message||e),time:''});}
}
$('refreshMidi').addEventListener('click',refreshPorts);
$('connectMidi').addEventListener('click',async()=>{
  const val=$('midiPorts').value;if(val===''){appendLog({level:'WARN',msg:'connect: no port selected',time:''});return;}
  const res=await window.flowAPI.connectMidi(Number(val));
  if(res.ok){midiConnected=true;$('midiStatus').textContent='MIDI CONNECTED';$('midiDot').classList.add('online');$('connectMidi').textContent='CONNECTED';}
  else{$('midiStatus').textContent='CONNECTION ERROR';$('midiRaw').textContent=res.error||'Unknown error';appendLog({level:'ERROR',msg:res.error||'Unknown error',time:''});}
});
window.addEventListener('focus',refreshPorts);
window.flowAPI.onMidiMessage(msg=>{
  lastMidi=msg.raw;$('midiRaw').textContent=msg.raw;$('midiType').textContent=msg.kind.toUpperCase();$('midiAddress').textContent=`CH ${msg.channel} / ${msg.number===null?'—':msg.number}`;$('midiLast').textContent='SIGNAL RECEIVED';
  if(learnTarget && ['cc','pitchbend'].includes(msg.kind)){
    // SMC-Mixer DAW-mode encoders use relative sign-bit CC (1=clockwise, 65=counter-clockwise).
    // User-mode encoders use absolute CC values. Detect the known DAW-mode encoder range.
    const relative = msg.kind==='cc' && msg.channel===1 && msg.number>=16 && msg.number<=23;
    midiMap[learnTarget]={kind:msg.kind,channel:msg.channel,number:msg.number,mode:relative?'relative':'absolute'};
    localStorage.setItem('flowMidiMap',JSON.stringify(midiMap));
    if(!relative)setParam(learnTarget,msg.value);
    const b=$(`learn-${learnTarget}`);b.textContent=`CH${msg.channel} ${msg.kind==='cc'?'CC'+msg.number:'PITCH BEND'}${relative?' REL':''} ✓`;b.classList.remove('learning');learnTarget=null;$('learnTarget').textContent='NONE';return;
  }
  for(const [id,m] of Object.entries(midiMap)){
    if(m.kind===msg.kind && m.channel===msg.channel && (m.kind==='pitchbend'||m.number===msg.number)){
      if(m.mode==='relative' && msg.kind==='cc'){
        const raw=msg.rawValue ?? 0;
        const delta=raw>0 && raw<64 ? raw*.008 : raw>64 ? -(raw-64)*.008 : 0;
        if(delta!==0)setParam(id,params[id]+delta);
      } else setParam(id,msg.value);
    }
  }
});

// Audio engine: four synchronized synthesis layers with macro morphing.
function makeImpulse(ctx,seconds=2.8,decay=2.4){const rate=ctx.sampleRate,len=Math.floor(rate*seconds),buf=ctx.createBuffer(2,len,rate);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,decay)}return buf}
function createAudio(){const ctx=new (window.AudioContext||window.webkitAudioContext)();const master=ctx.createGain();master.gain.value=.62;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-12;comp.knee.value=14;comp.ratio.value=3;comp.attack.value=.006;comp.release.value=.22;const analyser=ctx.createAnalyser();analyser.fftSize=1024;
  const dry=ctx.createGain(),wet=ctx.createGain(),conv=ctx.createConvolver();conv.buffer=makeImpulse(ctx);const delay=ctx.createDelay(2);delay.delayTime.value=.375;const fb=ctx.createGain();fb.gain.value=.18;delay.connect(fb);fb.connect(delay);const delayWet=ctx.createGain();delay.connect(delayWet);const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=11000;filter.Q.value=.7;const shaper=ctx.createWaveShaper();shaper.curve=makeDriveCurve(0);shaper.oversample='4x';
  const bus=ctx.createGain();bus.gain.value=.9;bus.connect(filter);filter.connect(shaper);shaper.connect(dry);dry.connect(master);bus.connect(conv);conv.connect(wet);wet.connect(master);bus.connect(delay);delayWet.connect(master);master.connect(comp);comp.connect(analyser);analyser.connect(ctx.destination);
  const padGain=ctx.createGain(),bassGain=ctx.createGain(),synthGain=ctx.createGain(),rhythmGain=ctx.createGain();[padGain,bassGain,synthGain,rhythmGain].forEach(n=>n.connect(bus));
  const padOsc=[];[0,7,12,19].forEach((semi,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type=i%2?'triangle':'sine';o.frequency.value=110*Math.pow(2,semi/12);g.gain.value=.045;o.connect(g);g.connect(padGain);o.start();padOsc.push({o,g,semi})});
  const bass=ctx.createOscillator(),bassAmp=ctx.createGain();bass.type='sine';bass.frequency.value=55;bassAmp.gain.value=0;bass.connect(bassAmp);bassAmp.connect(bassGain);bass.start();
  const lfo=ctx.createOscillator(),lfoGain=ctx.createGain();lfo.frequency.value=.08;lfoGain.gain.value=1.8;lfo.connect(lfoGain);lfoGain.connect(padOsc[0].o.frequency);lfo.start();
  return {ctx,master,analyser,conv,wet,dry,delay,fb,delayWet,filter,shaper,padGain,bassGain,synthGain,rhythmGain,padOsc,bass,bassAmp,lfo,step:0,nextTime:ctx.currentTime+.05,timer:null};}
function makeDriveCurve(amount){const n=2048,c=new Float32Array(n),k=1+amount*35;for(let i=0;i<n;i++){const x=i*2/n-1;c[i]=(1+k)*x/(1+k*Math.abs(x))}return c}
function applyAudioParams(){if(!audio)return;const t=audio.ctx.currentTime;const style=params.f3,energy=params.f1,groove=params.f2,density=params.f5,perc=params.f6,texture=params.f7;audio.padGain.gain.setTargetAtTime((.11+(.45*(1-style)))*(.45+energy*.65),t,.12);audio.bassGain.gain.setTargetAtTime(.05+style*.18+groove*.13+energy*.08,t,.12);audio.synthGain.gain.setTargetAtTime(.025+style*.15+texture*.12,t,.12);audio.rhythmGain.gain.setTargetAtTime(.015+perc*.42+groove*.12,t,.12);audio.filter.frequency.setTargetAtTime(350+params.k2*14500,t,.08);audio.filter.Q.setTargetAtTime(.5+params.k2*9,t,.08);audio.wet.gain.setTargetAtTime(params.k1*.55,t,.1);audio.delayWet.gain.setTargetAtTime(params.k1*.2,t,.1);audio.fb.gain.setTargetAtTime(.08+params.k1*.42,t,.1);audio.delay.delayTime.setTargetAtTime((60/(60+params.f4*100))*0.75,t,.1);audio.shaper.curve=makeDriveCurve(params.k4);audio.master.gain.setTargetAtTime(.48+energy*.22,t,.1);audio.bass.frequency.setTargetAtTime(41+style*24,t,.1);audio.bassAmp.gain.setTargetAtTime(.25+energy*.18,t,.1);audio.padOsc.forEach(({o,semi},i)=>{const root=110+style*15;o.frequency.setTargetAtTime(root*Math.pow(2,semi/12),t,.3)});}
function noiseBurst(ctx,duration,filterFreq,gain,when){const len=Math.max(1,Math.floor(ctx.sampleRate*duration)),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=buf;f.type='highpass';f.frequency.value=filterFreq;g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),when+.004);g.gain.exponentialRampToValueAtTime(.0001,when+duration);src.connect(f);f.connect(g);g.connect(audio.rhythmGain);src.start(when);src.stop(when+duration+.01)}
function kick(when){const o=audio.ctx.createOscillator(),g=audio.ctx.createGain();o.type='sine';o.frequency.setValueAtTime(125,when);o.frequency.exponentialRampToValueAtTime(42,when+.13);g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(.85,when+.004);g.gain.exponentialRampToValueAtTime(.0001,when+.28);o.connect(g);g.connect(audio.rhythmGain);o.start(when);o.stop(when+.3)}
function noteEvent(when,idx){const ctx=audio.ctx;const osc=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();const scale=[0,3,7,10,12,15,19,22];const root=110+params.f3*55;osc.type=params.f7>.65?'sawtooth':'triangle';osc.frequency.value=root*Math.pow(2,scale[idx%scale.length]/12);f.type='bandpass';f.frequency.value=500+params.k2*4000;f.Q.value=1+params.k3*12;g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(.09+params.f1*.12,when+.012);g.gain.exponentialRampToValueAtTime(.0001,when+.18+params.k1*.3);osc.connect(f);f.connect(g);g.connect(audio.synthGain);osc.start(when);osc.stop(when+.55)}
function scheduleStep(){if(!audio||!running)return;const ctx=audio.ctx,bpm=60+params.f4*100,beat=60/bpm,stepDur=beat/2;while(audio.nextTime<ctx.currentTime+.12){const s=audio.step%16,when=audio.nextTime;const groove=params.f2,style=params.f3,den=params.f5,perc=params.f6,trans=params.f8;
    const kickProb=clamp(.05+groove*.9+perc*.25);if(s%4===0&&Math.random()<kickProb)kick(when);
    if(s%4===2&&Math.random()<(.05+perc*.7))noiseBurst(ctx,.13,1500,.16+perc*.22,when);
    if(Math.random()<(.02+perc*.75+den*.2)*(s%2===1?1:.35))noiseBurst(ctx,.035+Math.random()*.04,5000+params.k2*5000,.025+perc*.08,when);
    if(Math.random()<(.015+den*.52+style*.22+trans*.15))noteEvent(when,s+Math.floor(Math.random()*4));
    if(params.k3>.28&&Math.random()<params.k3*.5)noiseBurst(ctx,.018+Math.random()*.035,900+Math.random()*6000,.02+params.k3*.07,when);
    audio.nextTime+=stepDur;audio.step++;eventCount++;
  }}
function startEngine(){if(!audio)audio=createAudio();audio.ctx.resume();running=true;audio.nextTime=audio.ctx.currentTime+.05;audio.step=0;audio.timer=setInterval(scheduleStep,25);$('engineState').textContent='ENGINE RUNNING';$('startBtn').textContent='ENGINE RUNNING';$('startBtn').disabled=true;applyAudioParams()}
function stopEngine(){running=false;if(audio&&audio.timer)clearInterval(audio.timer);if(audio){audio.master.gain.setTargetAtTime(.0001,audio.ctx.currentTime,.08);setTimeout(()=>{if(audio&&!running)audio.master.gain.setTargetAtTime(.48+params.f1*.22,audio.ctx.currentTime,.15)},250)}$('engineState').textContent='ENGINE STANDBY';$('startBtn').textContent='START ENGINE';$('startBtn').disabled=false}
$('startBtn').addEventListener('click',startEngine);$('stopBtn').addEventListener('click',stopEngine);

// Generative visual field: shape morph, density, motion and color remain independently playable.
const canvas=$('visual'),g=canvas.getContext('2d');let particles=[];for(let i=0;i<500;i++)particles.push({x:Math.random(),y:Math.random(),vx:(Math.random()-.5)*.001,vy:(Math.random()-.5)*.001,r:Math.random()*2+.3,p:Math.random()*6.28});let frame=0;
function draw(){const w=canvas.width,h=canvas.height;g.fillStyle='rgba(7,12,20,0.18)';g.fillRect(0,0,w,h);const form=params.k5,motion=params.k6,density=params.k7,color=params.k8,energy=params.f1,groove=params.f2,style=params.f3;const hue=(190+color*155+frame*.025)%360;const count=Math.floor(35+density*360);g.save();g.globalCompositeOperation='lighter';
  for(let i=0;i<count;i++){const p=particles[i];const t=frame*.003*(.2+motion*3);let x,y;if(form<.34){const a=p.p+t*(.3+groove);const rad=35+p.r*90+Math.sin(t+p.p)*25;x=w*.5+Math.cos(a)*rad*(1+style*.8);y=h*.5+Math.sin(a*1.4)*rad*.72}else if(form<.67){x=p.x*w+Math.sin(t+p.p)*motion*65;y=p.y*h+Math.cos(t*.8+p.p)*motion*48}else{x=w*.5+(p.x-.5)*w*(.25+form);y=h*.5+(p.y-.5)*h*(.25+form);const cell=20+form*45;x=Math.round(x/cell)*cell+Math.sin(t+p.p)*motion*18;y=Math.round(y/cell)*cell+Math.cos(t+p.p)*motion*18}
    const pulse=1+Math.sin(frame*.03+p.p)*groove*.65;const r=(.7+p.r*1.7)*(1+energy*.9)*pulse;g.beginPath();g.fillStyle=`hsla(${(hue+i*.19)%360},${55+color*35}%,${48+energy*20}%,${.12+density*.42})`;g.arc(x,y,r,0,Math.PI*2);g.fill();
    if(style>.55&&i%3===0){g.strokeStyle=`hsla(${hue},70%,70%,${.05+style*.12})`;g.lineWidth=.7;g.beginPath();g.moveTo(x,y);g.lineTo(w*.5+(x-w*.5)*.92,h*.5+(y-h*.5)*.92);g.stroke()}
  }
  if(style>.72){g.globalAlpha=(style-.72)*.45;for(let i=0;i<8;i++){const x=(Math.sin(frame*.004+i*2)*.5+.5)*w;g.fillStyle=`hsl(${hue+i*9},80%,60%)`;g.fillRect(x,0,1+style*2,h)}}
  g.restore();frame++;requestAnimationFrame(draw)}
requestAnimationFrame(draw);
updateUI();refreshPorts();
