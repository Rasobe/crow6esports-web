import { escapeHtml } from "./html";

/** Una fila de datos del aviso, con lo que ha escrito la persona ya escapado. */
export const emailRow = (label: string, value: string) => `
  <tr>
    <td style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
      <p style="margin:0;font-size:11px;font-weight:700;color:rgba(255,255,255,0.45);">${escapeHtml(label)}</p>
      <p style="margin:3px 0 0;font-size:14px;line-height:1.5;color:#ffffff;white-space:pre-wrap;">${escapeHtml(value)}</p>
    </td>
  </tr>`;

/** Un asunto no admite saltos de línea. */
export const toSingleLine = (value: string) => value.replace(/[\r\n\u2028\u2029]+/g, " ").trim();

interface ClubEmail {
  eyebrow: string;
  title: string;
  /** Filas de `emailRow`. */
  rows: string;
}

/** El HTML de los avisos que la web manda al buzón del club. */
export const clubEmailHtml = ({ eyebrow, title, rows }: ClubEmail) => `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#141414;border-top:3px solid #f5b800;">
          <tr>
            <td style="padding:28px 36px 8px;">
              <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#f5b800;">${escapeHtml(eyebrow)}</p>
              <h1 style="margin:0;font-size:24px;color:#ffffff;">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 36px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">${rows}</table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
