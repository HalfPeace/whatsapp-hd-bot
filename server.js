// server.js — WhatsApp HD Bot, guna WhatsApp Cloud API (rasmi, Meta).
// Flow: user hantar video ke nombor bot -> webhook terima -> download ->
// enhance (1080p + tajam) -> upload balik -> hantar video HD ke user.
// User post sendiri ke Status.
const express = require('express');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { enhanceVideo, MAX_DURATION_SEC } = require('./enhance');

const app = express();
app.use(express.json());

const TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || 'hd-bot-verify';
const GRAPH = 'https://graph.facebook.com/v21.0';
const PORT = process.env.PORT || 3000;

const TMP = path.join(__dirname, 'tmp');
fs.mkdirSync(TMP, { recursive: true });

if (!TOKEN || !PHONE_NUMBER_ID) {
  console.error('Set WHATSAPP_TOKEN dan PHONE_NUMBER_ID dulu (lihat .env.example).');
  process.exit(1);
}

const api = axios.create({ baseURL: GRAPH, headers: { Authorization: `Bearer ${TOKEN}` } });

async function sendText(to, body) {
  await api.post(`/${PHONE_NUMBER_ID}/messages`, {
    messaging_product: 'whatsapp', to, type: 'text', text: { body },
  });
}

async function sendVideo(to, mediaId, caption) {
  await api.post(`/${PHONE_NUMBER_ID}/messages`, {
    messaging_product: 'whatsapp', to, type: 'video',
    video: { id: mediaId, caption },
  });
}

async function downloadMedia(mediaId, dest) {
  const { data } = await api.get(`/${mediaId}`);
  const url = data.url;
  const res = await axios.get(url, {
    responseType: 'stream',
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  await new Promise((resolve, reject) => {
    const w = fs.createWriteStream(dest);
    res.data.pipe(w);
    w.on('finish', resolve);
    w.on('error', reject);
  });
}

async function uploadMedia(filePath) {
  const FormData = require('form-data');
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  form.append('type', 'video/mp4');
  form.append('messaging_product', 'whatsapp');
  const { data } = await axios.post(`${GRAPH}/${PHONE_NUMBER_ID}/media`, form, {
    headers: { ...form.getHeaders(), Authorization: `Bearer ${TOKEN}` },
    maxBodyLength: Infinity,
  });
  return data.id;
}

const INTRO = 'Hai! Hantar video kat sini, aku enhance jadi HD (1080p) dan hantar balik. Lepas tu kau post sendiri ke Status.\n\nNota: video bawah 90 saat je, dan Status akan compress sikit jugak.';

// Webhook verification (Meta panggil sekali masa setup)
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === VERIFY_TOKEN) return res.status(200).send(challenge);
  return res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  res.sendStatus(200); // jawab cepat, proses lepas tu
  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const msg = change?.value?.messages?.[0];
    if (!msg) return;
    const from = msg.from;

    if (msg.type === 'text') {
      const text = (msg.text?.body || '').trim().toLowerCase();
      if (['hi', 'hello', 'hai', 'salam', 'menu', 'start'].includes(text)) {
        await sendText(from, INTRO);
      } else {
        await sendText(from, 'Hantar video je kat sini, aku enhance jadi HD dan hantar balik.');
      }
      return;
    }

    if (msg.type !== 'video') {
      await sendText(from, 'Buat masa ni aku terima video je. Hantar video, aku enhance jadi HD.');
      return;
    }

    await sendText(from, 'Dapat video kau, tengah enhance jadi HD… kejap.');
    const stamp = `${Date.now()}-${from}`;
    const inFile = path.join(TMP, `${stamp}-in.mp4`);
    const outFile = path.join(TMP, `${stamp}-hd.mp4`);
    try {
      await downloadMedia(msg.video.id, inFile);
      const out = await enhanceVideo(inFile, outFile);
      const mediaId = await uploadMedia(outFile);
      await sendVideo(from, mediaId,
        `Siap! Video HD ${out.width}x${out.height}, ${Math.round(out.duration)} saat. Post ke Status, mantap.`);
    } catch (e) {
      if (String(e.message).startsWith('DURATION_TOO_LONG')) {
        await sendText(from, `Video ni panjang sangat (lebih ${MAX_DURATION_SEC} saat). Hantar klip bawah ${MAX_DURATION_SEC} saat je.`);
      } else if (String(e.message) === 'OUTPUT_TOO_BIG') {
        await sendText(from, 'Video ni lepas enhance jadi besar sangat untuk WhatsApp. Cuba klip yang lebih pendek.');
      } else {
        console.error('enhance gagal:', e.message);
        await sendText(from, 'Ala, enhance tak jadi. Cuba hantar video lain.');
      }
    } finally {
      [inFile, outFile].forEach((f) => { try { fs.unlinkSync(f); } catch {} });
    }
  } catch (e) {
    console.error('webhook error:', e.message);
  }
});

app.get('/health', (req, res) => res.send('ok'));

app.listen(PORT, () => console.log(`HD bot jalan di port ${PORT}`));
