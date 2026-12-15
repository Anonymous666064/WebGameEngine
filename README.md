# Three.js Engine Testbench

A lightweight open-world testbench built on three.js, tuned for low-end devices.

## Run it

**Option A, with Vite (recommended)**
```
npm install
npm run dev        # http://localhost:5173 (also on your LAN for phone testing)
npm run build      # production build in dist/
```

**Option B, no build step**
Serve the folder with any static server (the import map in index.html loads three.js from unpkg):
```
npx serve .        # or: python -m http.server 8000
```
Opening index.html straight from disk (file://) will not work because ES modules need a server.

**Option C, single file**
`standalone.html` has everything inline. Open it through a server or host it anywhere.

## Systems (src/main.js)
- Renderer: low-power WebGL, capped pixel ratio, Low/Med/High presets, auto quality from FPS
- Terrain: procedural value-noise heightmap, 64 m chunks streamed around the camera
- Sky & lighting: gradient sky shader with sun disc, hemisphere + directional sun, day/night cycle, optional shadows
- Water: vertex-displaced wave shader with fresnel and specular, waves scale with wind
- Grass: instanced blades, GPU wind sway, distance fade
- Props: instanced trees and rocks with procedural canvas textures
- Fire: pooled additive particles (fire, smoke, sparks) + flickering point light
- Explosions: particle burst, shockwave ring, flash light, camera shake, impulse on bodies and cloth
- Weather: rain/snow particle box that wraps around the camera, fog control
- Cloth: verlet flag pinned to a pole, driven by wind
- Physics: fixed 60 Hz step (max 3 substeps), sphere-approx bodies, terrain normals, buoyancy, body-body collisions

## Controls
Drag: look | WASD/arrows: move | Shift: fast | Q/E: down/up | Click ground: explosion | Space: spawn object
Mobile: Controls button toggles the panel, two-finger hold moves forward.

## Performance tips
- Grass count, particle budget, shadow map size and terrain resolution live in the `Q` preset table.
- Swap the built-in physics for cannon-es or Rapier if you need stacking or constraints.
