window.MSG = [];
window.addEventListener('message', e => { if (e.data && e.data.mk === 1) { const d = { ...e.data, origin: e.origin }; if (d.bytes) { const u = new Uint8Array(d.bytes); d.len = u.length; d.head = String.fromCharCode(u[0], u[1]); d.bytes = Array.from(u); } window.MSG.push(d); } });
window.askSave = () => document.getElementById('f').contentWindow.postMessage({ mk: 1, type: 'save', id: 'x1' }, '*');
