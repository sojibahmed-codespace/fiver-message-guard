/** Small inline SVG icons for the checker and its panels. */

const I = (d: React.ReactNode, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
export const CopyIcon = () => I(<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>, 14);
export const CheckIcon = () => I(<path d="M20 6 9 17l-5-5" />, 14);
export const TrashIcon = () => I(<><path d="M3 6h18" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /></>, 14);
export const ChevronIcon = () => I(<path d="m6 9 6 6 6-6" />);
export const SettingsIcon = () => I(<><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></>);
export const BulbIcon = () => I(<><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z" /></>, 14);
export const ShieldIcon = () => I(<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />, 20);
export const WandIcon = () => I(<><path d="m15 4 5 5L9 20l-5-5z" /><path d="M14 6l4 4" /></>, 12);
export const TemplateIcon = () => I(<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M7 8h10M7 12h10M7 16h6" /></>, 14);
export const CloseIcon = () => I(<path d="M18 6 6 18M6 6l12 12" />);
export const CheckCircleIcon = () => I(<><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>, 20);
export const RetryIcon = () => I(<><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>, 14);
export const SpinnerIcon = () => (
  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" className="animate-spin" aria-hidden>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/* Redesigned home page */
export const SparkleIcon = ({ size = 16 }: { size?: number }) =>
  I(<><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>, size);
export const ChatIcon = () => I(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />, 18);
export const ChatsIcon = () => I(<><path d="M17 9a6 6 0 0 1-8.7 5.3L5 15.5l.9-3A6 6 0 1 1 17 9z" /><path d="M9.5 18.5a6 6 0 0 0 8.2.8l3.3 1.2-.9-3A6 6 0 0 0 19 10" /></>, 18);
export const InfoIcon = () => I(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>, 16);
export const ArrowRightIcon = () => I(<path d="M5 12h14M13 6l6 6-6 6" />, 16);
export const BarsIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden className="text-emerald-600">
    <rect x="3" y="12" width="4.5" height="9" rx="1.2" fill="currentColor" opacity=".55" />
    <rect x="9.75" y="7" width="4.5" height="14" rx="1.2" fill="currentColor" opacity=".8" />
    <rect x="16.5" y="3" width="4.5" height="18" rx="1.2" fill="currentColor" />
  </svg>
);
export const AlertTriangleIcon = ({ size = 18 }: { size?: number }) =>
  I(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>, size);
export const AlertCircleIcon = ({ size = 18 }: { size?: number }) =>
  I(<><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></>, size);
export const PenIcon = ({ size = 18 }: { size?: number }) => I(<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>, size);
export const GearIcon = () =>
  I(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>, 18);
export const SlidersIcon = () => I(<><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>, 14);
export const LightbulbIcon = () => I(<><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z" /></>, 26);
export const LockIcon = () => I(<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>, 14);
