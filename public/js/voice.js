// Speech in and out.
//
// Listening uses continuous recognition and ends only after a real silence
// (or when she taps "Done"), so a sentence with natural pauses is not cut off.
// Speaking prefers the natural "Google हिन्दी" voice over robotic system voices
// and speaks in short chunks, because Chrome cuts off long utterances.

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(SR);
export const canSpeak = 'speechSynthesis' in window;

let recognition = null;
let pending = null; // { resolve, getText }

function settle(value) {
  if (!pending) return false;
  const { resolve } = pending;
  pending = null;
  resolve(value);
  return true;
}

function teardown() {
  if (!recognition) return;
  const r = recognition;
  recognition = null;
  r.onresult = r.onerror = r.onend = null;
  try { r.abort(); } catch { /* already stopped */ }
}

/**
 * Listen until she stops talking.
 * Resolves { text, source: 'voice' | 'typed' | 'none', error? }.
 *  - silenceMs: how long a pause ends the turn while words are still arriving
 *  - finalSilenceMs: shorter pause once Chrome has marked everything heard as final,
 *    so a short answer ("सात", "हाँ") moves on quickly instead of waiting out silenceMs
 *  - maxMs: hard limit for the whole turn
 */
export function listen({ lang = 'hi-IN', onInterim = () => {}, onState = () => {}, silenceMs = 2200, finalSilenceMs = Math.min(silenceMs, 900), maxMs = 30000 } = {}) {
  cancel();
  return new Promise((resolve) => {
    let finalText = '';
    let interimText = '';
    const current = () => `${finalText} ${interimText}`.replace(/\s+/g, ' ').trim();
    pending = { resolve, getText: current };
    if (!SR) { onState('unsupported'); return; } // wait for typed input / buttons

    recognition = new SR();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let silenceTimer = null;
    const hardTimer = setTimeout(() => finish(), maxMs);
    const finish = () => {
      clearTimeout(silenceTimer);
      clearTimeout(hardTimer);
      const text = current();
      teardown();
      settle(text ? { text, source: 'voice' } : { text: '', source: 'none', error: 'no-speech' });
    };
    const armSilence = (allFinal) => {
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(finish, allFinal ? finalSilenceMs : silenceMs);
    };
    pending.finish = finish;

    recognition.onstart = () => onState('listening');
    recognition.onresult = (e) => {
      interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += ` ${r[0].transcript}`;
        else interimText += ` ${r[0].transcript}`;
      }
      onInterim(finalText.trim(), interimText.trim());
      armSilence(!interimText.trim() && Boolean(finalText.trim()));
    };
    recognition.onerror = (e) => {
      if (e.error === 'no-speech') return; // keep waiting until maxMs
      clearTimeout(silenceTimer);
      clearTimeout(hardTimer);
      const text = current();
      teardown();
      settle(text ? { text, source: 'voice' } : { text: '', source: 'none', error: e.error });
    };
    // Chrome sometimes ends a continuous session on its own; restart while the turn is open.
    recognition.onend = () => {
      if (!pending || !recognition) return;
      try { recognition.start(); } catch { finish(); }
    };
    try { recognition.start(); } catch { settle({ text: '', source: 'none', error: 'start-failed' }); }
  });
}

/** "Done speaking": end the current turn now with whatever was heard. */
export function finishListening() {
  if (pending?.finish) pending.finish();
}

/** Resolve the current listen() with typed text or a button token. Returns true if a listen was waiting. */
export function submitTyped(text) {
  if (!pending) return false;
  teardown();
  return settle({ text: String(text).trim(), source: 'typed' });
}

/** Abort listening without a result. */
export function cancel() {
  teardown();
  settle({ text: '', source: 'none', error: 'aborted' });
}

/* ---------------- Speaking ---------------- */

let voices = [];
const voicesReady = new Promise((resolve) => {
  if (!canSpeak) return resolve();
  const load = () => {
    voices = window.speechSynthesis.getVoices();
    if (voices.length) resolve();
  };
  load();
  window.speechSynthesis.addEventListener?.('voiceschanged', load);
  setTimeout(resolve, 1500);
});

// Natural voices first, robotic system voices last.
const PREFERRED = {
  'hi-IN': [/google.*हिन्दी|google.*hindi/i, /microsoft.*(swara|madhur|kalpana)/i, /hindi|हिन्दी/i],
  'en-IN': [/google.*english.*india|google.*en.?in/i, /microsoft.*(neerja|prabhat|heera)/i, /rishi/i],
};

function pickVoice(lang) {
  const sameLang = voices.filter((v) => v.lang?.replace('_', '-').startsWith(lang.split('-')[0]));
  for (const re of PREFERRED[lang] || []) {
    const hit = sameLang.find((v) => re.test(v.name));
    if (hit) return hit;
  }
  return sameLang.find((v) => v.lang === lang) || sameLang[0] || null;
}

export async function voiceName(lang = 'hi-IN') {
  await voicesReady;
  return pickVoice(lang)?.name || null;
}

function chunks(text) {
  // Split on sentence ends and commas so each piece stays short.
  return String(text).split(/(?<=[।.?!,])\s+/).reduce((acc, part) => {
    const last = acc[acc.length - 1];
    if (last && (last + ' ' + part).length < 90) acc[acc.length - 1] = `${last} ${part}`;
    else acc.push(part);
    return acc;
  }, []).filter(Boolean);
}

let speakToken = 0;

/** Speak text; resolves when finished or cancelled. */
export async function speak(text, lang = 'hi-IN') {
  if (!canSpeak || !text) return;
  const token = ++speakToken;
  window.speechSynthesis.cancel();
  await voicesReady;
  const voice = pickVoice(lang);
  for (const part of chunks(text)) {
    if (token !== speakToken) return;
    await new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = lang;
      if (voice) u.voice = voice;
      u.rate = voice?.localService ? 0.9 : 1.08;
      let safety;
      const done = () => { clearTimeout(safety); resolve(); };
      safety = setTimeout(done, 1200 + part.length * 110);
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    });
  }
  // A short gap so the mic does not catch the tail of our own voice.
  await new Promise((r) => setTimeout(r, 180));
}

export function stopSpeaking() {
  speakToken++;
  if (canSpeak) window.speechSynthesis.cancel();
}

/* ---------------- Mic level (for the listening orb) ---------------- */

let meter = null;

/**
 * Report the microphone loudness (0..1) about 30 times a second.
 * Purely visual; if the browser refuses a second mic stream, nothing happens.
 */
export async function startLevel(onLevel) {
  if (meter || !navigator.mediaDevices?.getUserMedia) return;
  meter = { stopped: false };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (meter?.stopped || !meter) { stream.getTracks().forEach((t) => t.stop()); return; }
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let smooth = 0;
    const tick = () => {
      if (!meter || meter.stopped) return;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const rms = Math.sqrt(sum / buf.length);
      smooth = smooth * 0.7 + Math.min(1, rms * 6) * 0.3;
      onLevel(smooth);
      meter.raf = requestAnimationFrame(tick);
    };
    Object.assign(meter, { stream, ctx });
    tick();
  } catch {
    meter = null;
  }
}

export function stopLevel() {
  if (!meter) return;
  meter.stopped = true;
  cancelAnimationFrame(meter.raf);
  meter.stream?.getTracks().forEach((t) => t.stop());
  meter.ctx?.close().catch(() => {});
  meter = null;
}
