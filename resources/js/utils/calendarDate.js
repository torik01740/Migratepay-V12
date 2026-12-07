/**
 * Timezone-safe civil calendar utilities for MigratePay V12.
 *
 * Operates exclusively on civil (year, month, day[, hour, minute]) values
 * rather than UTC timestamps so YYYY-MM-DD strings never shift days across
 * browser timezones.
 */

export const MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

export const MONTH_SHORT_NAMES = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

export const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const pad2 = (n) => String(n).padStart(2, '0');

export function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
}

export function getTodayCivilDate() {
    const now = new Date();
    return {
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
    };
}

export function getTodayString() {
    return formatCivilDate(getTodayCivilDate());
}

/**
 * Parse 'YYYY-MM-DD', 'YYYY-MM-DDTHH:mm', or 'YYYY-MM-DD HH:mm:ss' into
 * civil year, 0-based month, day. Returns null when invalid/empty.
 */
export function parseCivilDate(value) {
    if (!value || typeof value !== 'string') return null;
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (month < 0 || month > 11) return null;
    const maxDay = daysInMonth(year, month);
    if (day < 1 || day > maxDay) return null;
    return { year, month, day };
}

/**
 * Parse 'YYYY-MM-DDTHH:mm' or 'YYYY-MM-DD HH:mm[:ss]' into civil date + 24h time.
 */
export function parseCivilDateTime(value) {
    const datePart = parseCivilDate(value);
    if (!datePart) return null;
    const timeMatch = String(value).trim().match(/[T\s](\d{2}):(\d{2})/);
    const hour = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 9;
    const minute = timeMatch ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;
    return { ...datePart, hour, minute };
}

export function formatCivilDate(dateObj) {
    if (!dateObj) return '';
    return `${dateObj.year}-${pad2(dateObj.month + 1)}-${pad2(dateObj.day)}`;
}

export function formatCivilDateTime(dateObj) {
    if (!dateObj) return '';
    const h = Number.isFinite(dateObj.hour) ? dateObj.hour : 0;
    const m = Number.isFinite(dateObj.minute) ? dateObj.minute : 0;
    return `${formatCivilDate(dateObj)}T${pad2(h)}:${pad2(m)}`;
}

export function compareCivilDates(a, b) {
    const da = typeof a === 'string' ? parseCivilDate(a) : a;
    const db = typeof b === 'string' ? parseCivilDate(b) : b;
    if (!da || !db) return 0;
    if (da.year !== db.year) return da.year < db.year ? -1 : 1;
    if (da.month !== db.month) return da.month < db.month ? -1 : 1;
    if (da.day !== db.day) return da.day < db.day ? -1 : 1;
    return 0;
}

export function addMonths(year, monthIndex, delta) {
    const total = year * 12 + monthIndex + delta;
    const nextYear = Math.floor(total / 12);
    const nextMonth = ((total % 12) + 12) % 12;
    return { year: nextYear, month: nextMonth };
}

export function addDaysToCivil(dateObj, deltaDays) {
    const dt = new Date(dateObj.year, dateObj.month, dateObj.day + deltaDays);
    return {
        year: dt.getFullYear(),
        month: dt.getMonth(),
        day: dt.getDate(),
    };
}

/**
 * Build a consistent 6x7 (42 cell) matrix starting Sunday for a given month.
 */
export function buildMonthGrid(year, monthIndex) {
    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const daysCurr = daysInMonth(year, monthIndex);
    const prev = addMonths(year, monthIndex, -1);
    const daysPrev = daysInMonth(prev.year, prev.month);
    const next = addMonths(year, monthIndex, 1);

    const cells = [];

    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
        const day = daysPrev - i;
        const cellDate = { year: prev.year, month: prev.month, day };
        cells.push({
            ...cellDate,
            str: formatCivilDate(cellDate),
            isCurrentMonth: false,
        });
    }

    for (let day = 1; day <= daysCurr; day += 1) {
        const cellDate = { year, month: monthIndex, day };
        cells.push({
            ...cellDate,
            str: formatCivilDate(cellDate),
            isCurrentMonth: true,
        });
    }

    let nextDay = 1;
    while (cells.length < 42) {
        const cellDate = { year: next.year, month: next.month, day: nextDay };
        cells.push({
            ...cellDate,
            str: formatCivilDate(cellDate),
            isCurrentMonth: false,
        });
        nextDay += 1;
    }

    return cells;
}

export function formatReadableDate(value, { enableTime = false, includeYear = true } = {}) {
    if (!value) return '';
    const parsed = enableTime ? parseCivilDateTime(value) : parseCivilDate(value);
    if (!parsed) return String(value);
    const base = includeYear
        ? `${MONTH_SHORT_NAMES[parsed.month]} ${pad2(parsed.day)}, ${parsed.year}`
        : `${MONTH_SHORT_NAMES[parsed.month]} ${pad2(parsed.day)}`;
    if (!enableTime) return base;

    const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
    const ampm = parsed.hour >= 12 ? 'PM' : 'AM';
    return `${base} • ${hour12}:${pad2(parsed.minute)} ${ampm}`;
}

export function formatRangeDisplay(fromStr, toStr, presetLabel = '') {
    if (fromStr && toStr) {
        const f = parseCivilDate(fromStr);
        const t = parseCivilDate(toStr);
        if (f && t) {
            if (fromStr === toStr) {
                return formatReadableDate(fromStr);
            }
            if (f.year === t.year) {
                return `${MONTH_SHORT_NAMES[f.month]} ${pad2(f.day)} – ${MONTH_SHORT_NAMES[t.month]} ${pad2(t.day)}, ${t.year}`;
            }
            return `${formatReadableDate(fromStr)} – ${formatReadableDate(toStr)}`;
        }
    }
    if (fromStr) return `From ${formatReadableDate(fromStr)}`;
    if (toStr) return `Until ${formatReadableDate(toStr)}`;
    return presetLabel || 'Select Date Range';
}

export const DEFAULT_RANGE_PRESETS = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'last_7_days', label: 'Last 7 Days' },
    { id: 'last_30_days', label: 'Last 30 Days' },
    { id: 'this_month', label: 'This Month' },
    { id: 'last_month', label: 'Last Month' },
    { id: 'this_quarter', label: 'This Quarter' },
    { id: 'this_year', label: 'This Year' },
    { id: 'custom', label: 'Custom Range' },
];

export function resolvePresetDates(presetId) {
    const today = getTodayCivilDate();
    const todayStr = formatCivilDate(today);

    switch (presetId) {
        case 'today':
            return { from: todayStr, to: todayStr, label: 'Today' };
        case 'yesterday': {
            const y = formatCivilDate(addDaysToCivil(today, -1));
            return { from: y, to: y, label: 'Yesterday' };
        }
        case '7d':
        case 'last_7_days':
            return {
                from: formatCivilDate(addDaysToCivil(today, -6)),
                to: todayStr,
                label: 'Last 7 Days',
            };
        case '30d':
        case 'last_30_days':
            return {
                from: formatCivilDate(addDaysToCivil(today, -29)),
                to: todayStr,
                label: 'Last 30 Days',
            };
        case '90d':
        case 'last_90_days':
            return {
                from: formatCivilDate(addDaysToCivil(today, -89)),
                to: todayStr,
                label: 'Last 90 Days',
            };
        case 'month':
        case 'this_month':
            return {
                from: formatCivilDate({ year: today.year, month: today.month, day: 1 }),
                to: todayStr,
                label: 'This Month',
            };
        case 'last_month': {
            const prev = addMonths(today.year, today.month, -1);
            return {
                from: formatCivilDate({ year: prev.year, month: prev.month, day: 1 }),
                to: formatCivilDate({ year: prev.year, month: prev.month, day: daysInMonth(prev.year, prev.month) }),
                label: 'Last Month',
            };
        }
        case 'quarter':
        case 'this_quarter': {
            const qStartMonth = Math.floor(today.month / 3) * 3;
            return {
                from: formatCivilDate({ year: today.year, month: qStartMonth, day: 1 }),
                to: todayStr,
                label: 'This Quarter',
            };
        }
        case 'year':
        case 'this_year':
            return {
                from: formatCivilDate({ year: today.year, month: 0, day: 1 }),
                to: todayStr,
                label: 'This Year',
            };
        case 'all':
        case 'all_time':
            return { from: '', to: '', label: 'All Time' };
        default:
            return null;
    }
}
