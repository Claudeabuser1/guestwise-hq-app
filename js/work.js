// Work-timer arithmetic for the Hormozi page. Pure functions, local time (the phone's clock).
export const dayKey = (d) => new Date(d).toLocaleDateString('sv-SE'); // YYYY-MM-DD

const nextMidnight = (t) => { const d = new Date(t); d.setHours(24, 0, 0, 0); return d.getTime(); };

// Minutes per day (and per type on that day). A session that runs past midnight is split between the two days.
export function tally(sessions, now = Date.now()) {
  const days = new Map();
  for (const s of sessions) {
    let a = Date.parse(s.started_at);
    const b = s.ended_at ? Date.parse(s.ended_at) : now;
    while (a < b) {
      const end = Math.min(b, nextMidnight(a));
      const k = dayKey(a);
      const day = days.get(k) ?? { minutes: 0, byType: new Map() };
      const m = (end - a) / 60e3;
      day.minutes += m;
      day.byType.set(s.type_id ?? null, (day.byType.get(s.type_id ?? null) ?? 0) + m);
      days.set(k, day);
      a = end;
    }
  }
  return days;
}

// The challenge as a list of days: number, date, minutes worked, share of the goal, and past / today / future.
export function challengeDays(ch, days, now = Date.now()) {
  const today = dayKey(now);
  const [y, m, d] = ch.start_date.split('-').map(Number);
  return Array.from({ length: ch.days }, (_, i) => {
    const key = dayKey(new Date(y, m - 1, d + i, 12));
    const minutes = days.get(key)?.minutes ?? 0;
    return { n: i + 1, key, minutes, pct: Math.min(1, minutes / ch.goal_minutes), when: key < today ? 'past' : key === today ? 'today' : 'future' };
  });
}

export const hm = (min) => { const t = Math.floor(min); return `${Math.floor(t / 60)} h ${t % 60} m`; };
export const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [s / 3600, (s % 3600) / 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':'); };
// a forgotten block of work, logged afterwards: it ends now (or where the running timer began) and never reaches back past midnight
export function backfill(minutes, sessions, now = Date.now()) {
  const r = sessions.find((x) => !x.ended_at);
  const end = r ? Math.min(now, Date.parse(r.started_at)) : now;
  const midnight = new Date(end).setHours(0, 0, 0, 0);
  return { started_at: new Date(Math.max(midnight, end - minutes * 60e3)).toISOString(), ended_at: new Date(end).toISOString() };
}
