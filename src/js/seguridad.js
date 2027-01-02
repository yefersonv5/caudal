/* Seguridad de la cuenta (2 ene 2027, pedido de Yeferson: poder manejarla sin ayuda): cambiar la contraseña, cerrar la sesión en los
   demás dispositivos y cambiar la llave de los atajos. Todo va directo a Supabase con su sesión; aquí no se guarda ninguna contraseña. */
function cuentaSegCard(){
  if (!sb || !session) return '';
  return '<section class="card"><div class="card-h"><h2>Tu cuenta</h2></div><div>' +
    '<div class="set" style="border-top:0"><div class="t"><b>Contraseña</b><span>' + esc(session.user.email || '') + '</span></div><button class="btn sm ghost" data-segpass>Cambiar</button></div>' +
    '<div class="set"><div class="t"><b>Cerrar en los demás</b><span>Este sigue abierto. En los otros habrá que entrar con la contraseña; puede tardar hasta una hora.</span></div><button class="btn sm ghost" data-segotros>Cerrar</button></div></div></section>';
}
function segPassHoja(){
  const campo = (id, t, ac) => '<div class="field"><label class="label" for="' + id + '">' + t + '</label><input class="inp" type="password" id="' + id + '" autocomplete="' + ac + '"></div>';
  openSheet('<div class="sheet-h"><b id="sheet-title">Cambiar contraseña</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="segf" novalidate>' +
    '<input type="email" autocomplete="username" value="' + esc(session.user.email || '') + '" hidden>' + campo('sg-a', 'Contraseña actual', 'current-password') + campo('sg-n', 'Nueva, de 8 caracteres o más', 'new-password') + campo('sg-r', 'Escríbela otra vez', 'new-password') +
    '<div class="err" id="sg-err" role="alert"></div><button class="btn accent block" type="submit">Cambiar contraseña</button><p class="note" style="padding:0">Es la de tu cuenta, no la clave de 4 dígitos.</p></form>');
}
document.addEventListener('submit', async e => {
  if (e.target.id !== 'segf') return; e.preventDefault();
  const v = id => $('#' + id).value, a = v('sg-a'), n = v('sg-n'), b = e.target.querySelector('[type=submit]'), err = m => { const x = $('#sg-err'); if (x) x.textContent = m; b.disabled = false; };
  if (!a) return err('Escribe tu contraseña actual.'); if (n.length < 8) return err('La nueva debe tener al menos 8 caracteres.');
  if (n !== v('sg-r')) return err('Las dos nuevas no son iguales.'); if (n === a) return err('La nueva es igual a la actual.');
  err('Cambiando…'); b.disabled = true;
  try {
    const x = await sb.auth.signInWithPassword({ email:session.user.email, password:a });
    if (x.error) return err(/invalid/i.test(x.error.message) ? 'La contraseña actual no es esa.' : x.error.message);
    const r = await sb.auth.updateUser({ password:n }); if (r.error) return err(/weak|pwned|leaked/i.test(r.error.message) ? 'Esa contraseña es muy fácil de adivinar. Prueba con otra.' : r.error.message);
    closeSheet(); toast('Contraseña cambiada');
  } catch (_) { err('No pude cambiarla. Revisa tu internet e intenta de nuevo.'); }
});
/* la llave nueva se crea en el dispositivo, con el mismo largo de la que da la base */
async function llaveNueva(){
  const t = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  const { data, error } = await sb.from('shortcut_tokens').update({ token:t }).eq('user_id', session.user.id).select('token').single();
  if (error || !data) return toast('No pude cambiarla. Intenta de nuevo');
  CTOKEN = data.token; render(); toast('Llave cambiada. Cópiala y ponla en cada atajo', 4000);
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-segpass],[data-segotros],[data-segllave]'); if (!b || !session) return; e.stopPropagation(); const d = b.dataset;
  if (d.segpass !== undefined) return segPassHoja();
  if (!d.ok) { d.ok = '1'; b.textContent = '¿Seguro?'; b.classList.remove('ghost'); b.classList.add('danger'); return; }
  b.disabled = true;
  if (d.segllave !== undefined) return llaveNueva();
  const { error } = await sb.auth.signOut({ scope:'others' }).catch(x => ({ error:x })); render(); toast(error ? 'No pude cerrarlas. Revisa tu internet' : 'Listo: solo queda abierta esta', 3000);
}, true);
