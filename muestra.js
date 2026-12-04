/* ============ ZILEX — formulario de captacion de muestras ============ */

const form = document.getElementById('form');
const boton = document.getElementById('submit');
const botonTxt = boton.querySelector('.lp__submit-txt');
const botonHtml = botonTxt.innerHTML;          // para devolverlo tras un fallo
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

/* el telefono es obligatorio: pedimos al menos 9 cifras */
const telefonoValido = (v) => (v.match(/\d/g) || []).length >= 9;

/* quita el aviso en cuanto corrige */
['instagram', 'email', 'telefono'].forEach((k) => {
  campos[k].addEventListener('input', () => marcarError(campos[k], false));
});

/* ===================== IMAGENES ADJUNTAS =====================
   Las fotos de movil pesan varios MB. Las reducimos aqui mismo,
   antes de enviarlas, para que el correo salga siempre.
   ============================================================ */

const MAX_IMAGENES = 4;
const LADO_MAX = 1600;          // lado largo en pixeles
const PESO_MAX_UNA = 900 * 1024; // objetivo por imagen, ya en base64

const zona = document.getElementById('subir');
const entradaFotos = document.getElementById('imagenes');
const lista = document.getElementById('subirLista');
const avisoFotos = document.getElementById('err-imagenes');

let imagenes = [];   // { nombre, datos(base64 sin cabecera), vista(data URL) }

const avisa = (texto) => {
  avisoFotos.textContent = texto ? '( ! ) ' + texto : '';
  avisoFotos.hidden = !texto;
};

const leeArchivo = (file) =>
  new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(new Error('No se pudo leer el archivo'));
    fr.readAsDataURL(file);
  });

const cargaImagen = (dataUrl) =>
  new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('No es una imagen válida'));
    img.src = dataUrl;
  });

const reduce = async (file) => {
  const original = await leeArchivo(file);
  const img = await cargaImagen(original);

  const escala = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * escala));
  const h = Math.max(1, Math.round(img.height * escala));

  const lienzo = document.createElement('canvas');
  lienzo.width = w; lienzo.height = h;
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#ffffff';          // los PNG con transparencia salen en blanco
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  // si aun pesa, bajamos calidad hasta que entre
  let salida = '';
  for (const calidad of [0.82, 0.68, 0.55, 0.42]) {
    salida = lienzo.toDataURL('image/jpeg', calidad);
    if (salida.length <= PESO_MAX_UNA) break;
  }

  return {
    nombre: (file.name || 'imagen').replace(/\.[^.]+$/, '') + '.jpg',
    datos: salida.split(',')[1],
    vista: salida,
  };
};

const pinta = () => {
  lista.textContent = '';
  imagenes.forEach((im, i) => {
    const li = document.createElement('li');
    li.className = 'subir__item';

    const mini = document.createElement('img');
    mini.className = 'subir__mini';
    mini.src = im.vista;
    mini.alt = '';

    const nombre = document.createElement('span');
    nombre.className = 'subir__nombre';
    nombre.textContent = im.nombre;

    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'subir__quitar';
    quitar.textContent = '( quitar )';
    quitar.setAttribute('aria-label', 'Quitar ' + im.nombre);
    quitar.addEventListener('click', () => {
      imagenes.splice(i, 1);
      pinta();
      avisa('');
    });

    li.append(mini, nombre, quitar);
    lista.append(li);
  });
};

const anade = async (archivos) => {
  const fotos = Array.from(archivos).filter((f) => /^image\//.test(f.type));
  if (!fotos.length) {
    if (archivos.length) avisa('Solo podemos adjuntar imágenes.');
    return;
  }

  const sitio = MAX_IMAGENES - imagenes.length;
  if (sitio <= 0) { avisa('Como mucho ' + MAX_IMAGENES + ' imágenes.'); return; }

  avisa('');
  for (const f of fotos.slice(0, sitio)) {
    try {
      imagenes.push(await reduce(f));
    } catch (err) {
      avisa('No hemos podido leer ' + (f.name || 'una de las imágenes') + '.');
    }
  }
  if (fotos.length > sitio) avisa('Como mucho ' + MAX_IMAGENES + ' imágenes.');
  if (imagenes.length) zona.closest('.field').classList.remove('is-mal');
  pinta();
};

if (zona) {
  entradaFotos.addEventListener('change', () => {
    anade(entradaFotos.files);
    entradaFotos.value = '';   // permite volver a elegir la misma foto
  });

  ['dragenter', 'dragover'].forEach((ev) =>
    zona.addEventListener(ev, (e) => {
      e.preventDefault();
      zona.classList.add('is-encima');
    })
  );
  ['dragleave', 'dragend'].forEach((ev) =>
    zona.addEventListener(ev, () => zona.classList.remove('is-encima'))
  );
  zona.addEventListener('drop', (e) => {
    e.preventDefault();
    zona.classList.remove('is-encima');
    if (e.dataTransfer && e.dataTransfer.files) anade(e.dataTransfer.files);
  });

  // soltar fuera de la zona no debe abrir la imagen en el navegador
  ['dragover', 'drop'].forEach((ev) =>
    window.addEventListener(ev, (e) => { if (e.target !== zona && !zona.contains(e.target)) e.preventDefault(); })
  );
}

/* ===================== ENVIO ===================== */

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  fallo.hidden = true;

  const instagram = normalizaInstagram(campos.instagram.value);
  const email = campos.email.value.trim();
  const telefono = campos.telefono.value.trim();

  let hayFallo = false;
  if (!instagram) { marcarError(campos.instagram, true); hayFallo = true; }
  if (email && !emailValido(email)) { marcarError(campos.email, true); hayFallo = true; }
  if (!telefonoValido(telefono)) { marcarError(campos.telefono, true); hayFallo = true; }

  // sin imagen no hay muestra que preparar
  if (!imagenes.length) {
    zona.closest('.field').classList.add('is-mal');
    avisa('Añade al menos una foto de tu producto.');
    hayFallo = true;
  }

  if (hayFallo) {
    const primero = form.querySelector('.field.is-mal');
    primero?.querySelector('input:not([type="file"]), textarea')?.focus();
    primero?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
        telefono,
        mensaje: campos.mensaje.value.trim(),
        imagenes: imagenes.map((im) => ({ nombre: im.nombre, datos: im.datos })),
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
    botonTxt.innerHTML = botonHtml;
  }
});
