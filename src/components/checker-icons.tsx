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
