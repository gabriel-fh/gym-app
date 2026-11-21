// Writes the rest-timer alarm sounds as 16-bit PCM WAV files. They are short on
// purpose: Android plays a notification sound once, it does not loop it.
// Run: npm run brand:sounds
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const SOUNDS_DIR = path.join(process.cwd(), 'assets', 'sounds');
const SAMPLE_RATE = 44100;

/** One beep: a sine with a short attack and a decay, so there is no click. */
function beep({ frequency, seconds, gain }) {
  const total = Math.round(SAMPLE_RATE * seconds);
  const attack = Math.round(SAMPLE_RATE * 0.006);
  const samples = new Float32Array(total);

  for (let i = 0; i < total; i += 1) {
    const t = i / SAMPLE_RATE;
    const envelope = i < attack ? i / attack : Math.exp((-3.2 * (i - attack)) / (total - attack));
    samples[i] = Math.sin(2 * Math.PI * frequency * t) * envelope * gain;
  }

  return samples;
}

function silence(seconds) {
  return new Float32Array(Math.round(SAMPLE_RATE * seconds));
}

function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function toWav(samples) {
  const header = Buffer.alloc(44);
  const body = Buffer.alloc(samples.length * 2);

  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    body.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + body.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(body.length, 40);

  return Buffer.concat([header, body]);
}

// Android turns each file into a resource, so names take only lowercase and underscore.
const SOUNDS = {
  // Two rising beeps. Cuts through a room better than a single tone.
  'rest_done.wav': concat([
    beep({ frequency: 784, seconds: 0.16, gain: 0.85 }),
    silence(0.07),
    beep({ frequency: 1046, seconds: 0.3, gain: 0.85 }),
  ]),
  // One low beep, for training near someone who is asleep.
  'rest_done_soft.wav': concat([beep({ frequency: 523, seconds: 0.34, gain: 0.5 })]),
};

async function main() {
  for (const [file, samples] of Object.entries(SOUNDS)) {
    const out = path.join(SOUNDS_DIR, file);
    await writeFile(out, toWav(samples));
    process.stdout.write(`${file} ${(samples.length / SAMPLE_RATE).toFixed(2)}s\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
