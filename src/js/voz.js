/* ----- escuchar: el teléfono lee en voz alta los textos de la IA (voz del sistema, sin servidor ni costo) ----- */
const TTS = { on:'', txt:{}, auto:lsGet('ttsAuto') === '1', voice:null };
const ttsOk = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
function ttsVoice(){
  if (TTS.voice || !ttsOk()) return TTS.voice;
  const vs = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang)); if (!vs.length) return null;
  const rank = v => (/premium|enhanced|mejorad|neural|natural/i.test(v.name) ? 0 : 10) + (['es-CO', 'es-MX', 'es-US', 'es-419'].indexOf(v.lang) + 1 || 5) + (v.localService ? 0 : 3);
  return (TTS.voice = vs.sort((a, b) => rank(a) - rank(b))[0]);
}
if (ttsOk()) speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', () => { TTS.voice = null; });
/* texto para el oído: sin símbolos de formato y con las cifras como pesos */
const ttsClean = s => String(s || '').replace(/\\n/g, '\n').replace(/\*\*|__|`/g, '').replace(/^#{1,4}\s*/gm, '')
  .replace(/(^|\s)[-•]\s+/g, '$1').replace(/\s*\n+\s*/g, '. ').replace(/−\s?\$|-\$/g, 'menos $')
  .replace(/\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?/g, (m, n) => n.replace(/\./g, '') + ' pesos').replace(/[✓✦○]/g, '').replace(/\.\s*\./g, '.').replace(/\s+/g, ' ').trim();
function ttsStop(){ if (ttsOk()) speechSynthesis.cancel(); TTS.on = ''; ttsSync(); }
function ttsSpeak(id, text){
  if (!ttsOk()) return toast('Este navegador no puede leer en voz alta');
  if (TTS.on === id) return ttsStop();
  speechSynthesis.cancel();
  /* en frases cortas: iOS a veces corta los textos largos */
  const parts = ttsClean(text).match(/[^.!?;:]+[.!?;:]*/g) || [];
  const v = ttsVoice(); TTS.on = id; ttsSync();
  parts.forEach((p, i) => { const u = new SpeechSynthesisUtterance(p.trim()); u.lang = v ? v.lang : 'es-CO'; if (v) u.voice = v; u.rate = 1.02;
    if (i === parts.length - 1) u.onend = u.onerror = () => { if (TTS.on === id) { TTS.on = ''; ttsSync(); } };
    speechSynthesis.speak(u); });
  if (!parts.length) { TTS.on = ''; ttsSync(); }
}
/* desbloquea la voz en iOS con un toque del usuario, para poder leer la respuesta cuando llegue */
function ttsUnlock(){ if (ttsOk() && !TTS.unlocked) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (_) {} TTS.unlocked = true; } }
const ICO_SPK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.2 6.6a7.5 7.5 0 0 1 0 10.8"/></svg>';
const ICO_STOP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>';
function ttsBtn(id, text, label){
  if (!ttsOk() || !text) return '';
  TTS.txt[id] = text; const on = TTS.on === id;
  return '<button type="button" class="tts' + (label ? ' lbl' : '') + '" data-tts="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Detener lectura' : 'Escuchar') + '">' + (on ? ICO_STOP : ICO_SPK) + (label ? '<span>' + (on ? 'Detener' : 'Escuchar') + '</span>' : '') + '</button>';
}
function ttsSync(){ document.querySelectorAll('[data-tts]').forEach(b => { const on = b.dataset.tts === TTS.on, lbl = b.classList.contains('lbl');
  b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Detener lectura' : 'Escuchar'); b.innerHTML = (on ? ICO_STOP : ICO_SPK) + (lbl ? '<span>' + (on ? 'Detener' : 'Escuchar') + '</span>' : ''); }); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tts]'); if (b) { e.stopPropagation(); return ttsSpeak(b.dataset.tts, TTS.txt[b.dataset.tts]); }
  const a = e.target.closest('[data-ttsauto]'); if (a) { e.stopPropagation(); TTS.auto = !TTS.auto; lsSet('ttsAuto', TTS.auto ? '1' : '0'); if (TTS.auto) ttsUnlock(); else ttsStop(); render(); toast(TTS.auto ? 'Te leeré las respuestas en voz alta' : 'Respuestas solo en texto'); }
}, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && TTS.on) ttsStop(); });
