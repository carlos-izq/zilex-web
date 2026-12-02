/* ============ ZILEX — formulario de captación de muestras ============ */

const form = document.getElementById('form');
const boton = document.getElementById('submit');
const botonTxt = boton.querySelector('.lp__submit-txt');
const bloqueOk = document.getElementById('ok');
const fallo = document.getElementById('fallo');

const campos = {
  instagram: document.getElementById('instagram'),
  email: document.getElementById('email'),
  telefono: document.getElementById('telefono'),
  mensaje: document.getElementById('mensaje'),
  web: document.getElementById('web'),
};

const marcarError = (input, hay) => {
  input.closest('.field').classList.toggle('is-mal', hay);
  const aviso = document.getElementById('err-' + input.id);
  if (aviso) aviso.hidden = !hay;
};

/* Instagram: basta con que escriba algo; la arroba la ponemos nosotros */
const normalizaInstagram = (v) => {
  let s = v.trim().replace(/\s+/g, '');
  const m = s.match(/instagram\.com\/([^/?#]+)/i);   // por si pega la URL entera
  if (m) s = m[1];
  s = s.replace(/^@+/, '');
  return s ? '@' + s : '';
};

const emailValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/* quita el aviso en cuanto corrige */
['instagram', 'email'].forEach((k) => {
  campos[k].addEventListener('input', () => marcarError(campos[k], false));
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  fallo.hidden = true;

  const instagram = normalizaInstagram(campos.instagram.value);
  const email = campos.email.value.trim();

  let hayFallo = false;
  if (!instagram) { marcarError(campos.instagram, true); hayFallo = true; }
  if (email && !emailValido(email)) { marcarError(campos.email, true); hayFallo = true; }
  if (hayFallo) {
    form.querySelector('.is-mal input, .is-mal textarea')?.focus();
    return;
  }

  boton.disabled = true;
  botonTxt.textContent = 'Enviando…';

  try {
    const r = await fetch('/api/muestra', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instagram,
        email,
        telefono: campos.telefono.value.trim(),
        mensaje: campos.mensaje.value.trim(),
        web: campos.web.value,            // trampa: si viene lleno, es un robot
      }),
    });
    if (!r.ok) throw new Error('respuesta ' + r.status);

    form.hidden = true;
    bloqueOk.hidden = false;
    bloqueOk.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (err) {
    fallo.hidden = false;
    boton.disabled = false;
    botonTxt.textContent = 'Quiero mi muestra';
  }
});
