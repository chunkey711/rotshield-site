import { NextResponse } from 'next/server';
import { isUnder16 } from '@/lib/consent';
import { adsAllowedFor, clientContext, isForeignOrigin } from '@/lib/server/request';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

// Согласие, данное или отозванное после шага email (#65): ads_allowed в лиде решает,
// уйдут ли триал и оплаты в Meta через недели. Отзыв стирает и всё, что для этого
// хранилось: IP, user agent, fbc, fbp.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TRACKING_CHARS = 500;

export async function POST(request) {
  if (isForeignOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  let body;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (!UUID_PATTERN.test(body?.lead_id ?? '')) return NextResponse.json({ error: 'invalid_lead' }, { status: 400 });

  const db = supabaseAdmin();
  const { data: lead, error } = await db.from('leads').select('id, answers, ads_allowed').eq('id', body.lead_id).maybeSingle();
  if (error) {
    console.error('lead consent: lookup failed', error);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
  if (!lead) return NextResponse.json({ ok: true });

  // Включаем только по явному 'granted': иначе лид, отказавшийся в EU, включила бы
  // смена страны (VPN, роуминг). Выключаем по 'denied' или по отсутствию выбора
  // там, где согласие нужно.
  const allowed =
    body.consent === 'granted'
      ? adsAllowedFor(request, 'granted') && !isUnder16(lead.answers)
      : lead.ads_allowed && adsAllowedFor(request, body.consent ?? null);
  if (allowed === lead.ads_allowed) return NextResponse.json({ ok: true });

  const { ip, userAgent } = clientContext(request);
  const patch = allowed
    ? { ads_allowed: true, client_ip: ip, client_user_agent: userAgent, fbc: tracking(body.fbc), fbp: tracking(body.fbp) }
    : { ads_allowed: false, client_ip: null, client_user_agent: null, fbc: null, fbp: null };
  const { error: updateError } = await db.from('leads').update(patch).eq('id', lead.id);
  if (updateError) {
    console.error('lead consent: update failed', updateError);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

function tracking(value) {
  return typeof value === 'string' && value.length <= MAX_TRACKING_CHARS ? value : null;
}
