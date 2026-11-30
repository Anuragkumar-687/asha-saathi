// Thin wrapper over the browser's speech recognition and speech synthesis.
// listen() resolves with what was said, or with typed text when the user types
// instead (no mic, noisy room). speak() resolves when the sentence has finished,
// so the app never listens to its own voice.

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(SR);
export const canSpeak = 'speechSynthesis' in window;

let recognition = null;
let pending = null;

function settle(value) {
  if (!pending) return;
  const { resolve } = pending;
  pending = null;
  resolve(value);
}

function abortRecognition() {
  if (!recognition) return;
  recognition.onend = null;
  recognition.onerror = null;
  try { recognition.abort(); } catch { /* already stopped */ }
  recognition = null;
}

/**
 * Listen once. Resolves { text, confidence, source } where source is
 * 'voice', 'typed' or 'none' (silence, error or mic unavailable).
 */
export function listen({ lang = 'hi-IN', onInterim = () => {}, maxMs = 15000 } = {}) {
  stopListening();
  return new Promise((resolve) => {
    pending = { resolve };
    if (!SR) return; // wait for typed input
    recognition = new SR();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalText = '';
    let confidence = 0;
    const timer = setTimeout(() => recognition?.stop(), maxMs);

    recognition.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { finalText += r[0].transcript; confidence = r[0].confidence; }
        else interim += r[0].transcript;
      }
      onInterim(finalText, interim);
    };
    recognition.onerror = (e) => {
      clearTimeout(timer);
      recognition = null;
      settle({ text: '', confidence: 0, source: 'none', error: e.error });
    };
    recognition.onend = () => {
      clearTimeout(timer);
      recognition = null;
      settle(finalText.trim()
        ? { text: finalText.trim(), confidence, source: 'voice' }
        : { text: '', confidence: 0, source: 'none', error: 'no-speech' });
    };
    try { recognition.start(); } catch { settle({ text: '', confidence: 0, source: 'none', error: 'start-failed' }); }
  });
}

/** Resolve the current listen() with typed text (also used by the sample chips). */
export function submitTyped(text) {
  const waiting = Boolean(pending);
  abortRecognition();
  settle({ text: String(text).trim(), confidence: 1, source: 'typed' });
  return waiting;
}

export function stopListening() {
  abortRecognition();
  settle({ text: '', confidence: 0, source: 'none', error: 'aborted' });
}

let voices = [];
if (canSpeak) {
  const load = () => { voices = window.speechSynthesis.getVoices(); };
  load();
  window.speechSynthesis.onvoiceschanged = load;
}

function pickVoice(lang) {
  const base = lang.split('-')[0];
  return voices.find((v) => v.lang === lang) || voices.find((v) => v.lang?.startsWith(base)) || null;
}

/** Speak a sentence; resolves when done (or after a safety timeout). */
export function speak(text, lang = 'hi-IN') {
  if (!canSpeak || !text) return Promise.resolve();
  window.speechSynthesis.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = 0.95;
    let safety;
    const done = () => { clearTimeout(safety); resolve(); };
    safety = setTimeout(done, Math.min(20000, 1500 + text.length * 90));
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  });
}

export function cancelSpeech() {
  if (canSpeak) window.speechSynthesis.cancel();
}
