# Lava Lamp

Open `index.html` directly. The default engine uses WebGL 2 with
`EXT_color_buffer_float`. Inspect `document.querySelector('canvas').dataset.engine`
in the console to see which engine started. Open `index.html?engine=cpu` to
force the original JavaScript physics. It also serves as the fallback when
the GPU path is unavailable.

## Recurrent geometric transformer

Each token stores position, radius, heat and velocity, plus fixed rest area,
phase and rate. JavaScript seeds the discs. On startup, shuffle and resize, the
attention heads settle the layout over 160 passes with time frozen. This
keeps each disc at its initial temperature and zero velocity. The browser compiles the generated GLSL at startup. No model
download, training or build step is needed.

At 90 simulation ticks per simulated second, two passes update floating
point textures. The first uses a fixed ReLU network to split heating and
cooling, then applies thermal expansion, buoyancy, drift and dragging.
The second applies two unnormalized attention heads with relative position
bias and a residual displacement. Velocity follows from the damped change
in position.

For each pair, let s be the radius sum, d the center distance, c the
softness-dependent correction and [x]+ the positive part. For query
w times (radius, 1) and key (1, radius), their dot product is w times s.
The two heads combine to give

    c [s - d]+ + [(0.68 - c) s - (1 - c) d]+
    = max(0, c (s - d), s - d - 0.32 s)

The shader skips non-overlapping pairs using squared distance and evaluates
the fused maximum for the remaining pairs. Each value is half the unit vector pointing away from the neighbor.
If two centers coincide, token order gives them opposite directions along
the longer canvas axis. The sum of weighted values moves the disc. This reproduces the pair
correction with a custom attention rule. Simultaneous updates and float32
arithmetic cause trajectories to diverge from the sequential CPU solver.

One instanced draw reads the updated positions, derives up to ten contact
planes per disc in the vertex shader, and shares the original fragment
shading. Both triangles use the same last vertex, so only that vertex
scans neighbors and supplies the flat contact data. Pointer picking reads back positions on press. The normal frame
loop keeps token state on the GPU. Both attention and contact discovery
still examine all pairs, so work scales quadratically with disc count.

## Tests

With Playwright and Chromium available, run `node --test test/*.cjs`
from this directory. Set `CHROMIUM` to use a specific browser executable.
The GPU test requires WebGL 2 and requests SwiftShader for headless runs.

## Ambient sound

The speaker button starts or mutes a Web Audio soundtrack. Settings lets you
choose Warm Glow (pads and two wordless vocals), Soft Keys (sparse melody), Night Air
(airy swells), Deep Tide (low drone and two soft bells), or Glass Rain (lingering chimes).
Each uses six synthesized voices with independent cycles. Switching tones
crossfades the voices. Pausing the lamp leaves the music playing.

Shuffle plays each arrangement once in random order for 3–5 minutes each.
The next round always starts with a different arrangement.

Sound starts off with volume set to 50%. The browser saves all three audio
preferences. If autoplay is blocked, interact with the page to resume sound.
Reset restores the silent default.
