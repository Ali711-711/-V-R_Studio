// Original 120 BPM synth pulse and a short pitch-drop impact for the starter edit.
import { writeFileSync } from "node:fs";
const rate = 22050,
  tau = Math.PI * 2;
function tone(name, duration, sample) {
  const n = duration * rate,
    b = Buffer.alloc(44 + n * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(27000 * sample(i / rate)), 44 + 2 * i);
  writeFileSync("public/" + name + ".wav", b);
}
tone("pulse", 8, (t) => {
  const root = [110, 87.307, 130.813, 98][Math.floor(t / 2)],
    b = t % 0.5,
    s = t % 2;
  const pitch = root * [2, 3, 4, 6, 8, 6, 4, 3][Math.floor((t % 2) * 4)];
  const pad =
    (Math.sin(tau * root * s) + 0.5 * Math.sin(tau * 1.5 * root * s)) * Math.sin((Math.PI * s) / 2);
  const pluck =
    Math.sin(tau * pitch * (t % 0.25)) * Math.exp(-18 * (t % 0.25)) * Math.min(1, (t % 0.25) * 500);
  return 0.22 * pad + 0.27 * pluck + 0.24 * Math.sin(tau * 55 * b) * Math.exp(-13 * b);
});
tone(
  "impact",
  1.5,
  (t) => 0.8 * Math.sin(tau * (43 * t + 12 * (1 - Math.exp(-24 * t)))) * Math.exp(-5 * t),
);
