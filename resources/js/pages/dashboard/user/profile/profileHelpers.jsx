import React from 'react';

export const DEFAULT_COVER_URL = '/assets/images/User%20panel%20cover%20image%20default.png';

export function resolveMediaUrl(path, fallback = null) {
    if (!path || typeof path !== 'string' || !path.trim()) {
        return fallback;
    }
    const clean = path.trim();
    if (
        clean.startsWith('http://') ||
        clean.startsWith('https://') ||
        clean.startsWith('data:') ||
        clean.startsWith('/')
    ) {
        return clean;
    }
    return `/${clean.replace(/^\/+/, '')}`;
}

export function formatShortDate(value) {
    if (!value) return 'N/A';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatMonthYear(value) {
    if (!value) return 'N/A';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
}

export function getVerificationMeta(status) {
    switch (status) {
        case 'VERIFIED':
            return {
                code: 'VERIFIED',
                label: 'Verified Counterparty',
                shortLabel: 'Verified',
                bg: '#ECFDF5',
                color: '#047857',
                borderColor: '#A7F3D0',
                accent: '#10B981',
                description: 'Your identity has been verified. Full escrow deal initiation and trust badge privileges are unlocked.',
            };
        case 'PENDING':
            return {
                code: 'PENDING',
                label: 'Pending Verification',
                shortLabel: 'Pending Review',
                bg: '#FFFBEB',
                color: '#B45309',
                borderColor: '#FDE68A',
                accent: '#F59E0B',
                description: 'Your identity verification submission is currently in the administrator review queue.',
            };
        case 'REJECTED':
            return {
                code: 'REJECTED',
                label: 'Verification Rejected',
                shortLabel: 'Rejected',
                bg: '#FEF2F2',
                color: '#B91C1C',
                borderColor: '#FECACA',
                accent: '#EF4444',
                description: 'Your previous verification submission was declined. Review the administrator reason below and resubmit.',
            };
        default:
            return {
                code: 'NOT_VERIFIED',
                label: 'Not Verified',
                shortLabel: 'Unverified',
                bg: '#F1F5F9',
                color: '#475569',
                borderColor: '#CBD5E1',
                accent: '#64748B',
                description: 'Complete identity verification to unlock Initiate New Escrow Deal and display your trust badge.',
            };
    }
}

export function computeClientCompletion(user, serverCompletion = null) {
    if (serverCompletion && typeof serverCompletion.percentage === 'number') {
        return serverCompletion;
    }
    if (!user) {
        return { percentage: 0, completed_count: 0, total_count: 17, missing_fields: [] };
    }
    const hasText = (v) => typeof v === 'string' && v.trim().length > 0;
    const hasArr = (v) => Array.isArray(v) && v.length > 0;
    const checks = [
        { key: 'name', label: 'Full Name', tab: 'personal', done: hasText(user.name) },
        { key: 'display_name', label: 'Display Name', tab: 'personal', done: hasText(user.display_name || user.name) },
        { key: 'profile_photo', label: 'Profile Photo', tab: 'personal', done: hasText(user.profile_photo) },
        { key: 'date_of_birth', label: 'Date of Birth', tab: 'personal', done: Boolean(user.date_of_birth) },
        { key: 'gender', label: 'Gender', tab: 'personal', done: hasText(user.gender) },
        { key: 'nid_number', label: 'National ID / Passport', tab: 'personal', done: hasText(user.nid_number) },
        { key: 'country', label: 'Country', tab: 'contact', done: hasText(user.country) },
        { key: 'city', label: 'City', tab: 'contact', done: hasText(user.city || user.location) },
        { key: 'address', label: 'Address', tab: 'contact', done: hasText(user.address) },
        { key: 'phone', label: 'Phone Number', tab: 'contact', done: hasText(user.phone) },
        { key: 'headline', label: 'Professional Headline', tab: 'professional', done: hasText(user.headline) },
        { key: 'bio', label: 'Professional Bio', tab: 'professional', done: hasText(user.bio) },
        { key: 'skills', label: 'Skills', tab: 'skills', done: hasArr(user.skills) },
        { key: 'languages', label: 'Languages', tab: 'professional', done: hasArr(user.languages) },
        { key: 'education', label: 'Education', tab: 'education', done: hasArr(user.education) },
        { key: 'certifications', label: 'Certifications', tab: 'certifications', done: hasArr(user.certifications) },
        {
            key: 'kyc_document_path',
            label: 'KYC Document',
            tab: 'personal',
            done: hasText(user.kyc_document_path) || user.verification_status === 'VERIFIED',
        },
    ];
    const total = checks.length;
    const completed = checks.filter((c) => c.done).length;
    return {
        percentage: Math.round((completed / total) * 100),
        completed_count: completed,
        total_count: total,
        missing_fields: checks.filter((c) => !c.done).map(({ key, label, tab }) => ({ key, label, tab })),
    };
}

// Inline SVG Icon Kit (Chakra UI v3 safe, zero external package drift)
const iconProps = (size, color) => ({
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: '2',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: { flexShrink: 0, display: 'inline-block' },
});

export const ShieldCheckIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
    </svg>
);

export const ClockIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
    </svg>
);

export const AlertTriangleIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
    </svg>
);

export const CameraIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
        <circle cx="12" cy="13" r="3" />
    </svg>
);

export const UploadIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
);

export const EditPencilIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
    </svg>
);

export const EyeIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
    </svg>
);

export const MapPinIcon = ({ size = 15, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
    </svg>
);

export const CalendarIcon = ({ size = 15, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

export const GlobeIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <circle cx="12" cy="12" r="10" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
);

export const LockIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
);

export const MailIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
);

export const PhoneIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
);

export const KeyIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <circle cx="7.5" cy="15.5" r="5.5" />
        <path d="m21 2-9.6 9.6" />
        <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
);

export const SmartphoneIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
        <line x1="12" y1="18" x2="12.01" y2="18" />
    </svg>
);

export const BankIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <line x1="3" y1="22" x2="21" y2="22" />
        <line x1="6" y1="18" x2="6" y2="11" />
        <line x1="10" y1="18" x2="10" y2="11" />
        <line x1="14" y1="18" x2="14" y2="11" />
        <line x1="18" y1="18" x2="18" y2="11" />
        <polygon points="12 2 20 7 4 7" />
    </svg>
);

export const StarIcon = ({ size = 16, color = '#F59E0B', filled = true }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ flexShrink: 0, display: 'inline-block' }}
    >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
);

export const GraduationCapIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
        <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
);

export const AwardIcon = ({ size = 18, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <circle cx="12" cy="8" r="6" />
        <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
    </svg>
);

export const TrashIcon = ({ size = 15, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
);

export const PlusIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
);

export const CheckIcon = ({ size = 15, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

export const ExternalLinkIcon = ({ size = 14, color = 'currentColor' }) => (
    <svg {...iconProps(size, color)}>
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        <polyline points="15 3 21 3 21 9" />
        <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
);
