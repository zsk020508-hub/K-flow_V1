const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
let midi = null;
let midiError = null;
let input = null;
let activePort = -1;
let activePortName = '';

try { midi = require('@julusian/midi'); }
catch (e) { midiError = e; console.error('MIDI module unavailable:', e); }

// Stage-by-stage diagnostic logging. Every line is echoed to the main-process
// console AND forwarded to the renderer, so the user can see exactly where the
// MIDI chain succeeds or breaks — without opening DevTools.
function log(level, msg) {
  const time = new Date().toISOString().slice(11, 19);
  console.log(`[MIDI ${level} ${time}] ${msg}`);
  const win = BrowserWindow.getAllWindows()[0];
  if (win && !win.isDestroyed()) win.webContents.send('midi:log', { level, msg, time });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 1120, minHeight: 760,
    backgroundColor: '#080b12', title: 'FLOW STATE',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile('index.html');
}

function listPorts() {
  if (!midi) return { ok: false, error: midiError ? midiError.message : 'MIDI module not loaded', count: 0, ports: [] };
  const probe = new midi.Input();
  const ports = [];
  for (let i = 0; i < probe.getPortCount(); i++) ports.push({ index: i, name: probe.getPortName(i) });
  probe.closePort();
  return { ok: true, count: ports.length, ports };
}

function closeInput() {
  if (input) { try { input.closePort(); } catch (_) {} input = null; }
  activePort = -1;
  activePortName = '';
}

ipcMain.handle('midi:list', () => {
  const r = listPorts();
  if (r.ok) {
    log('INFO', `enumerate ${r.count} port(s)` + (r.ports.length ? ': ' + r.ports.map(p => `#${p.index}="${p.name}"`).join(' | ') : ' (none)'));
  } else {
    log('ERROR', `enumerate failed: ${r.error}`);
  }
  return r;
});

ipcMain.handle('midi:connect', (event, portIndex) => {
  if (!midi) { log('ERROR', 'connect: MIDI module not loaded (run npm install && npm run rebuild)'); return { ok: false, error: 'MIDI module not loaded. Run npm install and npm run rebuild.' }; }
  closeInput();
  try {
    input = new midi.Input();
    // Receive sysex + active sensing (proof the link is alive), but drop
    // timing-clock (0xF8) spam which would flood the monitor and IPC.
    input.ignoreTypes(false, true, false);
    input.on('message', (_delta, bytes) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (!win || win.isDestroyed()) return;
      const status = bytes[0] || 0;
      const type = status & 0xF0;
      const channel = (status & 0x0F) + 1;
      let data = 0, kind = 'other', number = null;
      if (type === 0xB0 && bytes.length >= 3) { kind = 'cc'; number = bytes[1]; data = bytes[2] / 127; }
      else if (type === 0xE0 && bytes.length >= 3) { kind = 'pitchbend'; data = ((bytes[2] << 7) | bytes[1]) / 16383; }
      else if ((type === 0x90 || type === 0x80) && bytes.length >= 3) { kind = type === 0x90 && bytes[2] > 0 ? 'noteon' : 'noteoff'; number = bytes[1]; data = bytes[2] / 127; }
      const raw = bytes.map(v => v.toString(16).padStart(2, '0')).join(' ').toUpperCase();
      // Raw-receive stage log (every message). This is what proves hardware -> app.
      log('RX', `${raw}  ${kind.toUpperCase()} ch${channel}${number !== null ? ' #' + number : ''}`);
      win.webContents.send('midi:message', { bytes, status, type, channel, kind, number, rawValue: bytes[2] ?? null, value: data, raw });
    });
    input.openPort(Number(portIndex));
    const open = input.isPortOpen();
    activePort = Number(portIndex);
    activePortName = (input.getPortName(Number(portIndex)) || '(unknown)');
    if (!open) {
      log('WARN', `connect: openPort(${activePort}) did NOT open the port (isPortOpen=false)`);
      closeInput();
      return { ok: false, error: `Port "${activePortName}" did not open. It may be in use by another app (DAW, MIDI Monitor, etc.).` };
    }
    log('OK', `connected: #${activePort} "${activePortName}" isPortOpen=true — waiting for messages`);
    return { ok: true, port: activePort, name: activePortName };
  } catch (e) {
    log('ERROR', `connect failed: ${e.message}`);
    closeInput();
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('midi:disconnect', () => { closeInput(); log('INFO', 'disconnected'); return { ok: true }; });

// Live status snapshot — lets the UI show exactly what the main process thinks is true.
ipcMain.handle('midi:diag', () => ({
  moduleLoaded: !!midi,
  moduleError: midiError ? midiError.message : null,
  activePort,
  activePortName,
  isPortOpen: input ? (() => { try { return input.isPortOpen(); } catch (_) { return false; } })() : false
}));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { closeInput(); if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
