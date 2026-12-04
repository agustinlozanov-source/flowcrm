/* El diseño de los correos de Flow Hub y el envío por Resend. Lo comparten
 * send-email.js y las funciones que mandan correos por su cuenta. */
const FROM_EMAIL = process.env.EMAIL_FROM || 'atencion@flowhubcrm.app'
const APP_URL = 'https://flowhubcrm.app'

function baseLayout(content, preheader = '') {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Flow Hub CRM</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f7;font-family:'Inter',Arial,sans-serif;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;">${preheader}</div>` : ''}
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
        <!-- Header -->
        <tr><td style="background:#070708;border-radius:16px 16px 0 0;padding:28px 36px;text-align:center;">
          <img src="${APP_URL}/flowhub-logo2.png" alt="Flow Hub CRM" height="40" style="max-height:40px;object-fit:contain;" />
        </td></tr>
        <!-- Body -->
        <tr><td style="background:#ffffff;padding:36px 36px 28px;border-left:1px solid rgba(0,0,0,.06);border-right:1px solid rgba(0,0,0,.06);">
          ${content}
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#f9f9f9;border:1px solid rgba(0,0,0,.06);border-top:none;border-radius:0 0 16px 16px;padding:20px 36px;text-align:center;">
          <p style="margin:0;font-size:12px;color:#8e8e93;line-height:1.6;">
            © ${new Date().getFullYear()} Flow Hub CRM · Qubit Corp.<br/>
            <a href="${APP_URL}" style="color:#0066ff;text-decoration:none;">flowhubcrm.app</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function btn(text, url, color = '#0066ff') {
  return `<table cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr><td style="background:${color};border-radius:10px;padding:0;">
      <a href="${url}" style="display:inline-block;padding:13px 28px;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;font-family:'Inter',Arial,sans-serif;">${text}</a>
    </td></tr>
  </table>`
}

function heading(text) {
  return `<h1 style="margin:0 0 8px;font-size:24px;font-weight:800;color:#070708;font-family:'Inter',Arial,sans-serif;letter-spacing:-0.5px;">${text}</h1>`
}

function sub(text) {
  return `<p style="margin:0 0 20px;font-size:15px;color:#3a3a3c;line-height:1.6;">${text}</p>`
}

function divider() {
  return `<hr style="border:none;border-top:1px solid rgba(0,0,0,.07);margin:24px 0;" />`
}

function infoRow(label, value) {
  return `<tr>
    <td style="padding:8px 0;font-size:13px;color:#8e8e93;font-weight:600;width:140px;">${label}</td>
    <td style="padding:8px 0;font-size:13px;color:#070708;font-weight:500;">${value}</td>
  </tr>`
}

/** Lo que escribe alguien de fuera nunca entra como HTML. */
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

async function enviarCorreo({ to, subject, html, replyTo, attachments }) {
  if (!process.env.RESEND_API_KEY) throw new Error('Falta RESEND_API_KEY')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Flow Hub <${FROM_EMAIL}>`, to: [to], subject, html,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(attachments ? { attachments } : {}),
    }),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.message || `Resend ${r.status}`)
  return d.id
}

module.exports = { APP_URL, baseLayout, btn, heading, sub, divider, infoRow, esc, enviarCorreo }
