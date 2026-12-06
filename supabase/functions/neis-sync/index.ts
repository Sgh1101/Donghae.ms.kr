/**
 * NEIS 학사일정·주간 급식·시간표를 학교 표에 넣는다.
 *
 * 비밀은 함수 환경변수만 읽는다.
 *   NEIS_API_KEY, NEIS_SYNC_SECRET(선택), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * 학교 코드가 비어 있으면 NEIS_OFFICE_CODE · NEIS_SCHOOL_CODE 로만 보완한다.
 * 요청 본문의 키는 무시한다. 앱 번들에 키를 넣지 않는다.
 *
 * 호출
 *   - 교장·교감 JWT (POST { from, to })
 *   - 또는 service_role JWT + x-neis-sync-secret (대시보드 예약)
 * 키가 없으면 표를 비우지 않고 한국어 오류만 돌려준다.
 */

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const NEIS_BASE = 'https://open.neis.go.kr/hub';
const PAGE_SIZE = 200;
const MAX_PAGES = 5;
const MAX_DAYS = 62;
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-neis-sync-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface SchoolRow {
  id: string;
  office_code: string | null;
  school_code: string | null;
}

interface ClassRow {
  grade: number;
  class_no: number;
  academic_year: number;
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

function todayKst(): string {
  const shifted = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function defaultRange(): { from: string; to: string } {
  const today = todayKst();
  const [year, month] = today.split('-').map(Number);
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const end = new Date(Date.UTC(year, month + 1, 0));
  return { from, to: end.toISOString().slice(0, 10) };
}

function dayCount(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

function compact(iso: string): string {
  return iso.replace(/-/g, '');
}

function expand(value: string): string {
  if (!/^\d{8}$/.test(value)) return value;
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value).trim();
}

function weekdayOf(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split('-').map(Number);
  const index = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const name = WEEKDAYS[index];
  return name === 'sun' || name === 'sat' ? null : name;
}

function eventKind(title: string): string {
  if (/고사|시험|평가/.test(title)) return '시험';
  if (/방학|개학|졸업|입학/.test(title)) return '방학';
  if (/휴업|공휴일|재량|단축/.test(title)) return '기타';
  return '행사';
}

function decodeJwt(token: string): { role?: string; sub?: string } {
  const part = token.split('.')[1] ?? '';
  const padded = part.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded + '='.repeat((4 - (padded.length % 4)) % 4);
  const bytes = atob(pad);
  return JSON.parse(bytes) as { role?: string; sub?: string };
}

function bearer(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('서버 연결 정보가 없어요.');
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 180);
    throw new Error(`표를 고치지 못했어요. (${response.status} ${detail})`);
  }
  return response;
}

async function neisRows(service: string, params: Record<string, string>): Promise<Record<string, unknown>[]> {
  const key = Deno.env.get('NEIS_API_KEY');
  if (!key) throw new Error('서버에 NEIS 인증키가 아직 없어요. 샘플 식단을 유지합니다.');
  const rows: Record<string, unknown>[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const query = new URLSearchParams({
      KEY: key,
      Type: 'json',
      pIndex: String(page),
      pSize: String(PAGE_SIZE),
      ...params,
    });
    const response = await fetch(`${NEIS_BASE}/${service}?${query.toString()}`);
    if (!response.ok) throw new Error(`NEIS HTTP ${response.status}`);
    const payload = (await response.json()) as Record<string, unknown>;
    const result = payload.RESULT as { CODE?: string; MESSAGE?: string } | undefined;
    if (result?.CODE) {
      if (result.CODE === 'INFO-200') return rows;
      throw new Error(`NEIS ${result.CODE} ${result.MESSAGE ?? ''}`.trim());
    }
    const block = payload[service];
    const pageRows: Record<string, unknown>[] = [];
    if (Array.isArray(block)) {
      for (const item of block) {
        if (item && typeof item === 'object' && Array.isArray((item as { row?: unknown }).row)) {
          pageRows.push(...((item as { row: Record<string, unknown>[] }).row));
        }
      }
    }
    rows.push(...pageRows);
    if (pageRows.length < PAGE_SIZE) break;
  }
  return rows;
}

async function callerSchool(request: Request): Promise<{ mode: 'admin' | 'cron'; schoolId: string | null }> {
  const token = bearer(request);
  if (!token) throw new Error('로그인이 필요해요.');
  const claims = decodeJwt(token);
  if (claims.role === 'service_role') {
    const secret = Deno.env.get('NEIS_SYNC_SECRET') ?? '';
    const given = request.headers.get('x-neis-sync-secret') ?? '';
    if (secret.length < 16 || given !== secret) throw new Error('예약 호출 암호가 맞지 않아요.');
    return { mode: 'cron', schoolId: null };
  }
  if (!claims.sub) throw new Error('로그인 정보를 읽지 못했어요.');
  const response = await rest(
    `profiles?id=eq.${claims.sub}&select=role,status,school_id`,
  );
  const profiles = (await response.json()) as { role: string; status: string; school_id: string | null }[];
  const profile = profiles[0];
  if (!profile || profile.status !== 'approved' || !profile.school_id) {
    throw new Error('승인된 학교 소속이 있어야 가져올 수 있어요.');
  }
  if (profile.role !== 'principal' && profile.role !== 'vice_principal') {
    throw new Error('나이스 동기화는 교장·교감만 할 수 있어요.');
  }
  return { mode: 'admin', schoolId: profile.school_id };
}

function codesOf(school: SchoolRow): { office: string; schoolCode: string } {
  const office = school.office_code || Deno.env.get('NEIS_OFFICE_CODE') || '';
  const schoolCode = school.school_code || Deno.env.get('NEIS_SCHOOL_CODE') || '';
  if (!office || !schoolCode) {
    throw new Error('학교의 교육청 코드·학교 코드가 비어 있어요. 키를 앱에 넣지 말고 서버 환경변수로 채워 주세요.');
  }
  return { office, schoolCode };
}

async function syncOne(school: SchoolRow, from: string, to: string): Promise<string> {
  const { office, schoolCode } = codesOf(school);
  const common = { ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: schoolCode };
  const mealRows = await neisRows('mealServiceDietInfo', {
    ...common,
    MLSV_FROM_YMD: compact(from),
    MLSV_TO_YMD: compact(to),
  });
  const eventRows = await neisRows('SchoolSchedule', {
    ...common,
    AA_FROM_YMD: compact(from),
    AA_TO_YMD: compact(to),
  });
  const classResponse = await rest(
    `classes?school_id=eq.${school.id}&select=grade,class_no,academic_year`,
  );
  const classes = (await classResponse.json()) as ClassRow[];
  const year = classes.reduce((max, row) => Math.max(max, row.academic_year), 0);
  const current = classes.filter((row) => row.academic_year === year);
  const seenClass = new Set<string>();
  const slots: Record<string, unknown>[] = [];
  for (const item of current) {
    const key = `${item.grade}-${item.class_no}`;
    if (seenClass.has(key)) continue;
    seenClass.add(key);
    const rows = await neisRows('misTimetable', {
      ...common,
      AY: from.slice(0, 4),
      TI_FROM_YMD: compact(from),
      TI_TO_YMD: compact(to),
      GRADE: String(item.grade),
      CLASS_NM: String(item.class_no),
    });
    const byCell = new Map<string, { date: string; subject: string; room: string }>();
    for (const row of rows) {
      const iso = expand(text(row.ALL_TI_YMD));
      const weekday = weekdayOf(iso);
      const period = Number(row.PERIO);
      const subject = text(row.ITRT_CNTNT);
      if (!weekday || !Number.isFinite(period) || period < 1 || period > 12 || !subject) continue;
      const cell = `${weekday}-${period}`;
      const previous = byCell.get(cell);
      if (previous && previous.date > iso) continue;
      byCell.set(cell, { date: iso, subject, room: text(row.CLRM_NM) });
    }
    for (const [cell, value] of byCell) {
      const [weekday, period] = cell.split('-');
      slots.push({
        school_id: school.id,
        grade: item.grade,
        class_no: item.class_no,
        weekday,
        period: Number(period),
        subject: value.subject,
        room: value.room || null,
      });
    }
  }

  const meals = mealRows.flatMap((row) => {
    const served = expand(text(row.MLSV_YMD));
    const lines = text(row.DDISH_NM)
      .split(/<br\s*\/?>/i)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(served) || lines.length === 0) return [];
    return [{
      school_id: school.id,
      served_on: served,
      meal_type: text(row.MMEAL_SC_NM) || '중식',
      lines,
      calorie: text(row.CAL_INFO),
      note: text(row.ORPLC_INFO) || null,
    }];
  });

  const usedKeys = new Set<string>();
  const events = eventRows.flatMap((row) => {
    const date = expand(text(row.AA_YMD));
    const title = text(row.EVENT_NM);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return [];
    let externalKey = `neis:${date}:${title}`.slice(0, 180);
    let copy = 2;
    while (usedKeys.has(externalKey)) {
      externalKey = `neis:${date}:${copy}:${title}`.slice(0, 180);
      copy += 1;
    }
    usedKeys.add(externalKey);
    return [{
      school_id: school.id,
      title: title.slice(0, 200),
      starts_on: date,
      kind: eventKind(title),
      source: 'neis',
      external_key: externalKey,
    }];
  });

  const mealByKey = new Map<string, (typeof meals)[number]>();
  for (const meal of meals) mealByKey.set(`${meal.served_on}:${meal.meal_type}`, meal);
  const uniqueMeals = Array.from(mealByKey.values());
  await rest(`neis_meals?school_id=eq.${school.id}&served_on=gte.${from}&served_on=lte.${to}`, { method: 'DELETE' });
  if (uniqueMeals.length > 0) await rest('neis_meals', { method: 'POST', body: JSON.stringify(uniqueMeals) });
  await rest(
    `school_events?school_id=eq.${school.id}&source=eq.neis&starts_on=gte.${from}&starts_on=lte.${to}`,
    { method: 'DELETE' },
  );
  if (events.length > 0) await rest('school_events', { method: 'POST', body: JSON.stringify(events) });
  if (current.length > 0) {
    await rest(`neis_timetable_slots?school_id=eq.${school.id}`, { method: 'DELETE' });
    if (slots.length > 0) await rest('neis_timetable_slots', { method: 'POST', body: JSON.stringify(slots) });
  }
  await rest('neis_sync_state?on_conflict=school_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({
      school_id: school.id,
      meals_from: from,
      meals_to: to,
      timetable_from: from,
      timetable_to: to,
      events_from: from,
      events_to: to,
      synced_at: new Date().toISOString(),
    }),
  });

  const timetableNote = current.length > 0 ? `시간표 ${slots.length}칸` : '반은 없어 시간표는 그대로';
  return `나이스에서 가져왔어요. 급식 ${uniqueMeals.length}건, 학사일정 ${events.length}건, ${timetableNote}.`;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json(405, { ok: false, message: 'POST만 받아요.' });
  try {
    const caller = await callerSchool(request);
    const body = (await request.json().catch(() => ({}))) as { from?: string; to?: string };
    const range = body.from && body.to ? { from: body.from, to: body.to } : defaultRange();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(range.from) || !/^\d{4}-\d{2}-\d{2}$/.test(range.to)) {
      return json(400, { ok: false, message: '날짜는 YYYY-MM-DD 여야 해요.' });
    }
    if (range.from > range.to || dayCount(range.from, range.to) > MAX_DAYS) {
      return json(400, { ok: false, message: `한 번에 ${MAX_DAYS}일까지만 가져와요.` });
    }
    const filter = caller.schoolId ? `id=eq.${caller.schoolId}&` : '';
    const schoolsResponse = await rest(`schools?${filter}select=id,office_code,school_code`);
    const schools = (await schoolsResponse.json()) as SchoolRow[];
    if (schools.length === 0) return json(404, { ok: false, message: '학교를 찾지 못했어요.' });
    const messages: string[] = [];
    for (const school of schools) {
      try {
        messages.push(await syncOne(school, range.from, range.to));
      } catch (error) {
        const message = error instanceof Error ? error.message : '가져오지 못했어요.';
        if (caller.mode === 'admin') return json(502, { ok: false, message });
        messages.push(message);
      }
    }
    return json(200, { ok: true, message: messages.join(' ') });
  } catch (error) {
    const message = error instanceof Error ? error.message : '가져오지 못했어요.';
    const status = /로그인|교감|암호/.test(message) ? 403 : 500;
    return json(status, { ok: false, message });
  }
});
