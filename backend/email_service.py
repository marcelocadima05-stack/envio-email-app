"""
Email service for Donas Rio Carnaval 2027 / Ticketmaster clone.

Sends transactional emails through Emergent's managed email integration
(no Resend account/API key needed on the app side). Called fire-and-forget
after an order is created; never blocks the request.
"""
from __future__ import annotations

import asyncio
import time
import html
import logging
import os
from typing import Any, Dict, Optional
from urllib.parse import quote

import httpx

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
# Nome da marca usado no corpo/assunto dos e-mails e como remetente.
# Deve ser a marca do proprio app (guardrail anti-impersonacao do provedor de e-mail).
SENDER_DISPLAY_NAME = os.environ.get("EMAIL_FROM_NAME") or "Donas Rock Ingressos"
BRAND_NAME = SENDER_DISPLAY_NAME


_db = None
_cfg: Dict[str, Any] = {}


def set_db(database) -> None:
    global _db
    _db = database


async def refresh_config() -> Dict[str, Any]:
    """Loads the admin-panel email settings (collection settings, _id=email) and
    updates the brand name used in the templates."""
    global _cfg, BRAND_NAME
    doc = None
    if _db is not None:
        try:
            doc = await _db.settings.find_one({"_id": "email"}, {"_id": 0})
        except Exception as exc:
            logger.warning("email config load failed: %s", exc)
    _cfg = doc or {}
    BRAND_NAME = _from_name()
    return _cfg


def _use_resend() -> bool:
    return (
        _cfg.get("provider") == "resend"
        and bool((_cfg.get("resend_api_key") or "").strip())
        and bool((_cfg.get("from_email") or "").strip())
    )


def _email_key() -> str:
    key = os.environ.get("EMERGENT_EMAIL_KEY")
    if not key:
        raise RuntimeError("EMERGENT_EMAIL_KEY must be set")
    return key


def _from_name() -> str:
    if _use_resend() and (_cfg.get("from_name") or "").strip():
        return _cfg["from_name"].strip()
    return os.environ.get("EMAIL_FROM_NAME") or SENDER_DISPLAY_NAME


def _reply_to() -> Optional[str]:
    return (_cfg.get("reply_to") or "").strip() or os.environ.get("EMAIL_REPLY_TO") or None


_RESEND_MIN_INTERVAL = 0.6
_resend_lock = asyncio.Lock()
_resend_last = 0.0


async def _resend_throttle():
    # Resend allows ~2 requests/second per account; space sends out to stay under it.
    global _resend_last
    async with _resend_lock:
        wait = _RESEND_MIN_INTERVAL - (time.monotonic() - _resend_last)
        if wait > 0:
            await asyncio.sleep(wait)
        _resend_last = time.monotonic()


async def _send_via_resend(
    *, to: str, subject: str, html_body: str, text_body: Optional[str] = None
) -> Optional[str]:
    """Sends through the owner's own Resend account (key set in the admin panel)."""
    payload: Dict[str, Any] = {
        "from": f"{_from_name()} <{_cfg['from_email'].strip()}>",
        "to": [to],
        "subject": subject,
        "html": html_body,
    }
    if text_body:
        payload["text"] = text_body
    reply_to = _reply_to()
    if reply_to:
        payload["reply_to"] = reply_to
    headers = {"Authorization": f"Bearer {_cfg['resend_api_key'].strip()}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=5.0)) as client:
        response = None
        for attempt in range(4):
            await _resend_throttle()
            response = await client.post("https://api.resend.com/emails", headers=headers, json=payload)
            if response.status_code != 429:
                break
            try:
                delay = float(response.headers.get("retry-after", 1 + attempt))
            except ValueError:
                delay = 1 + attempt
            await asyncio.sleep(min(max(delay, 1.0), 8))
    if response.status_code >= 400:
        raise RuntimeError(f"Resend send failed: HTTP {response.status_code}: {response.text[:400]}")
    try:
        return response.json().get("id")
    except Exception:
        return None


async def _send_via_emergent(
    *, to: str, subject: str, html_body: str, text_body: Optional[str] = None
) -> Optional[str]:
    """Sends via the owner's Resend key when configured in the panel; otherwise
    via the Emergent managed email proxy. Returns the provider message id."""
    _assert_safe_email(subject, html_body)
    if _use_resend():
        return await _send_via_resend(to=to, subject=subject, html_body=html_body, text_body=text_body)
    payload: Dict[str, Any] = {
        "to": [to],
        "subject": subject,
        "html": html_body,
        "from_name": _from_name(),
    }
    reply_to = _reply_to()
    if reply_to:
        payload["contact_email"] = reply_to
    headers = {"X-Email-Key": _email_key()}

    async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=5.0)) as client:
        response = None
        for attempt in range(3):
            response = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers=headers, json=payload)
            if response.status_code != 429:
                break
            delay = float(response.headers.get("retry-after", 2 ** attempt))
            await asyncio.sleep(min(delay, 10))

    if response is None:
        raise RuntimeError("Emergent email: no response")
    if response.status_code >= 400:
        raise RuntimeError(f"Emergent email send failed: HTTP {response.status_code}: {response.text[:400]}")
    try:
        return response.json().get("id")
    except Exception:
        return None


def _money(value: Any) -> str:
    try:
        v = float(value or 0)
    except Exception:
        v = 0.0
    s = f"{v:,.2f}"
    # Convert to pt-BR format: 1,234.56 -> 1.234,56
    return s.replace(",", "_").replace(".", ",").replace("_", ".")


def _public_base_url() -> str:
    url = (os.environ.get("APP_PUBLIC_URL") or "").strip().rstrip("/")
    if not url:
        raise RuntimeError("APP_PUBLIC_URL is not set in the environment")
    return url


def _build_payment_url(token: str) -> str:
    return f"{_public_base_url()}/pagamento-cartao?token={quote(token, safe='')}"


def _build_order_items_summary_html(order: Dict[str, Any]) -> str:
    """Builds a clean, itemized 'Resumo da seleção' (grouped by day, one line
    per ticket/sector) for the reservation-confirmation email — mirrors the
    summary panel on /pagamento-cartao instead of one jumbled concatenated
    line. Returns "" when the order has no per-item breakdown (older orders),
    so the caller falls back to the legacy combined venue/session/sector text."""
    items = order.get("items") or []
    if not items:
        return ""

    by_day: Dict[str, list] = {}
    order_days: list = []
    for it in items:
        day = (it.get("day") or "").strip() or "Ingressos"
        if day not in by_day:
            by_day[day] = []
            order_days.append(day)
        by_day[day].append(it)

    rows = []
    for i, day in enumerate(order_days):
        margin_top = "0" if i == 0 else "14px"
        rows.append(
            f'<div style="font-size:14px;font-weight:700;color:#026CDF;margin:{margin_top} 0 6px;">{html.escape(day)}</div>'
        )
        for it in by_day[day]:
            qty = int(it.get("qty") or 0)
            unit = float(it.get("unit") or 0)
            label = " - ".join(x for x in [(it.get("sector") or "").strip(), (it.get("ticket") or "").strip()] if x) or "Ingresso"
            rows.append(
                '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
                '<tr>'
                f'<td style="padding:3px 0;font-size:13px;color:#1f2a44;"><strong>{qty}x</strong> {html.escape(label)} '
                f'<span style="color:#8a96ad;">(R$ {_money(unit)})</span></td>'
                f'<td style="padding:3px 0;font-size:13px;color:#1f2a44;text-align:right;white-space:nowrap;"><strong>R$ {_money(unit * qty)}</strong></td>'
                '</tr></table>'
            )
    return "".join(rows)


def _build_html(order: Dict[str, Any]) -> str:
    customer_name = html.escape((order.get("customer_name") or "Cliente").strip())
    event_title = html.escape((order.get("event_title") or "").strip())
    event_subtitle = html.escape((order.get("event_subtitle") or "").strip())
    venue = html.escape((order.get("venue") or "").strip())
    session_label = html.escape((order.get("session_label") or "").strip())
    sector_name = html.escape((order.get("sector_name") or "").strip())
    qty = int(order.get("qty") or 0)
    subtotal = _money(order.get("subtotal"))
    service_fee = _money(order.get("service_fee"))
    insurance_amount = _money(order.get("insurance_amount"))
    total = _money(order.get("total"))
    order_number = html.escape(str(order.get("order_number") or ""))

    items_summary_html = _build_order_items_summary_html(order)
    if not items_summary_html:
        # Legacy fallback for orders created before the per-item breakdown existed.
        items_summary_html = (
            f'<div style="font-size:13px;color:#1f2a44;">{venue}</div>'
            f'<div style="font-size:13px;color:#1f2a44;margin-top:6px;"><strong>Sess&atilde;o:</strong> {session_label}</div>'
            f'<div style="font-size:13px;color:#1f2a44;margin-top:2px;"><strong>Setor:</strong> {sector_name}</div>'
            f'<div style="font-size:13px;color:#1f2a44;margin-top:2px;"><strong>Quantidade:</strong> {qty} ingresso(s)</div>'
        )

    billing = order.get("billing") or {}
    billing_parts = []
    name_line = (
        (billing.get("firstName") or "") + " " + (billing.get("lastName") or "")
    ).strip()
    if name_line:
        billing_parts.append(name_line.upper())
    street = (billing.get("street") or "").strip()
    number = (billing.get("number") or "").strip()
    if street or number:
        billing_parts.append(f"{street}, {number}".strip(", "))
    neighborhood = (billing.get("neighborhood") or "").strip()
    city = (billing.get("city") or "").strip()
    province = (billing.get("province") or "").strip()
    cep = (billing.get("zipcode") or "").strip()
    local_line_parts = [p for p in (neighborhood, f"{city}/{province}" if city and province else city or province) if p]
    if local_line_parts:
        billing_parts.append(" · ".join(local_line_parts))
    if cep:
        billing_parts.append(f"CEP: {cep}")
    billing_html = "<br>".join(html.escape(p) for p in billing_parts) or "&mdash;"

    insurance_row = ""
    if (order.get("with_insurance") or 0) and float(order.get("insurance_amount") or 0) > 0:
        insurance_row = (
            '<tr>'
            '<td style="padding:10px 0;color:#1f2a44;font-size:14px;">Ingresso Seguro</td>'
            f'<td style="padding:10px 0;color:#1f2a44;font-size:14px;text-align:right;">R$ {insurance_amount}</td>'
            '</tr>'
        )

    service_row = ""
    if float(order.get("service_fee") or 0) > 0:
        service_row = (
            '<tr>'
            '<td style="padding:10px 0;color:#1f2a44;font-size:14px;">Taxa de servi&ccedil;o</td>'
            f'<td style="padding:10px 0;color:#1f2a44;font-size:14px;text-align:right;">R$ {service_fee}</td>'
            '</tr>'
        )

    return f"""<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<title>Sua reserva — {BRAND_NAME}</title>
</head>
<body style="margin:0;padding:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f6;padding:28px 0;">
  <tr><td align="center">
    <table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 8px 24px rgba(10,71,225,0.08);">
      <!-- Header -->
      <tr><td style="background:#026CDF;padding:28px 32px;color:#ffffff;">
        <div style="font-family:Arial,Helvetica,sans-serif;font-size:26px;font-weight:700;letter-spacing:0.3px;">{BRAND_NAME}</div>
        <div style="font-size:14px;opacity:0.92;margin-top:4px;">Sua reserva foi registrada</div>
      </td></tr>

      <!-- Greeting -->
      <tr><td style="padding:28px 32px 10px;">
        <p style="margin:0 0 10px;font-size:18px;font-weight:600;color:#1f2a44;">Ol&aacute;, {customer_name}!</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#4b5a7a;">
          Recebemos o seu pedido. Abaixo est&atilde;o os detalhes dos ingressos selecionados.
          <strong style="color:#1f2a44;">Esta reserva ainda n&atilde;o est&aacute; confirmada</strong> &mdash; para garantir o seu lugar, finalize o pagamento o quanto antes.
        </p>
      </td></tr>

      <!-- Reservation banner -->
      <tr><td style="padding:0 32px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF4E5;border:1px solid #F5C58C;border-radius:8px;">
          <tr><td style="padding:14px 18px;font-size:13px;color:#8A5A1E;line-height:1.5;">
            <strong>Aten&ccedil;&atilde;o:</strong> seus ingressos s&oacute; ser&atilde;o emitidos ap&oacute;s a confirma&ccedil;&atilde;o do pagamento.
            Enquanto o pagamento n&atilde;o for realizado, a disponibilidade e o valor dos ingressos podem mudar.
          </td></tr>
        </table>
      </td></tr>

      <!-- Order details -->
      <tr><td style="padding:24px 32px 6px;">
        <div style="font-size:12px;color:#8a96ad;text-transform:uppercase;letter-spacing:1px;">N&uacute;mero do pedido</div>
        <div style="font-size:18px;font-weight:700;color:#1f2a44;margin-top:4px;">#{order_number}</div>
      </td></tr>

      <tr><td style="padding:14px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid #026CDF;">
          <tr><td style="padding:14px 0 10px;">
            <div style="font-size:17px;font-weight:700;color:#026CDF;">{event_title}</div>
            <div style="font-size:13px;color:#4b5a7a;margin-top:2px;">{event_subtitle}</div>
          </td></tr>
          <tr><td style="padding:0 0 14px;border-bottom:1px solid #e5e9f1;">
            {items_summary_html}
          </td></tr>
        </table>
      </td></tr>

      <!-- Price breakdown -->
      <tr><td style="padding:16px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="padding:10px 0;color:#1f2a44;font-size:14px;">Ingressos ({qty})</td>
            <td style="padding:10px 0;color:#1f2a44;font-size:14px;text-align:right;">R$ {subtotal}</td>
          </tr>
          {service_row}
          {insurance_row}
          <tr>
            <td style="padding:14px 0 6px;border-top:1px solid #e5e9f1;color:#1f2a44;font-size:16px;font-weight:700;">Total</td>
            <td style="padding:14px 0 6px;border-top:1px solid #e5e9f1;color:#026CDF;font-size:18px;font-weight:700;text-align:right;">R$ {total}</td>
          </tr>
        </table>
      </td></tr>

      <!-- Address -->
      <tr><td style="padding:22px 32px 0;">
        <div style="font-size:12px;color:#8a96ad;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">Endere&ccedil;o de cobran&ccedil;a</div>
        <div style="font-size:13px;color:#1f2a44;line-height:1.55;">{billing_html}</div>
      </td></tr>

      <!-- Footer -->
      <tr><td style="padding:24px 32px 28px;background:#f6f8fc;border-top:1px solid #e5e9f1;">
        <p style="margin:0;font-size:12px;color:#8a96ad;line-height:1.6;">
          Este e-mail foi enviado por <strong>{BRAND_NAME}</strong> porque voc&ecirc; iniciou uma compra no nosso site.
          Em caso d&uacute;vidas, responda este e-mail.
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>"""


def _build_text(order: Dict[str, Any]) -> str:
    name = (order.get("customer_name") or "Cliente").strip()
    return (
        f"Olá, {name}!\n\n"
        f"Recebemos sua reserva #{order.get('order_number','')} ({order.get('event_title','')}).\n"
        f"Total: R$ {_money(order.get('total'))}.\n\n"
        "Esta reserva só será confirmada após o pagamento.\n"
    )


async def send_reservation_email(order: Dict[str, Any]) -> Optional[str]:
    """
    Sends the booking-confirmation email. Returns the Resend message id on
    success, or None if the email was skipped (no address). Raises RuntimeError
    on provider failures so the caller can log but never block the HTTP path.
    """
    await refresh_config()
    customer_email = (order.get("customer_email") or "").strip()
    if not customer_email:
        return None

    subject = f"Sua reserva #{order.get('order_number','')} — pagamento pendente"
    html_body = _build_html(order)
    text_body = _build_text(order)

    return await _send_via_emergent(to=customer_email, subject=subject, html_body=html_body, text_body=text_body)


def _build_reminder_html(order: Dict[str, Any], payment_url: str, auto: bool = False) -> str:
    customer_name = html.escape((order.get("customer_name") or "Cliente").strip())
    event_title = html.escape((order.get("event_title") or "").strip())
    event_subtitle = html.escape((order.get("event_subtitle") or "").strip())
    session_label = html.escape((order.get("session_label") or "").strip())
    sector_name = html.escape((order.get("sector_name") or "").strip())
    qty = int(order.get("qty") or 0)
    subtotal = _money(order.get("subtotal"))
    service_fee = _money(order.get("service_fee"))
    insurance_amount = _money(order.get("insurance_amount"))
    total = _money(order.get("total"))
    order_number = html.escape(str(order.get("order_number") or ""))

    event_line = event_title
    if event_subtitle:
        event_line = f"{event_title} &mdash; {event_subtitle}"

    # Clean per-day/per-ticket breakdown (same helper used by the confirmation
    # email) instead of one long concatenated session_label + sector_name line.
    items_summary_html = _build_order_items_summary_html(order)
    if not items_summary_html:
        detail_parts = []
        if session_label:
            detail_parts.append(session_label)
        if sector_name:
            detail_parts.append(sector_name)
        if qty:
            detail_parts.append(f"{qty} ingresso(s)")
        items_summary_html = f'<div style="font-size:13px;color:#4b5a7a;line-height:1.5;">{" &middot; ".join(detail_parts)}</div>'

    insurance_row = ""
    if (order.get("with_insurance") or 0) and float(order.get("insurance_amount") or 0) > 0:
        insurance_row = (
            '<tr><td style="padding:6px 0;color:#4b5a7a;font-size:13px;">Ingresso Seguro</td>'
            f'<td style="padding:6px 0;color:#4b5a7a;font-size:13px;text-align:right;">R$ {insurance_amount}</td></tr>'
        )
    service_row = ""
    if float(order.get("service_fee") or 0) > 0:
        service_row = (
            '<tr><td style="padding:6px 0;color:#4b5a7a;font-size:13px;">Taxa de servi&ccedil;o</td>'
            f'<td style="padding:6px 0;color:#4b5a7a;font-size:13px;text-align:right;">R$ {service_fee}</td></tr>'
        )

    auto_notice = ""
    if auto:
        auto_notice = (
            '<tr><td style="padding:12px 32px 0;">'
            '<div style="background:#fff7e0;border:1px solid #f5d98a;border-radius:8px;padding:12px 14px;'
            'font-size:14px;color:#7a5a00;line-height:1.5;">'
            '<strong>&#9888; Pagamento pendente:</strong> sua reserva expira em <strong>20 minutos</strong>. '
            'Finalize agora para n&atilde;o perder seus ingressos.'
            '</div></td></tr>'
        )

    return f"""<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Lembrete de pagamento</title></head>
<body style="margin:0;padding:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f6;padding:28px 0;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 8px 24px rgba(10,71,225,0.08);">
<tr><td style="background:#024DDF;padding:26px 32px;text-align:center;">
<h1 style="margin:0;font-size:21px;color:#fff;font-weight:700;">Lembrete de pagamento</h1>
<p style="margin:6px 0 0 0;color:#dbe7ff;font-size:13px;">{BRAND_NAME}</p>
</td></tr>
<tr><td style="padding:28px 32px 6px;">
<p style="margin:0 0 14px 0;font-size:16px;color:#1f2a44;">Ol&aacute;, <strong>{customer_name}</strong>!</p>
<p style="margin:0 0 4px 0;font-size:14px;color:#4b5a7a;line-height:1.55;">
Notamos que sua reserva <strong style="color:#1f2a44;">#{order_number}</strong> ainda est&aacute; com <strong style="color:#1f2a44;">pagamento pendente</strong>.
Para garantir seus ingressos, finalize o pagamento o quanto antes &mdash; vagas s&atilde;o limitadas.
</p>
</td></tr>
{auto_notice}
<tr><td style="padding:14px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid #026CDF;">
<tr><td style="padding:14px 0 10px;">
<div style="font-size:16px;font-weight:700;color:#026CDF;">{event_line}</div>
</td></tr>
<tr><td style="padding:0 0 12px;border-bottom:1px solid #e5e9f1;">
{items_summary_html}
</td></tr>
</table>
</td></tr>

<tr><td style="padding:10px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding:6px 0;color:#4b5a7a;font-size:13px;">Ingressos ({qty})</td>
<td style="padding:6px 0;color:#4b5a7a;font-size:13px;text-align:right;">R$ {subtotal}</td></tr>
{service_row}
{insurance_row}
<tr><td style="padding:12px 0 4px;border-top:1px solid #e5e9f1;color:#1f2a44;font-size:15px;font-weight:700;">Total</td>
<td style="padding:12px 0 4px;border-top:1px solid #e5e9f1;color:#026CDF;font-size:17px;font-weight:700;text-align:right;">R$ {total}</td></tr>
</table>
</td></tr>

<tr><td style="padding:24px 32px 6px;">
<p style="margin:0;font-size:14px;color:#4b5a7a;line-height:1.5;">
Clique no bot&atilde;o abaixo para abrir sua reserva e finalizar o pagamento em poucos cliques:
</p>
</td></tr>
<tr><td style="padding:8px 32px 6px;text-align:center;">
<a href="{payment_url}" style="display:inline-block;background:#024DDF;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 32px;border-radius:8px;font-size:15px;">Pagar agora</a>
</td></tr>
<tr><td style="padding:16px 32px 28px;">
<p style="margin:0;font-size:12px;color:#8a96ad;line-height:1.5;">
Caso j&aacute; tenha efetuado o pagamento, por favor desconsidere este e-mail. Este &eacute; um lembrete autom&aacute;tico.
</p>
</td></tr>
<tr><td style="padding:16px 32px 24px;text-align:center;background:#f6f8fc;border-top:1px solid #e5e9f1;">
<p style="margin:0;color:#8a96ad;font-size:12px;">&copy; {BRAND_NAME}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>"""


def _build_reminder_text(order: Dict[str, Any], payment_url: str, auto: bool = False) -> str:
    name = (order.get("customer_name") or "Cliente").strip()
    warn = "ATENÇÃO: seu pagamento está pendente e a reserva expira em 20 minutos.\n\n" if auto else ""
    return (
        f"Olá, {name}!\n\n{warn}"
        f"Sua reserva #{order.get('order_number','')} ({order.get('event_title','')}) "
        f"ainda está com pagamento pendente.\n"
        f"Total: R$ {_money(order.get('total'))}.\n\n"
        f"Para finalizar, acesse: {payment_url}\n\n"
        "Se já pagou, desconsidere este lembrete.\n"
    )


def _build_paid_reminder_html(order: Dict[str, Any], tickets_url: str) -> str:
    name = html.escape((order.get("customer_name") or "Cliente").strip())
    event_title = html.escape((order.get("event_title") or "").strip())
    order_number = html.escape(str(order.get("order_number") or ""))
    total = _money(order.get("total"))
    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Seus ingressos</title></head>
<body style="margin:0;padding:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f6;padding:28px 0;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:10px;overflow:hidden;">
<tr><td style="background:#024DDF;padding:26px 32px;text-align:center;">
<h1 style="margin:0;font-size:21px;color:#fff;font-weight:700;">Seus ingressos</h1>
<p style="margin:6px 0 0 0;color:#dbe7ff;font-size:13px;">{BRAND_NAME}</p></td></tr>
<tr><td style="padding:28px 32px 6px;">
<p style="margin:0 0 14px 0;font-size:16px;">Ol&aacute;, <strong>{name}</strong>!</p>
<p style="margin:0;font-size:14px;color:#4b5a7a;line-height:1.55;">O pagamento do pedido <strong style="color:#1f2a44;">#{order_number}</strong> ({event_title}) foi confirmado &mdash; total de R$ {total}. Seus ingressos est&atilde;o dispon&iacute;veis no bot&atilde;o abaixo.</p>
</td></tr>
<tr><td style="padding:22px 32px 6px;text-align:center;">
<a href="{tickets_url}" style="display:inline-block;background:#024DDF;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 32px;border-radius:8px;font-size:15px;">Ver meus ingressos</a>
</td></tr>
<tr><td style="padding:16px 32px 24px;text-align:center;background:#f6f8fc;border-top:1px solid #e5e9f1;">
<p style="margin:0;color:#8a96ad;font-size:12px;">&copy; {BRAND_NAME}</p></td></tr>
</table></td></tr></table></body></html>"""


async def send_payment_reminder_email(order: Dict[str, Any], auto: bool = False) -> Optional[str]:
    """
    Sends the payment-reminder email for a pending order. Returns the Resend
    message id on success, or None if the email was skipped (no address).
    Raises RuntimeError on provider failures so the caller can log.
    """
    await refresh_config()
    customer_email = (order.get("customer_email") or "").strip()
    if not customer_email:
        return None

    token = order.get("reservation_token")
    if not token:
        raise RuntimeError("reservation_token missing on order")

    if order.get("status") == "paid":
        tickets_url = f"{_public_base_url()}/api/reservations/{quote(token, safe='')}/tickets-view"
        subject = f"Seus ingressos do pedido #{order.get('order_number','')}"
        html_body = _build_paid_reminder_html(order, tickets_url)
        text_body = (
            f"Olá, {(order.get('customer_name') or 'Cliente').strip()}!\n\n"
            f"O pagamento do pedido #{order.get('order_number','')} foi confirmado. "
            f"Acesse seus ingressos: {tickets_url}\n"
        )
        return await _send_via_emergent(to=customer_email, subject=subject, html_body=html_body, text_body=text_body)

    payment_url = _build_payment_url(token)
    if auto:
        subject = f"Pagamento pendente: sua reserva #{order.get('order_number','')} expira em 20 minutos"
    else:
        subject = f"Lembrete: finalize o pagamento do pedido #{order.get('order_number','')}"
    html_body = _build_reminder_html(order, payment_url, auto=auto)
    text_body = _build_reminder_text(order, payment_url, auto=auto)

    return await _send_via_emergent(to=customer_email, subject=subject, html_body=html_body, text_body=text_body)


# ============================================================================
# TICKET / VOUCHER EMAIL — sent ~4 minutes after the buyer lands on /pix
# ============================================================================

import random
import string
from datetime import datetime, timezone, timedelta


RESPONSIBLE_SELLER = "DONAS ROCK INGRESSOS LTDA"
RESPONSIBLE_CNPJ = "42.789.521/0001-10"
PRODUCER_NAME = "Planeta Entretenimento LTDA"
PRODUCER_CNPJ = "11.942.138/0001-26"
AGE_RATING_LINE = "16 anos desacompanhados. 10 a 15 anos com os pais ou responsáveis."
AGE_RATING_LABEL = "16 ANOS"


def _random_locator() -> str:
    """Ex: '1316315 | 708638'."""
    a = random.randint(1000000, 9999999)
    b = random.randint(100000, 999999)
    return f"{a} | {b}"


def _random_ticket_code() -> str:
    """Opaque short code — 22 chars, mixed case + digits (nSa3GCIBROqmfc6gd8a0sE)."""
    alphabet = string.ascii_letters + string.digits
    return "".join(random.choice(alphabet) for _ in range(22))


def generate_ticket_codes(qty: int) -> list:
    """Generates one {locator, ticket_code} pair per ticket. The caller (server.py)
    persists these on the order so the "Imprimir ingressos" view renders the exact
    same codes/QR that were emailed, instead of regenerating new random ones."""
    return [{"locator": _random_locator(), "ticket_code": _random_ticket_code()} for _ in range(max(1, qty))]


def _qr_png_url(ticket_code: str) -> str:
    """Build an https URL (served by this app's own backend) for the QR PNG.
    The managed email proxy rejects data: URIs, so the QR must be a real
    https <img> src on our own domain (same-origin, satisfies G3)."""
    return f"{_public_base_url()}/api/qr/{quote(ticket_code, safe='')}.png"


def _fmt_date_pt(dt: datetime) -> str:
    months = [
        "janeiro", "fevereiro", "março", "abril", "maio", "junho",
        "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
    ]
    return f"{dt.day:02d} de {months[dt.month-1]} de {dt.year} às {dt.hour:02d}:{dt.minute:02d}"


def _parse_event_datetime(label: str) -> Optional[datetime]:
    """Try to extract a real datetime from a session/day label.
    Examples we support: '15/02/2027 às 20:00', '15/02/2027 20:00', '15/02/2027'.
    """
    import re
    s = (label or "").strip()
    if not s:
        return None
    m = re.search(r"(\d{1,2})[/\.-](\d{1,2})[/\.-](\d{2,4})(?:[^0-9]+(\d{1,2}):(\d{2}))?", s)
    if not m:
        return None
    day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if year < 100:
        year += 2000
    hh = int(m.group(4)) if m.group(4) else 20
    mm = int(m.group(5)) if m.group(5) else 0
    try:
        return datetime(year, month, day, hh, mm)
    except Exception:
        return None


def _cpf_from_billing(billing: Dict[str, Any]) -> str:
    cpf = (billing.get("cpf") or billing.get("document") or billing.get("fiscalId") or "").strip()
    return cpf or "—"


def _full_name_from_billing(billing: Dict[str, Any], fallback: str) -> str:
    full = (billing.get("fullName") or "").strip()
    if full:
        return full
    name = ((billing.get("firstName") or "") + " " + (billing.get("lastName") or "")).strip()
    return name or fallback or "—"


def _address_line(billing: Dict[str, Any]) -> str:
    parts = []
    street = (billing.get("street") or "").strip()
    number = (billing.get("number") or "").strip()
    if street or number:
        parts.append(f"{street}, {number}".strip(", "))
    neighborhood = (billing.get("neighborhood") or "").strip()
    city = (billing.get("city") or "").strip()
    state = (billing.get("province") or billing.get("state") or "").strip()
    cep = (billing.get("zipcode") or billing.get("cep") or "").strip()
    local = []
    if neighborhood:
        local.append(neighborhood)
    if city and state:
        local.append(f"{city} - {state}")
    elif city:
        local.append(city)
    elif state:
        local.append(state)
    if cep:
        local.append(cep)
    if local:
        parts.append(", ".join(local))
    return " · ".join(parts) or "—"


def _build_ticket_card_html(
    *,
    index: int,
    total: int,
    event_title: str,
    event_datetime_str: str,
    doors_str: str,
    venue_name: str,
    address_line: str,
    sector: str,
    ticket_type: str,
    buyer_name: str,
    buyer_cpf: str,
    holder_name: str,
    holder_cpf: str,
    unit_price_str: str,
    service_fee_str: str,
    purchase_date_str: str,
    locator: str,
    ticket_code: str,
    qr_data_uri: str,
    poster_url: str,
    qr_src: Optional[str] = None,
) -> str:
    """Render ONE ticket card as inline HTML table, Ticketmaster-style.
    `qr_src` wins when provided (e.g. 'cid:qr_0' for an attached PNG). Falls
    back to `qr_data_uri` for callers that still embed the QR as a data URI.
    The QR sits front-and-center next to the event details (no reserved
    poster column — most events don't have an absolute poster URL to show)."""
    src = qr_src or qr_data_uri
    qr_img = (
        f'<img src="{html.escape(src) if qr_src else src}" alt="QR Code" width="150" height="150" '
        f'style="display:block;width:150px;height:150px;border:1px solid #e5e9f1;background:#fff;">'
        if src else
        '<div style="width:150px;height:150px;background:#f2f4f8;border:1px solid #e5e9f1;"></div>'
    )

    return f"""
<table role="presentation" width="720" cellpadding="0" cellspacing="0" border="0"
  style="max-width:720px;width:100%;background:#ffffff;border:1px solid #e5e9f1;border-radius:8px;overflow:hidden;margin:0 auto 22px;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
  <!-- Logo bar -->
  <tr><td style="padding:18px 22px 6px;" valign="top">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="font-size:26px;font-weight:900;color:#0a47e1;letter-spacing:-0.5px;font-family:Arial,Helvetica,sans-serif;">
          {html.escape(_from_name())}
        </td>
        <td align="right" style="font-size:12px;color:#8a96ad;">{index}/{total}</td>
      </tr>
    </table>
  </td></tr>

  <!-- Main row: QR + event info, side by side -->
  <tr><td style="padding:10px 22px 16px;" valign="top">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td width="170" align="center" valign="top" style="width:170px;padding-right:20px;">
          {qr_img}
          <div style="font-family:'Courier New',monospace;font-size:12px;color:#1f2a44;margin-top:8px;word-break:break-all;">{html.escape(ticket_code)}</div>
          <div style="font-size:11px;color:#5a6480;margin-top:10px;font-weight:700;">Localizador da venda:</div>
          <div style="font-size:13px;color:#1f2a44;font-weight:700;margin-top:2px;">{html.escape(locator)}</div>
          <div style="font-size:10px;color:#8a96ad;margin-top:6px;">Ingresso válido como documento fiscal</div>
        </td>
        <td valign="top" style="font-size:14px;color:#1f2a44;line-height:1.45;border-left:1px solid #e5e9f1;padding-left:20px;">
          <div style="font-size:19px;font-weight:800;color:#1f2a44;margin:0 0 4px;">{html.escape(event_title)}</div>
          <div style="font-size:14px;color:#1f2a44;margin:0 0 10px;">{html.escape(event_datetime_str)}</div>
          <div style="font-size:12px;color:#5a6480;margin:0 0 2px;font-weight:700;">Local:</div>
          <div style="font-size:12px;color:#1f2a44;margin:0 0 12px;">{html.escape(venue_name)}<br>{html.escape(address_line)}</div>
          <div style="font-size:12px;color:#5a6480;font-weight:700;">Setor:</div>
          <div style="font-size:14px;color:#1f2a44;margin:0 0 10px;">{html.escape(sector)}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="font-size:12px;color:#5a6480;font-weight:700;padding-right:12px;">Tipo de ingresso:</td>
              <td style="font-size:12px;color:#5a6480;font-weight:700;">Horário de abertura:</td>
            </tr>
            <tr>
              <td style="font-size:14px;color:#1f2a44;padding-top:2px;padding-right:12px;">{html.escape(ticket_type)}</td>
              <td style="font-size:14px;color:#1f2a44;padding-top:2px;">{html.escape(doors_str)}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </td></tr>

  <!-- Buyer / holder / sale / producer info, full width now that QR moved up -->
  <tr><td style="padding:14px 22px;border-top:1px solid #e5e9f1;background:#fafbfd;" valign="top">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="padding:0 10px 12px 0;width:25%;" valign="top">
          <div style="font-size:12px;color:#5a6480;font-weight:700;">Dados do Comprador:</div>
          <div style="font-size:13px;color:#1f2a44;">{html.escape(buyer_name)}</div>
          <div style="font-size:13px;color:#1f2a44;">{html.escape(buyer_cpf)}</div>
        </td>
        <td style="padding:0 10px 12px 0;width:25%;" valign="top">
          <div style="font-size:12px;color:#5a6480;font-weight:700;">Valor do ingresso:</div>
          <div style="font-size:13px;color:#1f2a44;">R$ {unit_price_str}</div>
          <div style="font-size:12px;color:#5a6480;font-weight:700;margin-top:8px;">Taxa de conveniência:</div>
          <div style="font-size:13px;color:#1f2a44;">R$ {service_fee_str}</div>
        </td>
        <td style="padding:0 10px 12px 0;width:25%;" valign="top">
          <div style="font-size:12px;color:#5a6480;font-weight:700;">Dados do Portador:</div>
          <div style="font-size:13px;color:#1f2a44;">{html.escape(holder_name)}</div>
          <div style="font-size:13px;color:#1f2a44;">{html.escape(holder_cpf)}</div>
        </td>
        <td style="padding:0 0 12px 0;width:25%;" valign="top">
          <div style="font-size:12px;color:#5a6480;font-weight:700;">Dados da venda:</div>
          <div style="font-size:13px;color:#1f2a44;"><b>Canal:</b> Site</div>
          <div style="font-size:13px;color:#1f2a44;"><b>Data da compra:</b> {html.escape(purchase_date_str)}</div>
        </td>
      </tr>
      <tr>
        <td colspan="4" style="padding-top:10px;border-top:1px solid #e5e9f1;" valign="top">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="padding-right:18px;" valign="top" width="50%">
                <div style="font-size:12px;color:#5a6480;font-weight:700;">Responsável pela venda:</div>
                <div style="font-size:11px;color:#1f2a44;"><b>Nome:</b> {RESPONSIBLE_SELLER}</div>
                <div style="font-size:11px;color:#1f2a44;"><b>CNPJ:</b> {RESPONSIBLE_CNPJ}</div>
              </td>
              <td valign="top" width="50%">
                <div style="font-size:12px;color:#5a6480;font-weight:700;">Informações do produtor:</div>
                <div style="font-size:11px;color:#1f2a44;"><b>Nome:</b> {PRODUCER_NAME}</div>
                <div style="font-size:11px;color:#1f2a44;"><b>CNPJ:</b> {PRODUCER_CNPJ}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </td></tr>

  <!-- Age rating strip -->
  <tr><td style="padding:12px 22px 18px;border-top:1px solid #e5e9f1;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td width="48" valign="middle" style="width:48px;padding-right:12px;">
          <div style="width:40px;height:40px;background:#17a4e0;color:#fff;font-weight:900;font-size:14px;text-align:center;line-height:40px;border-radius:4px;">16</div>
        </td>
        <td valign="middle" style="font-size:12px;color:#1f2a44;line-height:1.5;">
          <div style="font-weight:700;">{AGE_RATING_LABEL}</div>
          <div>{AGE_RATING_LINE}</div>
        </td>
      </tr>
    </table>
  </td></tr>
</table>
"""


def _build_tickets_html(order: Dict[str, Any]) -> tuple:
    """Build the ticket email HTML plus the list of QR attachments (one per
    ticket). Each attachment is `{filename, content, content_id}` where
    `content` is a raw base64 PNG. The HTML references them via `cid:qr_{i}`,
    which Gmail/Outlook/Apple Mail render inline from the attached parts."""
    customer_name = (order.get("customer_name") or "").strip() or "Cliente"
    event_title = (order.get("event_title") or "").strip() or "Evento"
    qty = max(1, int(order.get("qty") or 1))
    sector = (order.get("sector_name") or "CAMAROTE").strip() or "CAMAROTE"
    session_label = (order.get("session_label") or "").strip()
    venue = (order.get("venue") or "").strip() or "—"
    poster = (order.get("poster") or "").strip()

    # Event datetime + doors (1h before) — order-level fallback for tickets
    # whose own item has no parseable date.
    order_evt_dt = _parse_event_datetime(session_label)
    if order_evt_dt:
        order_event_datetime_str = _fmt_date_pt(order_evt_dt)
        order_doors_str = f"{(order_evt_dt - timedelta(hours=1)).hour:02d}:{(order_evt_dt - timedelta(hours=1)).minute:02d}"
    else:
        order_event_datetime_str = session_label or "—"
        order_doors_str = "—"

    billing = order.get("billing") or {}
    buyer_name = _full_name_from_billing(billing, customer_name).upper() or customer_name.upper()
    buyer_cpf = _cpf_from_billing(billing)
    address_line = _address_line(billing)
    # For MVP, holder = buyer. Could be split later if the UI collects per-ticket holders.
    holder_name = buyer_name
    holder_cpf = buyer_cpf

    subtotal = float(order.get("subtotal") or 0)
    service_fee = float(order.get("service_fee") or 0)
    unit_price = subtotal / qty if qty else subtotal
    unit_fee = service_fee / qty if qty else service_fee

    # Per-ticket breakdown (each lot/sector can have its own price and date,
    # and — when a single purchase mixes tickets from several camarotes —
    # its own venue/poster too) — falls back to the order-level venue/
    # poster/date for older orders created before `items` captured those
    # per item.
    flat_tickets = []
    for it in (order.get("items") or []):
        it_qty = int(it.get("qty") or 0)
        it_unit = float(it.get("unit") or 0)
        it_fee = float(it.get("fee") or 0)
        label = " - ".join(x for x in [it.get("sector") or "", it.get("ticket") or ""] if x) or sector
        it_venue = (it.get("venue") or "").strip() or venue
        it_poster = (it.get("poster") or "").strip() or poster
        it_evt_dt = _parse_event_datetime(it.get("day") or "")
        if it_evt_dt:
            it_datetime_str = _fmt_date_pt(it_evt_dt)
            it_doors_str = f"{(it_evt_dt - timedelta(hours=1)).hour:02d}:{(it_evt_dt - timedelta(hours=1)).minute:02d}"
        else:
            it_datetime_str = order_event_datetime_str
            it_doors_str = order_doors_str
        flat_tickets.extend(
            {
                "unit": it_unit,
                "fee": it_fee,
                "sector_label": label,
                "venue_label": it_venue,
                "poster_label": it_poster,
                "datetime_str": it_datetime_str,
                "doors_str": it_doors_str,
            }
            for _ in range(max(it_qty, 0))
        )
    if len(flat_tickets) != qty:
        flat_tickets = [
            {
                "unit": unit_price,
                "fee": unit_fee,
                "sector_label": sector,
                "venue_label": venue,
                "poster_label": poster,
                "datetime_str": order_event_datetime_str,
                "doors_str": order_doors_str,
            }
            for _ in range(qty)
        ]

    created_iso = order.get("created_at") or datetime.now(timezone.utc).isoformat()
    try:
        created_dt = datetime.fromisoformat(created_iso.replace("Z", "+00:00"))
    except Exception:
        created_dt = datetime.now(timezone.utc)
    purchase_date_str = created_dt.strftime("%d/%m/%Y")

    cards_html = []
    stored_codes = order.get("_ticket_codes") or order.get("ticket_codes") or []
    use_stored = isinstance(stored_codes, list) and len(stored_codes) == qty
    for i in range(1, qty + 1):
        ticket_info = flat_tickets[i - 1]
        if use_stored:
            locator = stored_codes[i - 1].get("locator") or _random_locator()
            ticket_code = stored_codes[i - 1].get("ticket_code") or _random_ticket_code()
        else:
            locator = _random_locator()
            ticket_code = _random_ticket_code()
        qr_data_uri = _qr_png_url(ticket_code)
        ticket_poster = ticket_info["poster_label"]
        ticket_poster_url = ticket_poster if ticket_poster.startswith("http") else ""
        cards_html.append(_build_ticket_card_html(
            index=i, total=qty,
            event_title=event_title,
            event_datetime_str=ticket_info["datetime_str"],
            doors_str=ticket_info["doors_str"],
            venue_name=ticket_info["venue_label"],
            address_line=address_line,
            sector=ticket_info["sector_label"],
            ticket_type="Solidário",
            buyer_name=buyer_name,
            buyer_cpf=buyer_cpf,
            holder_name=holder_name,
            holder_cpf=holder_cpf,
            unit_price_str=_money(ticket_info["unit"]),
            service_fee_str=_money(ticket_info["fee"]),
            purchase_date_str=purchase_date_str,
            locator=locator,
            ticket_code=ticket_code,
            qr_data_uri=qr_data_uri,
            poster_url=ticket_poster_url,
        ))

    info_block = f"""
<table role="presentation" width="720" cellpadding="0" cellspacing="0" border="0"
  style="max-width:720px;width:100%;margin:0 auto 24px;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
  <tr><td style="padding:10px 22px;">
    <div style="font-size:16px;font-weight:800;color:#1f2a44;margin:0 0 10px;">Informações importantes</div>
    <div style="font-size:12px;color:#4b5a7a;line-height:1.55;">
      A não utilização do bilhete não dá direito à troca ou reembolso.<br>
      Classificação etária indicativa: 16 Anos.<br>
      Ao comparecer ao evento, você autoriza e cede o uso gratuito de sua imagem, nome e voz, sem limitação, sem que caracterize uso indevido de imagem e sem que deste uso decorra qualquer ônus e/ou indenização.<br>
      Caso esse evento requeira alvarás específicos, consulte as atualizações de expedição com a organização do evento.<br>
      O uso abusivo de álcool é prejudicial à saúde e o consumo de drogas é crime.<br>
      Ao adquirir esse ingresso, você está concordando com os Termos de Uso e Política de Privacidade, dispostos no ato da transferência.
    </div>
  </td></tr>
</table>
"""

    greeting = f"""
<table role="presentation" width="720" cellpadding="0" cellspacing="0" border="0"
  style="max-width:720px;width:100%;margin:0 auto 18px;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
  <tr><td style="padding:20px 22px 4px;">
    <div style="font-size:22px;font-weight:800;color:#0a47e1;margin:0 0 6px;">Pagamento confirmado!</div>
    <div style="font-size:14px;color:#4b5a7a;line-height:1.55;">
      Olá, <b>{html.escape(customer_name)}</b>! Aqui {'estão seus ingressos' if qty > 1 else 'está seu ingresso'} para <b>{html.escape(event_title)}</b>.<br>
      Apresente o QR Code na entrada do evento. Guarde este e-mail — ele vale como seu ingresso digital.
    </div>
  </td></tr>
</table>
"""

    html_doc = f"""<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Seus ingressos — {BRAND_NAME}</title></head>
<body style="margin:0;padding:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2a44;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f6;padding:24px 0;">
  <tr><td align="center">
    {greeting}
    {''.join(cards_html)}
    {info_block}
  </td></tr>
</table>
</body></html>"""
    return html_doc


def _build_tickets_text(order: Dict[str, Any]) -> str:
    qty = int(order.get("qty") or 1)
    name = (order.get("customer_name") or "Cliente").strip()
    evt = (order.get("event_title") or "").strip()
    return (
        f"Olá, {name}!\n\n"
        f"Pagamento confirmado para {evt}. Em anexo, {qty} ingresso(s) com QR Code.\n"
        f"Apresente o QR Code na entrada do evento.\n\n"
        f"Qualquer dúvida, responda este e-mail.\n— {BRAND_NAME}"
    )


async def send_ticket_email(order: Dict[str, Any]) -> Optional[str]:
    """Sends the ticket/voucher email with one card per purchased ticket.
    Returns the provider message id, or None if skipped."""
    await refresh_config()
    customer_email = (order.get("customer_email") or "").strip()
    if not customer_email:
        return None

    subject = f"Seus ingressos — {order.get('event_title','') or BRAND_NAME} (#{order.get('order_number','')})"
    html_body = _build_tickets_html(order)
    text_body = _build_tickets_text(order)

    return await _send_via_emergent(to=customer_email, subject=subject, html_body=html_body, text_body=text_body)
