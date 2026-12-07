import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, HStack, Portal, Text, VStack } from '@chakra-ui/react';
import { CalendarIcon, ClockIcon, IconBase } from './Icons';
import {
    DEFAULT_RANGE_PRESETS,
    MONTH_NAMES,
    MONTH_SHORT_NAMES,
    WEEKDAY_SHORT,
    addDaysToCivil,
    addMonths,
    buildMonthGrid,
    compareCivilDates,
    formatCivilDate,
    formatCivilDateTime,
    formatRangeDisplay,
    formatReadableDate,
    getTodayCivilDate,
    getTodayString,
    pad2,
    parseCivilDate,
    parseCivilDateTime,
    resolvePresetDates,
} from '../../utils/calendarDate';

const ChevronLeftSvg = ({ size = 15, color = 'currentColor' }) => (
    <IconBase size={size} color={color}>
        <polyline points="15 18 9 12 15 6" />
    </IconBase>
);

const ChevronRightSvg = ({ size = 15, color = 'currentColor' }) => (
    <IconBase size={size} color={color}>
        <polyline points="9 18 15 12 9 6" />
    </IconBase>
);

const ChevronDownSvg = ({ size = 14, color = 'currentColor' }) => (
    <IconBase size={size} color={color}>
        <polyline points="6 9 12 15 18 9" />
    </IconBase>
);

const ClearXSvg = ({ size = 13, color = 'currentColor' }) => (
    <IconBase size={size} color={color}>
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
    </IconBase>
);

const CheckSvg = ({ size = 13, color = 'currentColor' }) => (
    <IconBase size={size} color={color}>
        <polyline points="20 6 9 17 4 12" />
    </IconBase>
);

/**
 * Viewport-aware fixed popup positioning that adapts across desktop, tablet, and mobile.
 */
function useViewportPopover(open, triggerRef, popoverRef, preferredWidth = 340, preferredAlign = 'left') {
    const [layout, setLayout] = useState({
        top: 0,
        left: 0,
        isMobile: false,
        maxHeight: 540,
        ready: false,
    });

    const recalculate = useCallback(() => {
        if (!open) return;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const isMobile = vw < 640;

        if (isMobile) {
            setLayout({
                top: 0,
                left: 0,
                isMobile: true,
                maxHeight: Math.max(360, vh - 32),
                ready: true,
            });
            return;
        }

        const anchor = triggerRef.current;
        if (!anchor) return;
        const rect = anchor.getBoundingClientRect();
        const popEl = popoverRef.current;
        const popWidth = Math.min(popEl ? popEl.offsetWidth || preferredWidth : preferredWidth, vw - 24);
        const popHeight = popEl ? popEl.offsetHeight || 390 : 390;

        let left = preferredAlign === 'right' ? rect.right - popWidth : rect.left;
        left = Math.max(12, Math.min(left, vw - popWidth - 12));

        const spaceBelow = vh - rect.bottom - 12;
        const spaceAbove = rect.top - 12;
        let top;
        if (spaceBelow >= Math.min(popHeight, 360) || spaceBelow >= spaceAbove) {
            top = Math.min(rect.bottom + 8, vh - Math.min(popHeight, vh - 24) - 12);
        } else {
            top = Math.max(12, rect.top - popHeight - 8);
        }

        setLayout({
            top: Math.max(12, top),
            left,
            isMobile: false,
            maxHeight: Math.max(320, vh - 24),
            ready: true,
        });
    }, [open, triggerRef, popoverRef, preferredWidth, preferredAlign]);

    useEffect(() => {
        if (!open) {
            setLayout((prev) => ({ ...prev, ready: false }));
            return undefined;
        }
        recalculate();
        const raf = requestAnimationFrame(recalculate);
        window.addEventListener('resize', recalculate);
        window.addEventListener('scroll', recalculate, true);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', recalculate);
            window.removeEventListener('scroll', recalculate, true);
        };
    }, [open, recalculate]);

    return { layout, recalculate };
}

function buildYearList(minDate, maxDate, viewYear) {
    const todayYear = new Date().getFullYear();
    const minY = minDate ? parseCivilDate(minDate)?.year ?? todayYear - 110 : todayYear - 110;
    const maxY = maxDate ? parseCivilDate(maxDate)?.year ?? todayYear + 15 : todayYear + 15;
    const start = Math.min(minY, viewYear || todayYear);
    const end = Math.max(maxY, viewYear || todayYear);
    const list = [];
    for (let y = end; y >= start; y -= 1) {
        list.push(y);
    }
    return list;
}

const SIZE_METRICS = {
    xs: { h: '30px', fontSize: '12px', px: '10px', radius: '8px', iconSize: 13 },
    sm: { h: '36px', fontSize: '13px', px: '12px', radius: '12px', iconSize: 15 },
    md: { h: '42px', fontSize: '14px', px: '14px', radius: '12px', iconSize: 16 },
};

/**
 * Single-Date & DateTime Picker (MigratePay Blue & White Identity)
 *
 * Emits 'YYYY-MM-DD' when enableTime=false, or 'YYYY-MM-DDTHH:mm' when enableTime=true.
 */
export function MigratePayDatePicker({
    value = '',
    onChange,
    enableTime = false,
    minDate = '',
    maxDate = '',
    placeholder = 'Select date',
    clearable = true,
    disabled = false,
    isInvalid = false,
    size = 'sm',
    h,
    w = '100%',
    minW,
    maxW,
    bg = 'white',
    color = '#0F172A',
    borderColor,
    borderRadius,
    align = 'left',
    id,
    name,
    ariaLabel,
    title,
    defaultViewDate,
}) {
    const metrics = SIZE_METRICS[size] || SIZE_METRICS.sm;
    const triggerRef = useRef(null);
    const popoverRef = useRef(null);
    const popoverId = useId();
    const [open, setOpen] = useState(false);

    const parsedValue = useMemo(
        () => (enableTime ? parseCivilDateTime(value) : parseCivilDate(value)),
        [value, enableTime]
    );

    const todayStr = getTodayString();

    const computeInitialView = useCallback(() => {
        if (parsedValue) return { year: parsedValue.year, month: parsedValue.month };
        const fallback = parseCivilDate(defaultViewDate) || parseCivilDate(maxDate) || parseCivilDate(minDate);
        if (fallback) {
            const today = getTodayCivilDate();
            // If maxDate is strictly in the past (e.g., DOB >= 15 yrs), start cleanly at maxDate month/year
            if (maxDate && compareCivilDates(fallback, today) < 0) {
                return { year: fallback.year, month: fallback.month };
            }
            if (!maxDate || compareCivilDates(today, fallback) <= 0) {
                return { year: today.year, month: today.month };
            }
            return { year: fallback.year, month: fallback.month };
        }
        const today = getTodayCivilDate();
        return { year: today.year, month: today.month };
    }, [parsedValue, defaultViewDate, minDate, maxDate]);

    const [viewYM, setViewYM] = useState(computeInitialView);
    const [timeState, setTimeState] = useState(() => ({
        hour: parsedValue?.hour ?? 9,
        minute: parsedValue?.minute ?? 0,
    }));

    useEffect(() => {
        if (open) {
            setViewYM(computeInitialView());
            setTimeState({
                hour: parsedValue?.hour ?? 9,
                minute: parsedValue?.minute ?? 0,
            });
        }
    }, [open, computeInitialView, parsedValue]);

    const { layout } = useViewportPopover(open, triggerRef, popoverRef, enableTime ? 344 : 320, align);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        const onPointerDown = (e) => {
            if (
                triggerRef.current?.contains(e.target) ||
                popoverRef.current?.contains(e.target)
            ) {
                return;
            }
            setOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('mousedown', onPointerDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('mousedown', onPointerDown);
        };
    }, [open]);

    const cells = useMemo(() => buildMonthGrid(viewYM.year, viewYM.month), [viewYM.year, viewYM.month]);
    const years = useMemo(() => buildYearList(minDate, maxDate, viewYM.year), [minDate, maxDate, viewYM.year]);

    const minStr = minDate ? formatCivilDate(parseCivilDate(minDate)) : '';
    const maxStr = maxDate ? formatCivilDate(parseCivilDate(maxDate)) : '';
    const selectedDateStr = parsedValue ? formatCivilDate(parsedValue) : '';

    const isCellDisabled = (cellStr) => {
        if (minStr && cellStr < minStr) return true;
        if (maxStr && cellStr > maxStr) return true;
        return false;
    };

    const emitChange = (dateObj, customTime) => {
        if (!onChange) return;
        if (!dateObj) {
            onChange('');
            return;
        }
        if (enableTime) {
            const t = customTime || timeState;
            onChange(formatCivilDateTime({ ...dateObj, hour: t.hour, minute: t.minute }));
        } else {
            onChange(formatCivilDate(dateObj));
        }
    };

    const handleSelectCell = (cell) => {
        if (isCellDisabled(cell.str)) return;
        if (!cell.isCurrentMonth) {
            setViewYM({ year: cell.year, month: cell.month });
        }
        emitChange(cell, timeState);
        if (!enableTime) {
            setOpen(false);
        }
    };

    const handleTimeChange = (nextHour24, nextMinute) => {
        const nextTime = { hour: nextHour24, minute: nextMinute };
        setTimeState(nextTime);
        const baseDate = parsedValue || (!isCellDisabled(todayStr) ? getTodayCivilDate() : parseCivilDate(maxStr || minStr));
        if (baseDate) {
            emitChange(baseDate, nextTime);
        }
    };

    const handleTodayClick = () => {
        const t = getTodayCivilDate();
        if (isCellDisabled(todayStr)) return;
        setViewYM({ year: t.year, month: t.month });
        emitChange(t, timeState);
        if (!enableTime) setOpen(false);
    };

    const handleClear = (e) => {
        if (e) e.stopPropagation();
        if (disabled) return;
        emitChange(null);
        setOpen(false);
    };

    const displayText = parsedValue
        ? formatReadableDate(value, { enableTime })
        : placeholder;

    const hour12 = timeState.hour % 12 === 0 ? 12 : timeState.hour % 12;
    const periodAmPm = timeState.hour >= 12 ? 'PM' : 'AM';

    const updateHour12 = (nextH12, nextPeriod = periodAmPm) => {
        let h24 = Number(nextH12) % 12;
        if (nextPeriod === 'PM') h24 += 12;
        handleTimeChange(h24, timeState.minute);
    };

    return (
        <>
            <Box position="relative" w={w} minW={minW} maxW={maxW} display="inline-block">
                {name && <input type="hidden" name={name} value={value || ''} />}
                <Box
                    as="button"
                    ref={triggerRef}
                    id={id}
                    type="button"
                    aria-label={ariaLabel || placeholder}
                    aria-expanded={open}
                    aria-controls={open ? popoverId : undefined}
                    title={title || (parsedValue ? displayText : placeholder)}
                    disabled={disabled}
                    onClick={() => !disabled && setOpen((prev) => !prev)}
                    w="100%"
                    h={h || metrics.h}
                    px={metrics.px}
                    bg={disabled ? '#F8FAFC' : bg}
                    color={parsedValue ? color : '#94A3B8'}
                    borderWidth="1px"
                    borderColor={
                        isInvalid
                            ? '#EF4444'
                            : open
                              ? '#155EEF'
                              : borderColor || '#CBD5E1'
                    }
                    borderRadius={borderRadius || metrics.radius}
                    boxShadow={open ? '0 0 0 3px rgba(21, 94, 239, 0.14)' : '0 1px 2px rgba(15, 23, 42, 0.03)'}
                    display="flex"
                    alignItems="center"
                    justifyContent="space-between"
                    gap={2}
                    textAlign="left"
                    cursor={disabled ? 'not-allowed' : 'pointer'}
                    transition="all 0.15s ease"
                    _hover={!disabled ? { borderColor: open ? '#155EEF' : '#94A3B8' } : undefined}
                >
                    <HStack gap={2} minW={0} flex={1}>
                        <Box color={open || parsedValue ? '#155EEF' : '#64748B'} flexShrink={0} display="flex">
                            <CalendarIcon size={metrics.iconSize} />
                        </Box>
                        <Text
                            fontSize={metrics.fontSize}
                            fontWeight={parsedValue ? '600' : '500'}
                            color={parsedValue ? color : '#94A3B8'}
                            whiteSpace="nowrap"
                            overflow="hidden"
                            textOverflow="ellipsis"
                            lineHeight="1.2"
                        >
                            {displayText}
                        </Text>
                    </HStack>

                    {clearable && parsedValue && !disabled ? (
                        <Box
                            as="span"
                            role="button"
                            tabIndex={-1}
                            aria-label="Clear date"
                            onClick={handleClear}
                            p="2px"
                            borderRadius="full"
                            color="#94A3B8"
                            _hover={{ color: '#0F172A', bg: '#F1F5F9' }}
                            display="inline-flex"
                            alignItems="center"
                            justifyContent="center"
                            flexShrink={0}
                        >
                            <ClearXSvg size={12} />
                        </Box>
                    ) : (
                        <Box color="#94A3B8" flexShrink={0} display="flex">
                            <ChevronDownSvg size={13} />
                        </Box>
                    )}
                </Box>
            </Box>

            {open && (
                <Portal>
                    {layout.isMobile && (
                        <Box
                            position="fixed"
                            inset={0}
                            bg="rgba(15, 23, 42, 0.45)"
                            backdropFilter="blur(2px)"
                            zIndex={1999}
                            onClick={() => setOpen(false)}
                        />
                    )}
                    <Box
                        ref={popoverRef}
                        id={popoverId}
                        role="dialog"
                        aria-label="Calendar picker"
                        position="fixed"
                        top={layout.isMobile ? '50%' : `${layout.top}px`}
                        left={layout.isMobile ? '50%' : `${layout.left}px`}
                        transform={layout.isMobile ? 'translate(-50%, -50%)' : 'none'}
                        w={layout.isMobile ? 'calc(100vw - 24px)' : enableTime ? '344px' : '320px'}
                        maxW="360px"
                        maxH={`${layout.maxHeight}px`}
                        overflowY="auto"
                        zIndex={2000}
                        bg="#FFFFFF"
                        borderRadius="16px"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 22px 48px -10px rgba(15, 23, 42, 0.22), 0 4px 16px rgba(21, 94, 239, 0.08)"
                        p={3.5}
                    >
                        {/* Header: Prev / Month + Year Selects / Next */}
                        <Flex align="center" justify="space-between" mb={3} gap={1.5}>
                            <Button
                                size="xs"
                                variant="ghost"
                                w="30px"
                                h="30px"
                                minW="30px"
                                p={0}
                                borderRadius="lg"
                                bg="#F8FAFC"
                                color="#334155"
                                _hover={{ bg: '#EFF6FF', color: '#155EEF' }}
                                onClick={() => setViewYM((prev) => addMonths(prev.year, prev.month, -1))}
                                aria-label="Previous month"
                            >
                                <ChevronLeftSvg size={15} />
                            </Button>

                            <HStack gap={1.5} flex={1} justify="center">
                                <select
                                    aria-label="Select month"
                                    value={viewYM.month}
                                    onChange={(e) => setViewYM((prev) => ({ ...prev, month: Number(e.target.value) }))}
                                    style={{
                                        height: '30px',
                                        padding: '0 8px',
                                        borderRadius: '8px',
                                        border: '1px solid #E2E8F0',
                                        background: '#F8FAFC',
                                        fontSize: '12.5px',
                                        fontWeight: 700,
                                        color: '#0F172A',
                                        cursor: 'pointer',
                                        outline: 'none',
                                    }}
                                >
                                    {MONTH_NAMES.map((mName, idx) => (
                                        <option key={mName} value={idx}>
                                            {mName}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    aria-label="Select year"
                                    value={viewYM.year}
                                    onChange={(e) => setViewYM((prev) => ({ ...prev, year: Number(e.target.value) }))}
                                    style={{
                                        height: '30px',
                                        padding: '0 8px',
                                        borderRadius: '8px',
                                        border: '1px solid #E2E8F0',
                                        background: '#F8FAFC',
                                        fontSize: '12.5px',
                                        fontWeight: 700,
                                        color: '#0F172A',
                                        cursor: 'pointer',
                                        outline: 'none',
                                    }}
                                >
                                    {years.map((y) => (
                                        <option key={y} value={y}>
                                            {y}
                                        </option>
                                    ))}
                                </select>
                            </HStack>

                            <Button
                                size="xs"
                                variant="ghost"
                                w="30px"
                                h="30px"
                                minW="30px"
                                p={0}
                                borderRadius="lg"
                                bg="#F8FAFC"
                                color="#334155"
                                _hover={{ bg: '#EFF6FF', color: '#155EEF' }}
                                onClick={() => setViewYM((prev) => addMonths(prev.year, prev.month, 1))}
                                aria-label="Next month"
                            >
                                <ChevronRightSvg size={15} />
                            </Button>
                        </Flex>

                        {/* Weekday labels */}
                        <Box display="grid" gridTemplateColumns="repeat(7, 1fr)" gap="2px" mb={1}>
                            {WEEKDAY_SHORT.map((wd) => (
                                <Flex
                                    key={wd}
                                    h="26px"
                                    align="center"
                                    justify="center"
                                    fontSize="11px"
                                    fontWeight="700"
                                    color="#64748B"
                                    textTransform="uppercase"
                                    letterSpacing="0.03em"
                                >
                                    {wd}
                                </Flex>
                            ))}
                        </Box>

                        {/* 6x7 Day grid */}
                        <Box display="grid" gridTemplateColumns="repeat(7, 1fr)" gap="2px">
                            {cells.map((cell) => {
                                const isDisabled = isCellDisabled(cell.str);
                                const isSelected = selectedDateStr === cell.str;
                                const isToday = cell.str === todayStr;

                                return (
                                    <Flex
                                        key={cell.str}
                                        as="button"
                                        type="button"
                                        disabled={isDisabled}
                                        onClick={() => handleSelectCell(cell)}
                                        h="34px"
                                        w="100%"
                                        align="center"
                                        justify="center"
                                        position="relative"
                                        borderRadius="10px"
                                        fontSize="12.5px"
                                        fontWeight={isSelected ? '800' : isToday ? '700' : cell.isCurrentMonth ? '600' : '500'}
                                        bg={isSelected ? '#155EEF' : 'transparent'}
                                        color={
                                            isSelected
                                                ? '#FFFFFF'
                                                : isDisabled
                                                  ? '#CBD5E1'
                                                  : cell.isCurrentMonth
                                                    ? isToday
                                                        ? '#155EEF'
                                                        : '#0F172A'
                                                    : '#94A3B8'
                                        }
                                        borderWidth={isToday && !isSelected ? '1.5px' : '0px'}
                                        borderColor="#155EEF"
                                        boxShadow={isSelected ? '0 4px 10px rgba(21, 94, 239, 0.28)' : 'none'}
                                        cursor={isDisabled ? 'not-allowed' : 'pointer'}
                                        opacity={isDisabled ? 0.55 : 1}
                                        transition="all 0.12s ease"
                                        _hover={
                                            !isDisabled && !isSelected
                                                ? { bg: '#EFF6FF', color: '#155EEF' }
                                                : undefined
                                        }
                                    >
                                        {cell.day}
                                    </Flex>
                                );
                            })}
                        </Box>

                        {/* Optional Time Selector for Scheduled Campaigns / Blogs / Banners */}
                        {enableTime && (
                            <Flex
                                mt={3}
                                pt={3}
                                borderTopWidth="1px"
                                borderColor="#F1F5F9"
                                align="center"
                                justify="space-between"
                                gap={2}
                                flexWrap="wrap"
                            >
                                <HStack gap={1.5} color="#475569">
                                    <ClockIcon size={14} color="#155EEF" />
                                    <Text fontSize="12px" fontWeight="700" color="#334155">
                                        Time
                                    </Text>
                                </HStack>
                                <HStack gap={1.5}>
                                    <select
                                        aria-label="Hour"
                                        value={hour12}
                                        onChange={(e) => updateHour12(Number(e.target.value))}
                                        style={{
                                            height: '30px',
                                            padding: '0 6px',
                                            borderRadius: '8px',
                                            border: '1px solid #CBD5E1',
                                            background: '#F8FAFC',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            color: '#0F172A',
                                        }}
                                    >
                                        {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hOpt) => (
                                            <option key={hOpt} value={hOpt}>
                                                {pad2(hOpt)}
                                            </option>
                                        ))}
                                    </select>
                                    <Text fontWeight="800" color="#64748B" fontSize="12px">:</Text>
                                    <select
                                        aria-label="Minute"
                                        value={timeState.minute}
                                        onChange={(e) => handleTimeChange(timeState.hour, Number(e.target.value))}
                                        style={{
                                            height: '30px',
                                            padding: '0 6px',
                                            borderRadius: '8px',
                                            border: '1px solid #CBD5E1',
                                            background: '#F8FAFC',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            color: '#0F172A',
                                        }}
                                    >
                                        {Array.from({ length: 60 }, (_, m) => m).map((mOpt) => (
                                            <option key={mOpt} value={mOpt}>
                                                {pad2(mOpt)}
                                            </option>
                                        ))}
                                    </select>
                                    <HStack bg="#F1F5F9" p="2px" borderRadius="8px" gap="2px">
                                        {['AM', 'PM'].map((ap) => (
                                            <Box
                                                as="button"
                                                key={ap}
                                                type="button"
                                                px={2}
                                                py="4px"
                                                borderRadius="6px"
                                                fontSize="11px"
                                                fontWeight="800"
                                                bg={periodAmPm === ap ? '#155EEF' : 'transparent'}
                                                color={periodAmPm === ap ? 'white' : '#475569'}
                                                cursor="pointer"
                                                onClick={() => updateHour12(hour12, ap)}
                                            >
                                                {ap}
                                            </Box>
                                        ))}
                                    </HStack>
                                </HStack>
                            </Flex>
                        )}

                        {/* Footer */}
                        <Flex mt={3} pt={2.5} borderTopWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" gap={2}>
                            <HStack gap={1.5}>
                                {clearable && (
                                    <Button
                                        size="xs"
                                        h="28px"
                                        px={2.5}
                                        variant="ghost"
                                        borderRadius="lg"
                                        color="#64748B"
                                        fontWeight="700"
                                        _hover={{ bg: '#F1F5F9', color: '#0F172A' }}
                                        onClick={handleClear}
                                    >
                                        Clear
                                    </Button>
                                )}
                                {!isCellDisabled(todayStr) && (
                                    <Button
                                        size="xs"
                                        h="28px"
                                        px={2.5}
                                        variant="ghost"
                                        borderRadius="lg"
                                        color="#155EEF"
                                        bg="#EFF6FF"
                                        fontWeight="700"
                                        _hover={{ bg: '#DBEAFE' }}
                                        onClick={handleTodayClick}
                                    >
                                        Today
                                    </Button>
                                )}
                            </HStack>

                            {enableTime && (
                                <Button
                                    size="xs"
                                    h="28px"
                                    px={3.5}
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="lg"
                                    fontWeight="700"
                                    _hover={{ bg: '#1D4ED8' }}
                                    onClick={() => setOpen(false)}
                                >
                                    Done
                                </Button>
                            )}
                        </Flex>
                    </Box>
                </Portal>
            )}
        </>
    );
}

/**
 * Advanced Two-Month Date-Range & Quick-Preset Filter Calendar
 *
 * Designed for Financial Control Center, Analytics, Statement History,
 * Deposit/Withdrawal queues, Project Submissions, and User Directory.
 */
export function MigratePayDateRangePicker({
    dateFrom = '',
    dateTo = '',
    preset = 'custom',
    presets = DEFAULT_RANGE_PRESETS,
    onApply,
    onClear,
    minDate = '',
    maxDate = '',
    placeholder = 'Select Date Range',
    size = 'sm',
    h,
    w,
    minW = '210px',
    maxW,
    bg = 'white',
    color = '#0F172A',
    borderColor = '#CBD5E1',
    borderRadius,
    align = 'right',
    id,
    ariaLabel = 'Select date range',
    showClearOnTrigger = true,
}) {
    const metrics = SIZE_METRICS[size] || SIZE_METRICS.sm;
    const triggerRef = useRef(null);
    const popoverRef = useRef(null);
    const popoverId = useId();
    const [open, setOpen] = useState(false);

    const today = getTodayCivilDate();
    const todayStr = formatCivilDate(today);

    const [draftFrom, setDraftFrom] = useState(dateFrom || '');
    const [draftTo, setDraftTo] = useState(dateTo || '');
    const [draftPreset, setDraftPreset] = useState(preset || 'custom');
    const [hoverDate, setHoverDate] = useState('');
    const [leftMonth, setLeftMonth] = useState(() => {
        const parsedFrom = parseCivilDate(dateFrom);
        if (parsedFrom) return { year: parsedFrom.year, month: parsedFrom.month };
        return addMonths(today.year, today.month, -1);
    });

    useEffect(() => {
        if (open) {
            const pResolved = preset && preset !== 'custom' && (!dateFrom || !dateTo)
                ? resolvePresetDates(preset)
                : null;
            const startVal = dateFrom || pResolved?.from || '';
            const endVal = dateTo || pResolved?.to || '';
            setDraftFrom(startVal);
            setDraftTo(endVal);
            setDraftPreset(preset || 'custom');
            setHoverDate('');

            const anchorDate = parseCivilDate(startVal) || today;
            // On 2-month view show month before anchor if anchor is this month so right month shows today
            if (anchorDate.year === today.year && anchorDate.month === today.month) {
                setLeftMonth(addMonths(today.year, today.month, -1));
            } else {
                setLeftMonth({ year: anchorDate.year, month: anchorDate.month });
            }
        }
    }, [open, dateFrom, dateTo, preset]);

    const { layout } = useViewportPopover(open, triggerRef, popoverRef, 748, align);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        const onPointerDown = (e) => {
            if (
                triggerRef.current?.contains(e.target) ||
                popoverRef.current?.contains(e.target)
            ) {
                return;
            }
            setOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('mousedown', onPointerDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('mousedown', onPointerDown);
        };
    }, [open]);

    const rightMonth = useMemo(() => addMonths(leftMonth.year, leftMonth.month, 1), [leftMonth]);
    const years = useMemo(() => buildYearList(minDate, maxDate, leftMonth.year), [minDate, maxDate, leftMonth.year]);

    const minStr = minDate ? formatCivilDate(parseCivilDate(minDate)) : '';
    const maxStr = maxDate ? formatCivilDate(parseCivilDate(maxDate)) : '';

    const isCellDisabled = (cellStr) => {
        if (minStr && cellStr < minStr) return true;
        if (maxStr && cellStr > maxStr) return true;
        return false;
    };

    const handleDayClick = (cell) => {
        if (isCellDisabled(cell.str)) return;
        setDraftPreset('custom');

        // Clicking when empty or when both start and end are already picked -> start fresh range
        if (!draftFrom || (draftFrom && draftTo)) {
            setDraftFrom(cell.str);
            setDraftTo('');
            return;
        }

        // Choosing second date -> automatically swap if earlier than start
        if (cell.str < draftFrom) {
            setDraftTo(draftFrom);
            setDraftFrom(cell.str);
        } else {
            setDraftTo(cell.str);
        }
    };

    const handlePresetSelect = (presetItem) => {
        setDraftPreset(presetItem.id);
        if (presetItem.id === 'custom') {
            return;
        }
        const resolved = resolvePresetDates(presetItem.id);
        if (resolved) {
            setDraftFrom(resolved.from);
            setDraftTo(resolved.to);
            if (resolved.from) {
                const parsed = parseCivilDate(resolved.from);
                if (parsed) {
                    const nextYM = parsed.year === today.year && parsed.month === today.month
                        ? addMonths(today.year, today.month, -1)
                        : { year: parsed.year, month: parsed.month };
                    setLeftMonth(nextYM);
                }
            }
        }
    };

    const handleApply = () => {
        let finalFrom = draftFrom;
        let finalTo = draftTo || draftFrom;
        if (finalFrom && finalTo && finalFrom > finalTo) {
            [finalFrom, finalTo] = [finalTo, finalFrom];
        }
        if (onApply) {
            onApply({
                preset: draftPreset,
                dateFrom: finalFrom,
                dateTo: finalTo,
            });
        }
        setOpen(false);
    };

    const handleClear = (e) => {
        if (e) e.stopPropagation();
        setDraftFrom('');
        setDraftTo('');
        setDraftPreset(presets.some((p) => p.id === 'all') ? 'all' : 'custom');
        if (onClear) {
            onClear();
        } else if (onApply) {
            onApply({
                preset: presets.some((p) => p.id === 'all') ? 'all' : 'custom',
                dateFrom: '',
                dateTo: '',
            });
        }
        setOpen(false);
    };

    // Effective preview range for cell highlighting
    const effectiveEnd = draftTo || (draftFrom && hoverDate ? hoverDate : draftFrom);
    const rangeStart = draftFrom && effectiveEnd ? (draftFrom <= effectiveEnd ? draftFrom : effectiveEnd) : draftFrom;
    const rangeEnd = draftFrom && effectiveEnd ? (draftFrom <= effectiveEnd ? effectiveEnd : draftFrom) : draftTo;

    const activePresetObj = presets.find((p) => p.id === preset);
    const triggerLabel =
        preset && preset !== 'custom' && activePresetObj && (!dateFrom || !dateTo)
            ? activePresetObj.label
            : dateFrom || dateTo
              ? preset && preset !== 'custom' && activePresetObj
                  ? `${activePresetObj.label} • ${formatRangeDisplay(dateFrom, dateTo)}`
                  : formatRangeDisplay(dateFrom, dateTo, activePresetObj?.label)
              : activePresetObj?.label || placeholder;

    const hasSelection = Boolean(dateFrom || dateTo || (preset && preset !== 'all' && preset !== 'custom'));

    const renderMonthPanel = (ym, showLeftNav, showRightNav) => {
        const panelCells = buildMonthGrid(ym.year, ym.month);
        return (
            <Box flex={1} minW={{ base: '100%', md: '252px' }}>
                <Flex align="center" justify="space-between" mb={2.5} gap={1}>
                    {showLeftNav ? (
                        <Button
                            size="xs"
                            variant="ghost"
                            w="28px"
                            h="28px"
                            minW="28px"
                            p={0}
                            borderRadius="lg"
                            bg="#F8FAFC"
                            color="#334155"
                            _hover={{ bg: '#EFF6FF', color: '#155EEF' }}
                            onClick={() => setLeftMonth((p) => addMonths(p.year, p.month, -1))}
                            aria-label="Previous month"
                        >
                            <ChevronLeftSvg size={14} />
                        </Button>
                    ) : (
                        <Box w="28px" />
                    )}

                    <HStack gap={1} justify="center">
                        <select
                            aria-label="Month"
                            value={ym.month}
                            onChange={(e) => {
                                const mVal = Number(e.target.value);
                                if (showLeftNav) {
                                    setLeftMonth({ year: ym.year, month: mVal });
                                } else {
                                    setLeftMonth(addMonths(ym.year, mVal, -1));
                                }
                            }}
                            style={{
                                height: '28px',
                                padding: '0 6px',
                                borderRadius: '8px',
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#0F172A',
                                cursor: 'pointer',
                            }}
                        >
                            {MONTH_SHORT_NAMES.map((mName, idx) => (
                                <option key={mName} value={idx}>
                                    {MONTH_NAMES[idx]}
                                </option>
                            ))}
                        </select>
                        <select
                            aria-label="Year"
                            value={ym.year}
                            onChange={(e) => {
                                const yVal = Number(e.target.value);
                                if (showLeftNav) {
                                    setLeftMonth({ year: yVal, month: ym.month });
                                } else {
                                    setLeftMonth(addMonths(yVal, ym.month, -1));
                                }
                            }}
                            style={{
                                height: '28px',
                                padding: '0 6px',
                                borderRadius: '8px',
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#0F172A',
                                cursor: 'pointer',
                            }}
                        >
                            {years.map((y) => (
                                <option key={y} value={y}>
                                    {y}
                                </option>
                            ))}
                        </select>
                    </HStack>

                    {showRightNav ? (
                        <Button
                            size="xs"
                            variant="ghost"
                            w="28px"
                            h="28px"
                            minW="28px"
                            p={0}
                            borderRadius="lg"
                            bg="#F8FAFC"
                            color="#334155"
                            _hover={{ bg: '#EFF6FF', color: '#155EEF' }}
                            onClick={() => setLeftMonth((p) => addMonths(p.year, p.month, 1))}
                            aria-label="Next month"
                        >
                            <ChevronRightSvg size={14} />
                        </Button>
                    ) : (
                        <Box w="28px" />
                    )}
                </Flex>

                <Box display="grid" gridTemplateColumns="repeat(7, 1fr)" mb={1}>
                    {WEEKDAY_SHORT.map((wd) => (
                        <Flex
                            key={wd}
                            h="24px"
                            align="center"
                            justify="center"
                            fontSize="10.5px"
                            fontWeight="700"
                            color="#64748B"
                            textTransform="uppercase"
                        >
                            {wd}
                        </Flex>
                    ))}
                </Box>

                <Box
                    display="grid"
                    gridTemplateColumns="repeat(7, 1fr)"
                    rowGap="2px"
                    onMouseLeave={() => setHoverDate('')}
                >
                    {panelCells.map((cell) => {
                        const disabled = isCellDisabled(cell.str);
                        const isStart = rangeStart && cell.str === rangeStart;
                        const isEnd = rangeEnd && cell.str === rangeEnd;
                        const isCap = isStart || isEnd;
                        const inRange = Boolean(
                            cell.isCurrentMonth &&
                                rangeStart &&
                                rangeEnd &&
                                cell.str >= rangeStart &&
                                cell.str <= rangeEnd
                        );
                        const isMiddle = Boolean(inRange && !isCap);
                        const isToday = cell.str === todayStr;

                        // Seamless continuous horizontal range strip
                        let cellRadius = '9px';
                        if (isStart && isEnd) {
                            cellRadius = '9px';
                        } else if (isStart) {
                            cellRadius = '9px 0 0 9px';
                        } else if (isEnd) {
                            cellRadius = '0 9px 9px 0';
                        } else if (isMiddle) {
                            cellRadius = '0px';
                        }

                        return (
                            <Flex
                                key={cell.str}
                                as="button"
                                type="button"
                                disabled={disabled}
                                onClick={() => handleDayClick(cell)}
                                onMouseEnter={() => {
                                    if (!disabled && draftFrom && !draftTo) {
                                        setHoverDate(cell.str);
                                    }
                                }}
                                h="32px"
                                w="100%"
                                align="center"
                                justify="center"
                                borderRadius={cellRadius}
                                fontSize="12px"
                                fontWeight={isCap && cell.isCurrentMonth ? '800' : isMiddle ? '700' : cell.isCurrentMonth ? '600' : '500'}
                                bg={
                                    isCap && cell.isCurrentMonth
                                        ? '#155EEF'
                                        : isMiddle
                                          ? draftFrom && !draftTo && hoverDate
                                              ? '#DBEAFE'
                                              : '#EFF6FF'
                                          : 'transparent'
                                }
                                color={
                                    isCap && cell.isCurrentMonth
                                        ? '#FFFFFF'
                                        : isMiddle
                                          ? '#1E40AF'
                                          : disabled
                                            ? '#CBD5E1'
                                            : cell.isCurrentMonth
                                              ? isToday
                                                  ? '#155EEF'
                                                  : '#0F172A'
                                              : '#94A3B8'
                                }
                                borderWidth={isToday && !isCap && cell.isCurrentMonth ? '1.5px' : '0px'}
                                borderColor="#155EEF"
                                cursor={disabled ? 'not-allowed' : 'pointer'}
                                opacity={disabled ? 0.55 : cell.isCurrentMonth ? 1 : 0.45}
                                transition="background 0.1s ease, color 0.1s ease"
                                _hover={
                                    !disabled && !(isCap && cell.isCurrentMonth)
                                        ? { bg: '#DBEAFE', color: '#155EEF' }
                                        : undefined
                                }
                            >
                                {cell.day}
                            </Flex>
                        );
                    })}
                </Box>
            </Box>
        );
    };

    return (
        <>
            <Box position="relative" w={w} minW={minW} maxW={maxW} display="inline-block">
                <Box
                    as="button"
                    ref={triggerRef}
                    id={id}
                    type="button"
                    aria-label={ariaLabel}
                    aria-expanded={open}
                    aria-controls={open ? popoverId : undefined}
                    onClick={() => setOpen((prev) => !prev)}
                    w="100%"
                    h={h || metrics.h}
                    px={metrics.px}
                    bg={bg}
                    color={hasSelection ? color : '#475569'}
                    borderWidth="1px"
                    borderColor={open ? '#155EEF' : borderColor}
                    borderRadius={borderRadius || metrics.radius}
                    boxShadow={open ? '0 0 0 3px rgba(21, 94, 239, 0.14)' : '0 1px 2px rgba(15, 23, 42, 0.03)'}
                    display="flex"
                    alignItems="center"
                    justifyContent="space-between"
                    gap={2}
                    cursor="pointer"
                    transition="all 0.15s ease"
                    _hover={{ borderColor: open ? '#155EEF' : '#94A3B8' }}
                >
                    <HStack gap={2} minW={0} flex={1}>
                        <Box color="#155EEF" flexShrink={0} display="flex">
                            <CalendarIcon size={metrics.iconSize} />
                        </Box>
                        <Text
                            fontSize={metrics.fontSize}
                            fontWeight="700"
                            color={color}
                            whiteSpace="nowrap"
                            overflow="hidden"
                            textOverflow="ellipsis"
                        >
                            {triggerLabel}
                        </Text>
                    </HStack>

                    <HStack gap={1} flexShrink={0}>
                        {showClearOnTrigger && (dateFrom || dateTo) && (
                            <Box
                                as="span"
                                role="button"
                                tabIndex={-1}
                                aria-label="Clear date range"
                                onClick={handleClear}
                                p="2px"
                                borderRadius="full"
                                color="#94A3B8"
                                _hover={{ color: '#0F172A', bg: '#F1F5F9' }}
                                display="inline-flex"
                                alignItems="center"
                            >
                                <ClearXSvg size={12} />
                            </Box>
                        )}
                        <Box color="#64748B" display="flex">
                            <ChevronDownSvg size={13} />
                        </Box>
                    </HStack>
                </Box>
            </Box>

            {open && (
                <Portal>
                    {layout.isMobile && (
                        <Box
                            position="fixed"
                            inset={0}
                            bg="rgba(15, 23, 42, 0.45)"
                            backdropFilter="blur(2px)"
                            zIndex={1999}
                            onClick={() => setOpen(false)}
                        />
                    )}
                    <Box
                        ref={popoverRef}
                        id={popoverId}
                        role="dialog"
                        aria-label="Date range calendar"
                        position="fixed"
                        top={layout.isMobile ? '50%' : `${layout.top}px`}
                        left={layout.isMobile ? '50%' : `${layout.left}px`}
                        transform={layout.isMobile ? 'translate(-50%, -50%)' : 'none'}
                        w={layout.isMobile ? 'calc(100vw - 24px)' : { base: '340px', md: '744px' }}
                        maxW="calc(100vw - 24px)"
                        maxH={`${layout.maxHeight}px`}
                        overflowY="auto"
                        zIndex={2000}
                        bg="#FFFFFF"
                        borderRadius="18px"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 24px 52px -12px rgba(15, 23, 42, 0.24), 0 6px 20px rgba(21, 94, 239, 0.1)"
                    >
                        <Flex direction={{ base: 'column', md: 'row' }}>
                            {/* Left / Top Presets Column */}
                            <Box
                                w={{ base: '100%', md: '176px' }}
                                flexShrink={0}
                                bg="#F8FAFC"
                                borderRightWidth={{ base: '0px', md: '1px' }}
                                borderBottomWidth={{ base: '1px', md: '0px' }}
                                borderColor="#E2E8F0"
                                p={3}
                            >
                                <Text
                                    fontSize="10.5px"
                                    fontWeight="800"
                                    color="#64748B"
                                    textTransform="uppercase"
                                    letterSpacing="0.06em"
                                    mb={2}
                                    px={1.5}
                                >
                                    Quick Presets
                                </Text>
                                <Flex
                                    direction={{ base: 'row', md: 'column' }}
                                    gap={1}
                                    flexWrap={{ base: 'wrap', md: 'nowrap' }}
                                >
                                    {presets.map((p) => {
                                        const active = draftPreset === p.id;
                                        return (
                                            <Flex
                                                key={p.id}
                                                as="button"
                                                type="button"
                                                onClick={() => handlePresetSelect(p)}
                                                align="center"
                                                justify="space-between"
                                                px={2.5}
                                                py={{ base: '5px', md: '7px' }}
                                                borderRadius="10px"
                                                fontSize="12px"
                                                fontWeight={active ? '800' : '600'}
                                                bg={active ? '#155EEF' : 'transparent'}
                                                color={active ? '#FFFFFF' : '#334155'}
                                                cursor="pointer"
                                                textAlign="left"
                                                transition="all 0.12s ease"
                                                _hover={!active ? { bg: '#EFF6FF', color: '#155EEF' } : undefined}
                                            >
                                                <span>{p.label}</span>
                                                {active && <CheckSvg size={12} color="white" />}
                                            </Flex>
                                        );
                                    })}
                                </Flex>
                            </Box>

                            {/* Right Side: Selected Readout + Dual Calendar + Footer Actions */}
                            <VStack align="stretch" flex={1} p={4} gap={3.5}>
                                {/* Top Selected Range Pills */}
                                <Flex
                                    align="center"
                                    justify="space-between"
                                    gap={2}
                                    flexWrap="wrap"
                                    pb={2.5}
                                    borderBottomWidth="1px"
                                    borderColor="#F1F5F9"
                                >
                                    <HStack gap={2} flexWrap="wrap">
                                        <Box
                                            px={2.5}
                                            py={1}
                                            borderRadius="10px"
                                            bg={draftFrom ? '#EFF6FF' : '#F8FAFC'}
                                            borderWidth="1px"
                                            borderColor={draftFrom ? '#BFDBFE' : '#E2E8F0'}
                                        >
                                            <Text fontSize="10px" fontWeight="800" color="#64748B" textTransform="uppercase">
                                                Start Date
                                            </Text>
                                            <Text fontSize="12px" fontWeight="800" color={draftFrom ? '#155EEF' : '#94A3B8'}>
                                                {draftFrom ? formatReadableDate(draftFrom) : 'Pick start'}
                                            </Text>
                                        </Box>
                                        <Text fontSize="12px" fontWeight="800" color="#94A3B8">–</Text>
                                        <Box
                                            px={2.5}
                                            py={1}
                                            borderRadius="10px"
                                            bg={draftTo ? '#EFF6FF' : '#F8FAFC'}
                                            borderWidth="1px"
                                            borderColor={draftTo ? '#BFDBFE' : '#E2E8F0'}
                                        >
                                            <Text fontSize="10px" fontWeight="800" color="#64748B" textTransform="uppercase">
                                                End Date
                                            </Text>
                                            <Text fontSize="12px" fontWeight="800" color={draftTo ? '#155EEF' : '#94A3B8'}>
                                                {draftTo
                                                    ? formatReadableDate(draftTo)
                                                    : draftFrom
                                                      ? formatReadableDate(draftFrom)
                                                      : 'Pick end'}
                                            </Text>
                                        </Box>
                                    </HStack>

                                    <Text fontSize="11px" color="#64748B" fontWeight="600">
                                        {draftFrom && !draftTo
                                            ? 'Select an end date'
                                            : 'Click start and end dates'}
                                    </Text>
                                </Flex>

                                {/* Two-Month Desktop Grid / One-Month Mobile Grid */}
                                <Flex gap={5} direction={{ base: 'column', md: 'row' }}>
                                    {renderMonthPanel(leftMonth, true, layout.isMobile)}
                                    {!layout.isMobile && renderMonthPanel(rightMonth, false, true)}
                                </Flex>

                                {/* Footer Actions */}
                                <Flex
                                    pt={3}
                                    borderTopWidth="1px"
                                    borderColor="#F1F5F9"
                                    justify="space-between"
                                    align="center"
                                    gap={2}
                                    flexWrap="wrap"
                                >
                                    <Button
                                        size="xs"
                                        h="32px"
                                        px={3}
                                        variant="ghost"
                                        borderRadius="10px"
                                        color="#64748B"
                                        fontWeight="700"
                                        _hover={{ bg: '#F1F5F9', color: '#0F172A' }}
                                        onClick={handleClear}
                                    >
                                        Clear
                                    </Button>

                                    <HStack gap={2}>
                                        <Button
                                            size="xs"
                                            h="32px"
                                            px={3.5}
                                            variant="outline"
                                            borderRadius="10px"
                                            borderColor="#CBD5E1"
                                            color="#334155"
                                            fontWeight="700"
                                            onClick={() => setOpen(false)}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            size="xs"
                                            h="32px"
                                            px={4}
                                            bg="#155EEF"
                                            color="white"
                                            borderRadius="10px"
                                            fontWeight="800"
                                            _hover={{ bg: '#1D4ED8' }}
                                            onClick={handleApply}
                                        >
                                            Apply Range
                                        </Button>
                                    </HStack>
                                </Flex>
                            </VStack>
                        </Flex>
                    </Box>
                </Portal>
            )}
        </>
    );
}
