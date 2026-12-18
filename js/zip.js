const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files) {
  const parts = [], dir = []; let at = 0; const d = new Date(), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const rec = (sig, list) => { const v = new DataView(new ArrayBuffer(4 + list.reduce((t, x) => t + x[0], 0))); v.setUint32(0, sig, true); let o = 4; list.forEach(([n, x]) => { if (n === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); o += n; }); return new Uint8Array(v.buffer); };
  files.forEach(([name, data]) => {
    const n = new TextEncoder().encode(name), same = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    const head = rec(0x04034b50, same); parts.push(head, n, data); dir.push(rec(0x02014b50, [[2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += head.length + n.length + data.length;
  });
  const size = dir.reduce((t, x) => t + x.length, 0);
  return new Blob([...parts, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], { type: "application/zip" });
}
