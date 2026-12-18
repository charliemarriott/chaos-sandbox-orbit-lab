# Chaos Sandbox Orbit Lab

An interactive 60fps space gravity and chaos simulator built with **Vite**, **TypeScript**, **Tailwind CSS**, and **HTML5 Canvas** (zero external physics libraries).

## Features
- **N-Body Gravity & Double Pendulum RK4**: Drag-to-slingshot spawning with live predicted orbital path, Velocity Verlet integration, softening, and momentum-conserving merges, bounces, and shatters.
- **Celestial Objects & Presets**: Stars, Planets, Moons, Comets, Asteroids, Neutron Stars, and Black Holes (with accretion disks & lensing). Presets include Solar System, Binary Star, Three-Body Chaos, Galaxy Collision, Figure-8 Orbit, Black Hole Feeding Frenzy, and Randomize Universe.
- **Chaos Tools & Inspector**: Big red **Cause Chaos** button, Supernova, Rogue Star, Planet-Killer Asteroid, Solar Flare, Gravity Pulse/Repulsor/Wells, Grab & Throw, plus click-to-inspect object stats and follow-camera.
- **Themes, Audio & Sharing**: Deep Space, Neon Synthwave, Retro Terminal, Minimal Dark; procedural Web Audio SFX + mute; localStorage save/load, PNG screenshot, video recording, and shareable links.

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
