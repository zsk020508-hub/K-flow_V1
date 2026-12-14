# FLOW STATE V1 — macOS desktop prototype

A first playable prototype for the M-VAVE SMC-Mixer: 8 faders for musical development, 8 encoders for sound/visual FX, a generative sound engine, and a live visual field.

## Current V1 scope
- Electron desktop shell.
- Native MIDI input via `@julusian/midi`.
- MIDI Learn for CC and 14-bit Pitch Bend messages.
- 8 fader parameters: Energy, Groove, Style, Tempo, Density, Percussion, Texture, Transition.
- 8 encoder parameters: Space, Filter, Grain, Drive, Form, Motion, Visual Density, Color.
- Four procedural sound layers: Atmos, Synth, Bass, Rhythm.
- Canvas-based generative visual engine.
- Parameter mapping saved locally in the app's localStorage.

## Requirements
- macOS 12 or later recommended.
- Node.js 20 LTS recommended.
- M-VAVE SMC-Mixer connected by USB-C for initial testing.

## Run from source
1. Install Node.js 20 LTS.
2. Unzip the project and open Terminal in the `FLOW_STATE_V1` folder.
3. Run:
   ```bash
   npm install
   npm run rebuild
   npm start
   ```

If native MIDI binding fails to rebuild, install Xcode Command Line Tools (`xcode-select --install`) and rerun `npm run rebuild`.

## First connection
1. Connect the SMC-Mixer by USB-C. USB is recommended for initial testing and troubleshooting.
2. Open FLOW STATE and click the refresh icon beside the MIDI input selector.
3. Select the input whose name resembles `SMC-Mixer` / `SMC Mixer` and click CONNECT.
4. Click MIDI LEARN for F1, then move the physical fader you want to assign. Repeat for all 16 controls.
5. Click START ENGINE. Move F1–F8 and K1–K8 to perform.

The app deliberately uses MIDI Learn instead of assuming fixed CC numbers. The controller's DAW/User modes and firmware configuration can change the messages sent by its controls. If a control does not produce input, check the M-VAVE MidiSuite app and set the controller to a custom/user MIDI assignment mode, then reconnect.

## Important current limitations
- V1 is a playable prototype, not yet a polished commercial-grade instrument.
- The sound engine is procedural synthesis, not a sample-based multi-track player. Its musical materials and transitions will be expanded in V2.
- K3 Grain currently adds stochastic transient/granular-like events; full buffer slicing, freeze and time-stretch are planned for V2.
- The current UI does not yet provide full preset/scene save-load, audio file import, recording, or LED feedback to the controller.
- The MIDI input module is a native Node addon. Rebuilding it for Electron is required after `npm install`.

## Build a macOS app
After the app runs successfully from source:
```bash
npm run dist:mac
```
The DMG and ZIP will be written to the `dist` folder. Build on a Mac for a native macOS package.

## SMC-Mixer modes
The community hardware-verified MIDI profile documents two useful configurations:
- **User mode (recommended for V1):** faders send absolute CC 0–7 on MIDI channel 1; encoders send absolute CC 0–7 on channel 3. This is the simplest mapping for MIDI Learn.
- **DAW mode:** faders send 14-bit Pitch Bend on channels 1–8; encoders send relative CC 16–23 on channel 1. V1 also recognizes this documented relative encoder range and applies incremental changes.

For the first setup, switch the controller to User mode (the hardware manual describes switching modes with Shift + left/right navigation; check the current firmware/manual for the exact direction), connect by USB-C, then use MIDI Learn. The app also accepts other CC and Pitch Bend mappings.
