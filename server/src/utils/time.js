const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const TS_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Parse and strictly validate an ISO timestamp string (e.g. YYYY-MM-DDTHH:MM:SS+06:00).
 * Returns { epochMs, dhakaDateStr, dhakaHour, dhakaHourKey } or null if invalid.
 */
function parseTimestamp(ts) {
  if (typeof ts !== 'string') return null;
  const match = TS_REGEX.exec(ts);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const tz = match[7];

  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  let offsetMs = 0;
  if (tz !== 'Z') {
    const sign = tz[0] === '+' ? 1 : -1;
    const tzHours = Number(tz.slice(1, 3));
    const tzMins = Number(tz.slice(4, 6));
    if (tzHours > 23 || tzMins > 59) return null;
    offsetMs = sign * (tzHours * 60 + tzMins) * 60 * 1000;
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - offsetMs;
  const dhakaMs = utcMs + DHAKA_OFFSET_MS;
  const dhakaDt = new Date(dhakaMs);

  const dYear = dhakaDt.getUTCFullYear();
  const dMonth = String(dhakaDt.getUTCMonth() + 1).padStart(2, '0');
  const dDay = String(dhakaDt.getUTCDate()).padStart(2, '0');
  const dHour = dhakaDt.getUTCHours();
  const dHourStr = String(dHour).padStart(2, '0');

  return {
    epochMs: utcMs,
    dhakaDateStr: `${dYear}-${dMonth}-${dDay}`,
    dhakaDayIndex: Math.floor(Date.UTC(dYear, dhakaDt.getUTCMonth(), dhakaDt.getUTCDate()) / 86400000),
    dhakaHour: dHour,
    dhakaHourKey: `${dYear}-${dMonth}-${dDay}T${dHourStr}`
  };
}

/**
 * Parse a YYYY-MM-DD calendar date into day index (for counterparty.first_seen_days).
 */
function parseDateDayIndex(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = DATE_REGEX.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

module.exports = {
  DHAKA_OFFSET_MS,
  parseTimestamp,
  parseDateDayIndex
};
