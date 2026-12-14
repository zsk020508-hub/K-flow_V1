// FLOW STATE — standalone MIDI diagnostic (no Electron needed).
// Run:  node midi-diag.js           -> list ports, listen on the first SMC-Mixer port for 8s
//       node midi-diag.js <index>   -> listen on a specific port index
const midi = require('@julusian/midi');

function list() {
  const p = new midi.Input();
  const ports = [];
  for (let i = 0; i < p.getPortCount(); i++) ports.push({ index: i, name: p.getPortName(i) });
  p.closePort();
  return ports;
}

const ports = list();
console.log(`[1] ENUMERATE: ${ports.length} MIDI input port(s)`);
ports.forEach(p => console.log(`    #${p.index}  "${p.name}"`));

if (!ports.length) {
  console.log('[!] No MIDI input ports. Is the controller connected (USB-C or Bluetooth) and powered on?');
  process.exit(1);
}

const smc = ports.find(p => /smc/i.test(p.name));
const target = process.argv[2] !== undefined ? Number(process.argv[2]) : (smc ? smc.index : 0);

const input = new midi.Input();
input.ignoreTypes(false, false, false); // receive EVERYTHING for diagnosis (incl. active sensing / timing)
input.on('message', (dt, bytes) => {
  const hex = bytes.map(v => v.toString(16).padStart(2, '0')).join(' ').toUpperCase();
  console.log(`[RX] dt=${dt}ms  ${hex}`);
});
input.openPort(target);
console.log(`[2] OPEN: #${target} "${input.getPortName(target)}"  isPortOpen=${input.isPortOpen()}`);
console.log('[3] LISTENING for 8 seconds — move a fader / encoder now...');
setTimeout(() => {
  console.log('[4] done. If no [RX] lines appeared, the port is open but no bytes arrived.');
  input.closePort();
  process.exit(0);
}, 8000);
