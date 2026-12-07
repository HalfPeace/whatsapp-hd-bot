// enhance.js — naikkan video ke 1080p + tajamkan, guna ffmpeg.
// Kalau input dah 1080p ke atas, cuma tajamkan je (tak upscale).
// Output dihadkan bawah 15MB supaya boleh hantar balik melalui WhatsApp Cloud API.
const { spawn } = require('child_process');
const fs = require('fs');

const MAX_OUTPUT_BYTES = 15 * 1024 * 1024;
const MAX_DURATION_SEC = 90;

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args);
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}: ${err.slice(-500)}`))));
  });
}

function probe(file) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height', '-show_entries', 'format=duration',
      '-of', 'json', file]);
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error('ffprobe gagal'));
      const j = JSON.parse(out);
      const s = j.streams[0] || {};
      resolve({ width: s.width || 0, height: s.height || 0, duration: parseFloat(j.format.duration || 0) });
    });
  });
}

function filters(height) {
  // Naik ke 1080p kalau bawah tu; kekalkan nisbah, pad hitam kalau perlu.
  const scale = height < 1080
    ? 'scale=1920:1080:flags=lanczos:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2'
    : 'scale=-2:-2';
  return `${scale},unsharp=5:5:0.8:5:5:0.4`;
}

async function encode(input, output, crf, maxrate) {
  const { height } = await probe(input);
  await run('ffmpeg', ['-y', '-i', input,
    '-vf', filters(height),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf),
    '-maxrate', `${maxrate}M`, '-bufsize', `${maxrate * 2}M`,
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '128k',
    output]);
}

async function enhanceVideo(input, output) {
  const info = await probe(input);
  if (!info.duration || info.duration > MAX_DURATION_SEC) {
    throw new Error(`DURATION_TOO_LONG:${Math.round(info.duration || 0)}`);
  }
  await encode(input, output, 20, 6);
  if (fs.statSync(output).size > MAX_OUTPUT_BYTES) {
    await encode(input, output, 24, 3); // cuba lagi, bitrate lebih rendah
  }
  if (fs.statSync(output).size > MAX_OUTPUT_BYTES) {
    throw new Error('OUTPUT_TOO_BIG');
  }
  const out = await probe(output);
  return { width: out.width, height: out.height, duration: out.duration, size: fs.statSync(output).size };
}

module.exports = { enhanceVideo, probe, MAX_DURATION_SEC };
