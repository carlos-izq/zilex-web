/* =================================================================
   Recibe el formulario de /muestra y lo manda a info@zilex.es con Resend.
   Necesita la clave de Resend en Vercel, con el nombre RESEND_API_KEY
   o MailFormulario (se acepta cualquiera de los dos).
   REMITENTE se puede sobrescribir con RESEND_FROM cuando el dominio
   propio esté verificado en Resend.
   ================================================================= */

const DESTINO = 'info@zilex.es';
const REMITENTE = process.env.RESEND_FROM || 'Zilex <info@zilex.es>';

// La clave puede estar guardada con cualquiera de estos dos nombres en Vercel
const CLAVE = process.env.RESEND_API_KEY || process.env.MailFormulario;

const MAX_IMAGENES = 4;
const MAX_BASE64_UNA = 2 * 1024 * 1024;   // ~1,5 MB de imagen
const MAX_BASE64_TOTAL = 4 * 1024 * 1024; // el cuerpo de la peticion no da para mas

const limpia = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

const escapa = (v) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  if (!CLAVE) {
    console.error('Falta la clave de Resend (RESEND_API_KEY o MailFormulario)');
    return res.status(500).json({ error: 'Envío no configurado' });
  }

  try {
    const cuerpo = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    // trampa anti-robots: el campo va oculto, una persona nunca lo rellena.
    // Devolvemos 200 para que el robot crea que ha colado.
    if (limpia(cuerpo.web, 80)) return res.status(200).json({ ok: true });

    const instagram = limpia(cuerpo.instagram, 120);
    const email = limpia(cuerpo.email, 160);
    const telefono = limpia(cuerpo.telefono, 40);
    const mensaje = limpia(cuerpo.mensaje, 2000);

    if (!instagram) return res.status(400).json({ error: 'Falta el Instagram' });

    // Las imagenes llegan ya reducidas desde el navegador, en base64.
    const adjuntos = [];
    let pesoTotal = 0;
    if (Array.isArray(cuerpo.imagenes)) {
      for (const im of cuerpo.imagenes.slice(0, MAX_IMAGENES)) {
        const datos = String(im?.datos ?? '');
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(datos)) continue;   // base64 o nada
        if (datos.length > MAX_BASE64_UNA) continue;
        if (pesoTotal + datos.length > MAX_BASE64_TOTAL) break;
        pesoTotal += datos.length;
        const nombre = limpia(im?.nombre, 80).replace(/[^\w.\- ]+/g, '_') || 'imagen.jpg';
        adjuntos.push({ filename: nombre, content: datos });
      }
    }

    // el telefono y al menos una imagen son obligatorios
    if ((telefono.match(/\d/g) || []).length < 9)
      return res.status(400).json({ error: 'Falta el teléfono' });
    if (!adjuntos.length)
      return res.status(400).json({ error: 'Falta al menos una imagen' });

    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    const perfil = 'https://instagram.com/' + instagram.replace(/^@/, '');

    const lineas = [
      `Instagram: ${instagram}`,
      `Perfil:    ${perfil}`,
      `Correo:    ${email || '—'}`,
      `Teléfono:  ${telefono || '—'}`,
      `Imágenes:  ${adjuntos.length || '—'}`,
      '',
      'Mensaje:',
      mensaje || '—',
    ].join('\n');

    const html = `
      <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;color:#111;line-height:1.6">
        <p style="margin:0 0 18px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#8a8a8a">
          Nueva solicitud de muestra
        </p>
        <table cellpadding="0" cellspacing="0" style="border-collapse:collapse">
          <tr><td style="padding:4px 18px 4px 0;color:#8a8a8a">Instagram</td>
              <td style="padding:4px 0"><a href="${escapa(perfil)}" style="color:#f66e1f">${escapa(instagram)}</a></td></tr>
          <tr><td style="padding:4px 18px 4px 0;color:#8a8a8a">Correo</td>
              <td style="padding:4px 0">${email ? `<a href="mailto:${escapa(email)}" style="color:#111">${escapa(email)}</a>` : '—'}</td></tr>
          <tr><td style="padding:4px 18px 4px 0;color:#8a8a8a">Teléfono</td>
              <td style="padding:4px 0">${telefono ? `<a href="tel:${escapa(telefono.replace(/\s/g, ''))}" style="color:#111">${escapa(telefono)}</a>` : '—'}</td></tr>
        </table>
        ${mensaje ? `<p style="margin:22px 0 6px;color:#8a8a8a">Mensaje</p>
                     <p style="margin:0;white-space:pre-wrap">${escapa(mensaje)}</p>` : ''}
      </div>`;

    const envio = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${CLAVE}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: REMITENTE,
        to: [DESTINO],
        subject: `Muestra — ${instagram}`,
        text: lineas,
        html,
        // así al pulsar Responder se contesta al cliente, no a Resend
        ...(emailValido ? { reply_to: email } : {}),
        ...(adjuntos.length ? { attachments: adjuntos } : {}),
      }),
    });

    if (!envio.ok) {
      const detalle = await envio.text();
      console.error('Resend respondió', envio.status, detalle);
      // el codigo de Resend ayuda a diagnosticar sin abrir los registros
      return res.status(502).json({ error: 'No se pudo enviar', codigo: envio.status });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Fallo al procesar el formulario', err);
    return res.status(500).json({ error: 'Error inesperado' });
  }
}
