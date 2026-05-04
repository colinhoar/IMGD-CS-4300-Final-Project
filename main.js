import { default as seagulls } from './gulls.js'

const NUM_AGENTS       = 4096,
    GRID_SIZE        = 1,
    W                = Math.round( window.innerWidth  / GRID_SIZE ),
    H                = Math.round( window.innerHeight / GRID_SIZE ),
    WORKGROUP_SIZE   = 8,
    dc               = Math.sqrt(Math.ceil( NUM_AGENTS/64 )),
    DISPATCH_COUNT   = [ dc,dc, 1 ],
    DISPATCH_COUNT_2 = [ Math.ceil(W/8), Math.ceil(H/8), 1 ],
    LEFT = .0, RIGHT = 1.,
    FADE = .0125

let sensorDistance = 7.0;
let turnAmount = 0.0625;
let depositAmount = 0.01;
let decayRate = 0.99;
let brightnessValue = 80.0;
let bloomIntensity = 0.5;
let trailDecay = 0.88;
let chromaticAmount = 0.35;
let paletteIndex = 0.0;

async function initializeMIDI()
{
    try
    {
        const midiAccess = await navigator.requestMIDIAccess();
        for (const input of midiAccess.inputs.values())
        {
            input.onmidimessage = onMIDIMessage;
            console.log(`Connected MIDI input: ${input.name}`);
        }
        midiAccess.onstatechange = event =>
        {
            const port = event.port;
            if (port.type === 'input')
            {
                if (port.state === 'connected')
                {
                    port.onmidimessage = onMIDIMessage;
                    console.log(`MIDI input connected: ${event.port.name}`);
                }
                else if (port.state === 'disconnected')
                {
                    console.warn(`MIDI input disconnected: ${event.port.name}`);
                }
            }
        }
    }
    catch (error)
    {
        console.warn('Could not access MIDI device(s):', error);
    }
}

function midiToRange(value, min, max)
{
    let normalize = value / 127;
    return min + normalize * (max - min);
}

let baseSensorDistance = sensorDistance;
let baseTurnAmount = turnAmount;
let baseDecayRate  = decayRate;
let baseDepositAmount = depositAmount;
let baseBloomIntensity = bloomIntensity;
let baseTrailDecay = trailDecay;
let baseChromaticAmount = chromaticAmount;

function respawnVants(type)
{
    const data = new Float32Array(NUM_AGENTS * 4);
    for (let i = 0; i < NUM_AGENTS * 4; i += 4)
    {
        const index = i / 4;
        let x;
        let y;
        let direction;
        if (type === 'type1')
        {
            x = Math.random() * W;
            y = Math.random() * H;
            direction = Math.random();
        }
        else if (type === 'type2')
        {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.min(W, H) * 0.25;
            x = W / 2 + Math.cos(angle) * radius;
            y = H / 2 + Math.sin(angle) * radius;
            direction = angle / (Math.PI * 2);
        }
        else if (type === 'type3')
        {
            const angle = (index / NUM_AGENTS) * Math.PI * 35;
            const radius = angle * Math.min(W, H) * 0.025;
            x = W / 2 + Math.cos(angle) * radius;
            y = H / 2 + Math.sin(angle) * radius;
            direction = angle / (Math.PI * 2);
        }
        data[i] = x;
        data[i + 1] = y;
        data[i + 2] = direction;
        data[i + 3] = 0;
    }
    vants_b.write(data);
}

function noteChange(note, strength)
{
    const intensity = strength / 127;
    if (note <= 48)
    {
        baseSensorDistance = sensorDistance;
        baseDepositAmount = depositAmount;
        baseBloomIntensity = bloomIntensity;
        sensorDistance = midiToRange(intensity, 20, 45);
        depositAmount = midiToRange(intensity, 0.04, 0.10);
        bloomIntensity = midiToRange(intensity, 1.5, 3.5);
    }
    else if (note >= 49 && note <= 54)
    {
        baseTurnAmount = turnAmount;
        baseBloomIntensity = bloomIntensity;
        baseChromaticAmount = chromaticAmount;
        turnAmount = midiToRange(intensity, 0.22, 0.38);
        bloomIntensity = midiToRange(intensity, 2.0, 4.5);
        chromaticAmount = midiToRange(intensity, 0.4, 0.90);
    }
    else if (note >= 55 && note <= 59)
    {
        baseDecayRate = decayRate;
        baseTrailDecay = trailDecay;
        decayRate = midiToRange(intensity, 0.48, 0.72);
        trailDecay = midiToRange(intensity, 0.48, 0.72);
    }
    else if (note >= 60)
    {
        baseBloomIntensity = bloomIntensity;
        baseChromaticAmount = chromaticAmount;
        baseTrailDecay = trailDecay;
        bloomIntensity = midiToRange(intensity, 3.5, 6.0);
        chromaticAmount = midiToRange(intensity, 1.0, 1.8);
        trailDecay = 0.996;
    }
}

function noteReset(note)
{
    if (note <= 48)
    {
        sensorDistance = baseSensorDistance;
        depositAmount = baseDepositAmount;
        bloomIntensity = baseBloomIntensity;
    }
    else if (note >= 49 && note <= 54)
    {
        turnAmount = baseTurnAmount;
        bloomIntensity = baseBloomIntensity;
        chromaticAmount = baseChromaticAmount;
    }
    else if (note >= 55 && note <= 59)
    {
        decayRate = baseDecayRate;
        trailDecay = baseTrailDecay;
    }
    else if (note >= 60)
    {
        bloomIntensity = baseBloomIntensity;
        chromaticAmount = baseChromaticAmount;
        trailDecay = baseTrailDecay;
    }
}

function onMIDIMessage(message)
{
    const [status, value1, value2] = message.data;
    const type = status & 0xF0;
    const channel = status & 0x0F;
    if (type === 0xB0)
    {
        const cc_value = value1;
        const value = value2;
        switch (cc_value)
        {
            case 1:
            {
                sensorDistance = baseSensorDistance = midiToRange(value, 1, 20);
                break;
            }
            case 2:
            {
                turnAmount = baseTurnAmount = midiToRange(value, 0.01, 0.16);
                break;
            }
            case 3:
            {
                depositAmount = baseDepositAmount = midiToRange(value, 0.001, 0.05);
                break;
            }
            case 4:
            {
                decayRate = baseDecayRate = midiToRange(value, 0.05, 0.999);
                break;
            }
            case 5:
            {
                brightnessValue = midiToRange(value, 10, 250);
                break;
            }
            case 6:
            {
                bloomIntensity = baseBloomIntensity = midiToRange(value, 0.1, 10);
                break;
            }
            case 7:
            {
                trailDecay = baseTrailDecay = midiToRange(value, 0.75, 0.97);
                break;
            }
            case 8:
            {
                chromaticAmount = baseChromaticAmount = midiToRange(value, 0, 1.0);
                break;
            }
            case 20:
            {
                respawnVants('type1');
                break;
            }
            case 21:
            {
                respawnVants('type2');
                break;
            }
            case 22:
            {
                respawnVants('type3');
                break;
            }
            case 23:
            {
                vants_b.write(initialVants);
                pheromones_b.clear();
                pheromonesPP_b.clear();
                break;
            }
            case 24:
            {
                paletteIndex = 0;
                break;
            }
            case 25:
            {
                paletteIndex = 1;
                break;
            }
            case 26:
            {
                paletteIndex = 2;
                break;
            }
            case 27:
            {
                paletteIndex = 3;
                break;
            }
        }
    }
    if (type === 0x90 && channel === 0 && value2 > 0)
    {
        noteChange(value1, value2);
    }
    if ((type === 0x80 || (type === 0x90 && value2 === 0)) && channel === 0)
    {
        noteReset(value1);
    }
}

const render_shader = seagulls.constants.vertex + `
@group(0) @binding(0) var<uniform> frame: f32;
@group(0) @binding(1) var<storage> vants: array<f32>;
@group(0) @binding(2) var<storage> pheromones: array<f32>;
@group(0) @binding(3) var<uniform> brightnessValue: f32;
@group(0) @binding(4) var<uniform> paletteIndex: f32;

fn applyPalette(v: f32, index: f32) -> vec3f {
  let i = i32(round(index));
  if (i == 1)
  {
    return vec3f(pow(v, 0.45), pow(v, 2.2) * 0.60, pow(v, 9.0) * 0.08);
  }
  if (i == 2)
  {
    return vec3f(pow(v, 3.5) * 0.20, pow(v, 1.4) * 0.80, pow(v, 0.60));
  }
  if (i == 3)
  {
    return vec3f(pow(v, 2.2) * 0.40, pow(v, 0.55), pow(v, 5.0) * 0.12);
  }
  return vec3f(pow(v, 4.0) * 0.35, v * 0.85, v * 1.3);
}

@fragment 
fn fs( @builtin(position) pos : vec4f ) -> @location(0) vec4f {
  let grid_pos = floor( pos.xy / ${GRID_SIZE}.);
  
  let pidx = grid_pos.y  * ${W}. + grid_pos.x;
  let p = pheromones[ u32(pidx) ];
  
  let v = clamp(p * brightnessValue, 0., 1.);

  return vec4f(clamp(applyPalette(v, paletteIndex), vec3f(0.), vec3f(1.)), 1.);
}`

const post_shader = seagulls.constants.vertex + `
@group(0) @binding(0) var<uniform> frame: f32;
@group(0) @binding(1) var sceneTexture: texture_2d<f32>;
@group(0) @binding(2) var sample: sampler;
@group(0) @binding(3) var feedbackTexture: texture_2d<f32>;
@group(0) @binding(4) var<uniform> bloomIntensity: f32;
@group(0) @binding(5) var<uniform> trailDecay: f32;
@group(0) @binding(6) var<uniform> chromaticAmount: f32;
 
@fragment
fn fs( @builtin(position) pos: vec4f ) -> @location(0) vec4f {
  let resolution = vec2f(${W}., ${H}.);
  let uv = pos.xy / resolution;
  let texel = 1.0 / resolution;
  let chromatic = chromaticAmount * 6.0;
  let red = textureSample(sceneTexture, sample, uv + texel * vec2f(chromatic, chromatic * 0.3)).r;
  let green = textureSample(sceneTexture, sample, uv).g;
  let blue = textureSample(sceneTexture, sample, uv - texel * vec2f(chromatic, chromatic * 0.3)).b;
  let current = vec3f(red, green, blue);
  let smallRadius = texel * 2.5;
  let largeRadius = texel * 5.0;
  var bloomAccumulation = vec3f(0.);
  bloomAccumulation += textureSample(sceneTexture, sample, uv + smallRadius * vec2f(1.0, 0.0)).rgb;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + smallRadius * vec2f(-1.0, 0.0)).rgb;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + smallRadius * vec2f(0.0, 1.0)).rgb;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + smallRadius * vec2f(0.0,-1.0)).rgb;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + largeRadius * vec2f(0.707, 0.707)).rgb * 0.5;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + largeRadius * vec2f(-0.707, 0.707)).rgb * 0.5;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + largeRadius * vec2f(0.707,-0.707)).rgb * 0.5;
  bloomAccumulation += textureSample(sceneTexture, sample, uv + largeRadius * vec2f(-0.707,-0.707)).rgb * 0.5;
  bloomAccumulation /= 6.0;
  let bloom = max(bloomAccumulation - vec3f(0.12) / bloomIntensity, vec3f(0.0));
  let prev = textureSample(feedbackTexture, sample, uv).rgb;
  let feedback = vec3f(prev.r * 0.995, prev.g * 0.998, prev.b * 1.001) * trailDecay;
  let composed = current + bloom + feedback;
  return vec4f(clamp(composed, vec3f(0.0), vec3f(1.0)), 1.0);
}`

const compute_shader =`
struct Vant {
  pos: vec2f,
  dir: f32,
  mode: f32 // not used
}

@group(0) @binding(0) var<uniform> frame: f32;
@group(0) @binding(1) var<storage, read_write> vants: array<Vant>;
@group(0) @binding(2) var<storage> pheromones_r: array<f32>;
@group(0) @binding(3) var<storage, read_write> pheromones_w: array<f32>;
@group(0) @binding(4) var<uniform> sensorDist: f32;
@group(0) @binding(5) var<uniform> turnAmount: f32;
@group(0) @binding(6) var<uniform> depositAmount: f32;

fn vantIndex( cell:vec3u, size:vec3u ) -> u32 {
  return cell.x + (cell.y * size.x); 
}

fn pheromoneIndex( vant_pos: vec2f ) -> u32 {
  return u32( round(vant_pos.y * ${W}. + vant_pos.x) );
}

fn readSensor( pos:vec2f, dir:f32, angle:f32, distance:vec2f ) -> f32 {
  let read_dir = vec2f( sin( (dir+angle) * ${Math.PI*2} ), cos( (dir+angle) * ${Math.PI*2} ) );
  let offset = read_dir * distance;
  let index = pheromoneIndex( round(pos+offset) );
  return pheromones_r[ index ];
}

@compute
@workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE},1)

fn cs(@builtin(global_invocation_id) cell:vec3u, @builtin(num_workgroups) size:vec3u)  {
  let index = vantIndex( cell, size );
  var vant:Vant = vants[ index ];

  let sensorDistance = vec2f(sensorDist, sensorDist);

  let left     = readSensor( vant.pos, vant.dir, -turnAmount, sensorDistance );
  let forward  = readSensor( vant.pos, vant.dir, 0.,    sensorDistance );
  let right    = readSensor( vant.pos, vant.dir, turnAmount,  sensorDistance );
  
  if( left > forward && left > right ) {
    vant.dir -= turnAmount; 
  }else if( right > left && right > forward ) { 
    vant.dir += turnAmount;
  }else if ( right == left ) { 
    let rand = fract( sin( vant.pos.x + vant.pos.y ) * 100000.0 );
    if( rand > .5 ) {
      vant.dir += turnAmount; 
    }else{
      vant.dir -= turnAmount;
    }
  }
  
  let advance_dir = vec2f( sin( vant.dir * ${Math.PI*2} ), cos( vant.dir * ${Math.PI*2} ) );
  vant.pos = vant.pos + advance_dir; 
  let pIndex = pheromoneIndex( round(vant.pos) );

  pheromones_w[ pIndex ] += depositAmount;

  vants[ index ] = vant;
}`

const diffuse_shader = `
    @group(0) @binding(0) var<uniform> frame: f32;
    @group(0) @binding(1) var<storage> pheromones: array<f32>;
    @group(0) @binding(2) var<storage, read_write> pheromones_write: array<f32>;
    @group(0) @binding(3) var<uniform> decayRate: f32;
    
    fn getP( x:u32,y:u32 ) -> f32 {
      let idx = u32( y * ${W}u + x );
      return pheromones[ idx ];
    }
    
    @compute
    @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE},1)
    
    fn cs(@builtin(global_invocation_id) cell:vec3u)  {
      let x = cell.x;
      let y = cell.y;
    
      var state:f32 = getP( x,y ) * -1.;
      state += getP(x - 1u, y) * 0.2;
      state += getP(x - 1u, y - 1u) * 0.05;
      state += getP(x, y - 1u) * 0.2;
      state += getP(x + 1u, y - 1u ) * 0.05;
      state += getP(x + 1u, y) * 0.2;
      state += getP(x + 1u, y + 1u ) * 0.05;
      state += getP(x, y + 1u ) * 0.2;
      state += getP(x - 1u, y + 1u ) * 0.05;
    
      let pIndex = y * ${W}u + x;
      pheromones_write[ pIndex ] = max(0., state * decayRate);
    }
`

const sg = await seagulls.init()

const NUM_PROPERTIES = 4 // must be evenly divisble by 4!
const pheromones_b   = sg.buffer( new Float32Array( W*H ) ) // pheromones data
const pheromonesPP_b = sg.buffer( new Float32Array( W*H ))  // pingpong buffer
const vants          = new Float32Array( NUM_AGENTS * NUM_PROPERTIES ) // hold vant info
const pingpong       = sg.pingpong( pheromones_b, pheromonesPP_b )

for( let i = 0; i < NUM_AGENTS * NUM_PROPERTIES; i+= NUM_PROPERTIES ) {
    vants[ i ]   = W/2
    vants[ i+1 ] = H/2
    vants[ i+2 ] = Math.random()
}

const vants_b = sg.buffer( vants )
const frame = sg.uniform( 0 )
const sensorDist_u = sg.uniform(sensorDistance);
const turnAmount_u = sg.uniform(turnAmount);
const depositAmount_u = sg.uniform(depositAmount);
const decayRate_u = sg.uniform(decayRate);
const brightnessValue_u = sg.uniform(brightnessValue);
const paletteIndex_u = sg.uniform(paletteIndex);
const bloomIntensity_u = sg.uniform(bloomIntensity);
const trailDecay_u = sg.uniform(trailDecay);
const chromaticAmount_u = sg.uniform(chromaticAmount);
const initialVants = vants.slice();

function syncMIDI()
{
    sensorDist_u.value = sensorDistance;
    turnAmount_u.value = turnAmount;
    depositAmount_u.value = depositAmount;
    decayRate_u.value = decayRate;
    brightnessValue_u.value = brightnessValue;
    paletteIndex_u.value = paletteIndex;
    bloomIntensity_u.value = bloomIntensity;
    trailDecay_u.value = trailDecay;
    chromaticAmount_u.value = chromaticAmount;
}

const sceneTexture = sg.texture( new Uint8Array(W * H * 4 ))
const feedbackTexture = sg.texture( new Uint8Array(W * H * 4 ))
const sample = sg.sampler()

const render = await sg.render({
    shader: render_shader,
    data: [
        frame,
        vants_b,
        pheromones_b,
        brightnessValue_u,
        paletteIndex_u
    ],
    copy: sceneTexture,
    onframe()
    {
        frame.value++
        syncMIDI()
    },
})

const postRender = await sg.render({
    shader: post_shader,
    data: [
        frame,
        sceneTexture,
        sample,
        feedbackTexture,
        bloomIntensity_u,
        trailDecay_u,
        chromaticAmount_u
    ],
    copy: feedbackTexture
})

const compute = sg.compute({
    shader:compute_shader,
    data:[
        frame,
        vants_b,
        pingpong,
        sensorDist_u,
        turnAmount_u,
        depositAmount_u,
    ],
    dispatchCount: DISPATCH_COUNT
})

const diffuse = sg.compute({
    shader:diffuse_shader,
    data:[
        frame,
        pingpong,
        decayRate_u,
    ],
    dispatchCount: DISPATCH_COUNT_2
})

await initializeMIDI();
sg.run( diffuse, compute, render, postRender)