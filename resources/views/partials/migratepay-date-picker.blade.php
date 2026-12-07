@once
<style>
    .mp-dp-wrap {
        position: relative;
        width: 100%;
    }
    .mp-dp-trigger {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: #FFFFFF;
        border: 1px solid #CBD5E1;
        border-radius: 12px;
        padding: 12px 14px;
        font-size: 14px;
        font-weight: 500;
        color: #94A3B8;
        cursor: pointer;
        text-align: left;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
        outline: none;
        font-family: inherit;
    }
    .mp-dp-trigger.has-value {
        color: #0F172A;
        font-weight: 600;
    }
    .mp-dp-trigger:hover {
        border-color: #94A3B8;
    }
    .mp-dp-trigger.is-open {
        border-color: #155EEF;
        box-shadow: 0 0 0 3px rgba(21, 94, 239, 0.14);
    }
    .mp-dp-trigger.is-success {
        border-color: #10B981;
    }
    .mp-dp-trigger.is-error {
        border-color: #EF4444;
    }
    .mp-dp-trigger-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1;
    }
    .mp-dp-trigger-text {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mp-dp-icon {
        display: inline-flex;
        align-items: center;
        color: #64748B;
        flex-shrink: 0;
    }
    .mp-dp-trigger.has-value .mp-dp-icon,
    .mp-dp-trigger.is-open .mp-dp-icon {
        color: #155EEF;
    }
    .mp-dp-clear {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 2px;
        border-radius: 999px;
        color: #94A3B8;
        cursor: pointer;
    }
    .mp-dp-clear:hover {
        color: #0F172A;
        background: #F1F5F9;
    }
    .mp-dp-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        backdrop-filter: blur(2px);
        z-index: 9998;
    }
    .mp-dp-popover {
        position: fixed;
        z-index: 9999;
        width: 320px;
        max-width: calc(100vw - 24px);
        background: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 16px;
        padding: 14px;
        box-shadow: 0 22px 48px -10px rgba(15, 23, 42, 0.22), 0 4px 16px rgba(21, 94, 239, 0.08);
        font-family: inherit;
        box-sizing: border-box;
    }
    .mp-dp-popover.is-mobile {
        top: 50% !important;
        left: 50% !important;
        transform: translate(-50%, -50%);
        width: calc(100vw - 24px);
        max-width: 350px;
    }
    .mp-dp-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 12px;
    }
    .mp-dp-nav-btn {
        width: 30px;
        height: 30px;
        min-width: 30px;
        border-radius: 8px;
        border: none;
        background: #F8FAFC;
        color: #334155;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.12s ease;
    }
    .mp-dp-nav-btn:hover {
        background: #EFF6FF;
        color: #155EEF;
    }
    .mp-dp-selects {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1;
        justify-content: center;
    }
    .mp-dp-select {
        height: 30px;
        padding: 0 8px;
        border-radius: 8px;
        border: 1px solid #E2E8F0;
        background: #F8FAFC;
        font-size: 12.5px;
        font-weight: 700;
        color: #0F172A;
        cursor: pointer;
        outline: none;
        font-family: inherit;
    }
    .mp-dp-weekdays,
    .mp-dp-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 2px;
    }
    .mp-dp-weekday {
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 700;
        color: #64748B;
        text-transform: uppercase;
        letter-spacing: 0.03em;
    }
    .mp-dp-day {
        height: 34px;
        width: 100%;
        border: none;
        border-radius: 10px;
        background: transparent;
        font-size: 12.5px;
        font-weight: 600;
        color: #0F172A;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.12s ease;
        font-family: inherit;
    }
    .mp-dp-day.is-out {
        color: #94A3B8;
        font-weight: 500;
    }
    .mp-dp-day.is-today {
        color: #155EEF;
        font-weight: 700;
        border: 1.5px solid #155EEF;
    }
    .mp-dp-day:not(:disabled):not(.is-selected):hover {
        background: #EFF6FF;
        color: #155EEF;
    }
    .mp-dp-day.is-selected {
        background: #155EEF;
        color: #FFFFFF;
        font-weight: 800;
        box-shadow: 0 4px 10px rgba(21, 94, 239, 0.28);
    }
    .mp-dp-day:disabled {
        color: #CBD5E1;
        opacity: 0.55;
        cursor: not-allowed;
    }
    .mp-dp-foot {
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid #F1F5F9;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }
    .mp-dp-foot-btn {
        height: 28px;
        padding: 0 10px;
        border-radius: 8px;
        border: none;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        background: transparent;
        color: #64748B;
    }
    .mp-dp-foot-btn:hover {
        background: #F1F5F9;
        color: #0F172A;
    }
    .mp-dp-foot-btn.is-primary {
        background: #EFF6FF;
        color: #155EEF;
    }
    .mp-dp-foot-btn.is-primary:hover {
        background: #DBEAFE;
    }
</style>
<script>
window.MigratePayBladeCalendar = window.MigratePayBladeCalendar || (function () {
    const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const SHORT_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const WEEKDAYS = ['Su','Mo','Tu','We','Th','Fr','Sa'];
    const pad2 = (n) => String(n).padStart(2, '0');
    const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

    function parseCivil(str) {
        if (!str || typeof str !== 'string') return null;
        const m = str.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return null;
        const year = Number(m[1]), month = Number(m[2]) - 1, day = Number(m[3]);
        if (month < 0 || month > 11 || day < 1 || day > daysInMonth(year, month)) return null;
        return { year, month, day };
    }

    function fmtCivil(y, m, d) {
        return `${y}-${pad2(m + 1)}-${pad2(d)}`;
    }

    function fmtReadable(str) {
        const p = parseCivil(str);
        if (!p) return '';
        return `${SHORT_MONTHS[p.month]} ${pad2(p.day)}, ${p.year}`;
    }

    function addMonths(y, m, delta) {
        const total = y * 12 + m + delta;
        return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
    }

    function mount(config) {
        const input = document.getElementById(config.inputId);
        const trigger = document.getElementById(config.triggerId);
        if (!input || !trigger) return;

        const textEl = trigger.querySelector('.mp-dp-trigger-text');
        const clearBtn = trigger.querySelector('.mp-dp-clear');
        const minStr = input.getAttribute('min') || '';
        const maxStr = input.getAttribute('max') || '';
        const placeholder = config.placeholder || 'Select date';

        const now = new Date();
        const todayStr = fmtCivil(now.getFullYear(), now.getMonth(), now.getDate());

        let viewYM = (function () {
            const p = parseCivil(input.value);
            if (p) return { year: p.year, month: p.month };
            const maxP = parseCivil(maxStr);
            if (maxP && maxStr < todayStr) return { year: maxP.year, month: maxP.month };
            return { year: now.getFullYear(), month: now.getMonth() };
        })();

        let backdropEl = null;
        let popEl = null;

        function syncTriggerUI() {
            if (input.value) {
                textEl.textContent = fmtReadable(input.value);
                trigger.classList.add('has-value');
                if (clearBtn) clearBtn.style.display = 'inline-flex';
            } else {
                textEl.textContent = placeholder;
                trigger.classList.remove('has-value');
                if (clearBtn) clearBtn.style.display = 'none';
            }
            trigger.classList.toggle('is-success', input.classList.contains('success'));
            trigger.classList.toggle('is-error', input.classList.contains('error'));
        }

        // Keep visual validation ring synced when applyValidationUI updates hidden input classes
        const observer = new MutationObserver(syncTriggerUI);
        observer.observe(input, { attributes: true, attributeFilter: ['class', 'value'] });

        function close() {
            if (backdropEl) { backdropEl.remove(); backdropEl = null; }
            if (popEl) { popEl.remove(); popEl = null; }
            trigger.classList.remove('is-open');
            trigger.setAttribute('aria-expanded', 'false');
            document.removeEventListener('mousedown', onOutside);
            document.removeEventListener('keydown', onEsc);
            window.removeEventListener('resize', position);
        }

        function onOutside(e) {
            if (trigger.contains(e.target) || (popEl && popEl.contains(e.target))) return;
            close();
        }

        function onEsc(e) {
            if (e.key === 'Escape') close();
        }

        function position() {
            if (!popEl) return;
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const isMobile = vw < 640;
            popEl.classList.toggle('is-mobile', isMobile);
            if (backdropEl) backdropEl.style.display = isMobile ? 'block' : 'none';
            if (isMobile) return;

            const rect = trigger.getBoundingClientRect();
            const w = Math.min(320, vw - 24);
            const h = popEl.offsetHeight || 360;
            const left = Math.max(12, Math.min(rect.left, vw - w - 12));
            const below = vh - rect.bottom - 12;
            const top = below >= Math.min(h, 340) ? rect.bottom + 8 : Math.max(12, rect.top - h - 8);
            popEl.style.left = left + 'px';
            popEl.style.top = top + 'px';
        }

        function setValue(val) {
            input.value = val;
            input.dispatchEvent(new Event('change', { bubbles: true }));
            syncTriggerUI();
        }

        function renderCalendar() {
            if (!popEl) return;
            const pSelected = parseCivil(input.value);
            const selectedStr = pSelected ? fmtCivil(pSelected.year, pSelected.month, pSelected.day) : '';

            const todayYear = now.getFullYear();
            const minY = minStr ? parseCivil(minStr).year : todayYear - 110;
            const maxY = maxStr ? parseCivil(maxStr).year : todayYear + 10;

            let yearOptions = '';
            for (let y = Math.max(maxY, viewYM.year); y >= Math.min(minY, viewYM.year); y--) {
                yearOptions += `<option value="${y}" ${y === viewYM.year ? 'selected' : ''}>${y}</option>`;
            }
            const monthOptions = MONTHS.map((m, idx) => `<option value="${idx}" ${idx === viewYM.month ? 'selected' : ''}>${m}</option>`).join('');

            const firstWd = new Date(viewYM.year, viewYM.month, 1).getDay();
            const currDays = daysInMonth(viewYM.year, viewYM.month);
            const prev = addMonths(viewYM.year, viewYM.month, -1);
            const prevDays = daysInMonth(prev.year, prev.month);
            const next = addMonths(viewYM.year, viewYM.month, 1);

            const cells = [];
            for (let i = firstWd - 1; i >= 0; i--) {
                const d = prevDays - i;
                cells.push({ year: prev.year, month: prev.month, day: d, str: fmtCivil(prev.year, prev.month, d), out: true });
            }
            for (let d = 1; d <= currDays; d++) {
                cells.push({ year: viewYM.year, month: viewYM.month, day: d, str: fmtCivil(viewYM.year, viewYM.month, d), out: false });
            }
            let nd = 1;
            while (cells.length < 42) {
                cells.push({ year: next.year, month: next.month, day: nd, str: fmtCivil(next.year, next.month, nd), out: true });
                nd++;
            }

            const dayHtml = cells.map((c) => {
                const dis = (minStr && c.str < minStr) || (maxStr && c.str > maxStr);
                const sel = selectedStr === c.str;
                const tod = todayStr === c.str;
                const cls = ['mp-dp-day', c.out ? 'is-out' : '', sel ? 'is-selected' : '', tod && !sel ? 'is-today' : ''].filter(Boolean).join(' ');
                return `<button type="button" class="${cls}" data-date="${c.str}" ${dis ? 'disabled' : ''}>${c.day}</button>`;
            }).join('');

            const canSelectToday = (!minStr || todayStr >= minStr) && (!maxStr || todayStr <= maxStr);

            popEl.innerHTML = `
                <div class="mp-dp-head">
                    <button type="button" class="mp-dp-nav-btn" data-nav="-1" aria-label="Previous month">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                    </button>
                    <div class="mp-dp-selects">
                        <select class="mp-dp-select" data-role="month" aria-label="Month">${monthOptions}</select>
                        <select class="mp-dp-select" data-role="year" aria-label="Year">${yearOptions}</select>
                    </div>
                    <button type="button" class="mp-dp-nav-btn" data-nav="1" aria-label="Next month">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                    </button>
                </div>
                <div class="mp-dp-weekdays">${WEEKDAYS.map(w => `<div class="mp-dp-weekday">${w}</div>`).join('')}</div>
                <div class="mp-dp-grid">${dayHtml}</div>
                <div class="mp-dp-foot">
                    <div>
                        <button type="button" class="mp-dp-foot-btn" data-action="clear">Clear</button>
                        ${canSelectToday ? '<button type="button" class="mp-dp-foot-btn is-primary" data-action="today">Today</button>' : ''}
                    </div>
                    <button type="button" class="mp-dp-foot-btn" data-action="close">Close</button>
                </div>
            `;

            popEl.querySelectorAll('[data-nav]').forEach(btn => {
                btn.addEventListener('click', () => {
                    viewYM = addMonths(viewYM.year, viewYM.month, Number(btn.getAttribute('data-nav')));
                    renderCalendar();
                });
            });
            popEl.querySelector('[data-role="month"]').addEventListener('change', (e) => {
                viewYM.month = Number(e.target.value);
                renderCalendar();
            });
            popEl.querySelector('[data-role="year"]').addEventListener('change', (e) => {
                viewYM.year = Number(e.target.value);
                renderCalendar();
            });
            popEl.querySelectorAll('.mp-dp-day').forEach(btn => {
                btn.addEventListener('click', () => {
                    const chosen = btn.getAttribute('data-date');
                    if (chosen) {
                        setValue(chosen);
                        close();
                    }
                });
            });
            const clearAct = popEl.querySelector('[data-action="clear"]');
            if (clearAct) clearAct.addEventListener('click', () => { setValue(''); close(); });
            const todayAct = popEl.querySelector('[data-action="today"]');
            if (todayAct) todayAct.addEventListener('click', () => { setValue(todayStr); close(); });
            popEl.querySelector('[data-action="close"]').addEventListener('click', close);
        }

        function open() {
            if (popEl) { close(); return; }
            const p = parseCivil(input.value);
            if (p) viewYM = { year: p.year, month: p.month };
            else {
                const maxP = parseCivil(maxStr);
                if (maxP && maxStr < todayStr) viewYM = { year: maxP.year, month: maxP.month };
            }

            backdropEl = document.createElement('div');
            backdropEl.className = 'mp-dp-backdrop';
            backdropEl.style.display = 'none';
            backdropEl.addEventListener('click', close);
            document.body.appendChild(backdropEl);

            popEl = document.createElement('div');
            popEl.className = 'mp-dp-popover';
            popEl.setAttribute('role', 'dialog');
            popEl.setAttribute('aria-label', config.ariaLabel || 'Calendar picker');
            document.body.appendChild(popEl);

            trigger.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            renderCalendar();
            position();

            document.addEventListener('mousedown', onOutside);
            document.addEventListener('keydown', onEsc);
            window.addEventListener('resize', position);
        }

        trigger.addEventListener('click', open);
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                setValue('');
                close();
            });
        }

        syncTriggerUI();
    }

    return { mount };
})();
</script>
@endonce
