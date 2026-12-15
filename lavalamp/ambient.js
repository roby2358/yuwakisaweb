// Independent, slow voices in the spirit of Code for Airports.
// MIDI pitches, seconds between swells, and relative harmonic amplitudes.
const arrangements = {
  'Warm Glow':  {notes:[38,45,50,54,57,64], cycles:[31,23,17,19,13,29], harmonics:[1,.24,.09], voxFrom:4},
  'Soft Keys':  {notes:[41,48,57,60,64,67], cycles:[27,21,9.7,16.3,12.1,18.7], harmonics:[1,.36,.12,.06], keysFrom:2},
  'Night Air':  {notes:[45,52,59,62,64,69], cycles:[37,25,23,15,19,31], harmonics:[1,.05,.18]},
  'Deep Tide':  {notes:[33,40,45,48,52,59], cycles:[41,33,29,23,21,11], fades:[[.12,.43],[.07,.43],[.05,.66],[.03,.66]], bellDelays:{4:10,5:2}, harmonics:[1,.45,.16]},
  'Glass Rain': {notes:[43,50,55,62,81,83], cycles:[33,27,17.6,13.3,19.7,23.1], harmonics:[1,.08,.03,.14], keysFrom:2, decay:4}
};

const toneChoices=[...Object.keys(arrangements),'Shuffle'];

function createToneSelector(ctx,play){
  let selection, last, timer;
  const remaining=[];
  function next(){
    if(!remaining.length) remaining.push(...Object.keys(arrangements));
    // Draw without replacement. Only the first draw can include the last tone.
    const choices=remaining.filter(name=>name!==last);
    last=choices[Math.floor(Math.random()*choices.length)];
    remaining.splice(remaining.indexOf(last),1);
    play(last);

    // An unconnected audio source times playback, pausing with the context.
    timer=ctx.createConstantSource();
    timer.onended=next;
    timer.start();
    timer.stop(ctx.currentTime+180+Math.random()*120);
  }
  return name=>{
    if(selection===name) return;
    selection=name;
    if(timer){
      timer.onended=null;
      timer.stop();
      timer=null;
    }
    remaining.length=0;
    if(name==='Shuffle') next();
    else {
      last=name;
      play(name);
    }
  };
}

function createAmbient(ctx){
  const master=ctx.createGain();
  master.gain.value=0;
  master.connect(ctx.destination);
  const filter=ctx.createBiquadFilter();
  filter.frequency.value=850;
  filter.Q.value=-5;
  filter.connect(master);

  let current;
  function choose(name){
    if(current?.name===name) return;
    const now=ctx.currentTime;
    if(current){
      current.bus.gain.setTargetAtTime(0,now,.35);
      for(const source of current.sources) source.stop(now+2.5);
    }
    const {notes,cycles,harmonics,keysFrom=6,decay=7,voxFrom=6,fades,bellDelays={}}=arrangements[name];
    const bus=ctx.createGain();
    bus.connect(filter);
    bus.gain.value=0;
    bus.gain.setTargetAtTime(1,now,.65);
    const sources=[];
    current={name,bus,sources};
    const wave=ctx.createPeriodicWave(new Float32Array(harmonics.length+1),[0,...harmonics]);
    notes.forEach((pitch,i)=>{
      const frequency=440*2**((pitch-69)/12);
      const pan=ctx.createStereoPanner();
      pan.pan.value=[0,-.18,.24,-.48,.52,-.28][i];
      const level=ctx.createGain();
      level.gain.value=[.22,.18,.16,.14,.11,.09][i];
      pan.connect(bus);

      // A staggered looping envelope keeps time on the audio thread.
      const bellDelay=bellDelays[i];
      const cycle=cycles[i]+(bellDelay===undefined ? i*.073 : 0);
      level.connect(pan);
      function partial(ratio,amplitude,offset,shape){
        const voice=ctx.createOscillator();
        if(i>=voxFrom){
          // Emphasize each note's harmonics around the "ah" vowel formants.
          const ah=i===voxFrom
            ? [0,.72,.46,1,.54,.7,.44,.1,.05,.04,.07,.12,.16,.08]
            : [0,.68,1,.48,.74,.12,.05,.07,.19,.1];
          voice.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(ah.length),ah));
          const vibrato=ctx.createOscillator();
          const depth=ctx.createGain();
          vibrato.frequency.value=i===voxFrom ? 4.3 : 4.7;
          depth.gain.value=8; // cents
          vibrato.connect(depth).connect(voice.detune);
          vibrato.start(now);
          sources.push(vibrato);
        }else if(bellDelay===undefined) voice.setPeriodicWave(wave);
        voice.frequency.value=frequency*ratio;
        const envelope=ctx.createBufferSource();
        const buffer=ctx.createBuffer(1,2048,ctx.sampleRate);
        const data=buffer.getChannelData(0);
        for(let j=0;j<data.length;j++){
          const t=j/data.length;
          data[j]=amplitude*shape(t);
        }
        envelope.buffer=buffer;
        envelope.loop=true;
        envelope.playbackRate.value=buffer.duration/cycle;
        const swell=ctx.createGain();
        swell.gain.value=0;
        voice.connect(swell).connect(level);
        envelope.connect(swell.gain);
        envelope.start(now,buffer.duration*offset);
        voice.start(now);
        sources.push(voice,envelope);
      }
      if(i>=voxFrom){
        // Stagger the two sustained vowels over the pads.
        partial(1,.95,i===voxFrom ? .21 : .07,t=>Math.sin(Math.PI*Math.min(1,t*1.6))**2);
      }else if(bellDelay!==undefined){
        // The metallic overtones fade first.
        for(const [ratio,weight,duration] of [[1,1,3.4],[2.01,.42,1.7],[2.76,.32,.95],[4.07,.18,.55]]){
          partial(ratio,weight,1-bellDelay/cycle,t=>{
            const seconds=t*cycle;
            return (1-Math.exp(-seconds/.035))*Math.exp(-seconds/duration)*(1-t);
          });
        }
      }else{
        const [low,high]=fades?.[i] ?? (i<2 ? [.32,.98] : [0,.66]);
        partial(1,1,(.42+i*.37)%1,t=>i>=keysFrom
          ? (1-Math.exp(-90*t))*Math.exp(-decay*t)*(1-t)
          : low+(high-low)*Math.sin(Math.PI*t)**2);
      }
    });
  }
  return {
    choose:createToneSelector(ctx,choose),
    volume(percent){
      // Preserve the lower half of the slider and add up to 3 dB above it.
      const boostDB=3*Math.max(0,percent-50)/50;
      master.gain.setTargetAtTime(percent*.00375*10**(boostDB/20),ctx.currentTime,.06);
    }
  };
}
