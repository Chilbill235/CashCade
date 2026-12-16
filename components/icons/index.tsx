import type { ComponentType, ReactNode, SVGProps } from 'react';

/**
 * Cashcade's shared icon system.
 *
 * Core product icons are hand-built, two-tone vector marks (a soft tinted
 * silhouette plus a crisp rounded stroke) so navigation, payouts, security and
 * staff tools read clearly at 14px–24px. Every other Lucide export is
 * re-exported here and restyled through `.site-icon` / `.lucide` in globals.css,
 * which lets the whole app import from one place.
 */
export type IconProps = SVGProps<SVGSVGElement>;
export type IconComponent = ComponentType<IconProps>;

function Icon({ className, children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `site-icon ${className}` : 'site-icon'}
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

const soft = { fill: 'currentColor', fillOpacity: 0.14 } as const;
const softer = { fill: 'currentColor', fillOpacity: 0.28 } as const;
const sparkPath = 'M19.2 3.1l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45L17.2 5.1l1.45-.55.55-1.45Z';

export function Crown(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 17.6 2.8 7.7l5.3 3.5L12 4.6l3.9 6.6 5.3-3.5L20 17.6H4Z" {...soft} />
      <path d="M4 17.6 2.8 7.7l5.3 3.5L12 4.6l3.9 6.6 5.3-3.5L20 17.6H4Z" />
      <path d="M5.4 20.4h13.2" />
      <circle cx="12" cy="11.7" r="1.1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Home(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.4 10.8 12 3.4l8.6 7.4V20a1 1 0 0 1-1 1h-15.2a1 1 0 0 1-1-1v-9.2Z" {...soft} />
      <path d="M3.4 10.8 12 3.4l8.6 7.4V20a1 1 0 0 1-1 1h-15.2a1 1 0 0 1-1-1v-9.2Z" />
      <path d="M9.2 21v-6.2h5.6V21" />
      <path d="M3.4 10.8h17.2" strokeOpacity=".45" />
    </Icon>
  );
}

/** Paid tasks / offer wall: a task card with a coin. */
export function BadgeDollarSign(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="3.8" width="13.2" height="15.4" rx="3.3" {...soft} />
      <rect x="3" y="3.8" width="13.2" height="15.4" rx="3.3" />
      <path d="M6.2 8.2h6.8M6.2 11.7h4" />
      <circle cx="17" cy="16.2" r="4.3" fill="currentColor" fillOpacity=".22" />
      <circle cx="17" cy="16.2" r="4.3" />
      <path d="M17 13.7v5M18.4 14.9c-.35-.4-.85-.6-1.4-.6-.75 0-1.3.35-1.3.9 0 .55.4.8 1.25.95.85.15 1.35.4 1.35.95 0 .55-.55.9-1.4.9-.65 0-1.2-.2-1.55-.65" strokeWidth="1.35" />
    </Icon>
  );
}

export function Gamepad2(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7.4 7h9.2c2.9 0 4.9 2.2 5.2 5.2.2 2.8-1.2 4.8-3.1 4.8-1.1 0-1.9-.5-2.6-1.3L14.9 14H9.1l-1.2 1.7C7.2 16.5 6.5 17 5.3 17 3.4 17 2 15 2.3 12.2 2.6 9.2 4.5 7 7.4 7Z" {...soft} />
      <path d="M7.4 7h9.2c2.9 0 4.9 2.2 5.2 5.2.2 2.8-1.2 4.8-3.1 4.8-1.1 0-1.9-.5-2.6-1.3L14.9 14H9.1l-1.2 1.7C7.2 16.5 6.5 17 5.3 17 3.4 17 2 15 2.3 12.2 2.6 9.2 4.5 7 7.4 7Z" />
      <path d="M7.6 10v4M5.6 12h4" />
      <circle cx="16.1" cy="10.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12.8" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Gem(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7.1 3.8h9.8l3.6 5.5L12 20.4 3.5 9.3l3.6-5.5Z" {...soft} />
      <path d="M7.1 3.8h9.8l3.6 5.5L12 20.4 3.5 9.3l3.6-5.5Z" />
      <path d="M3.5 9.3h17M8.6 3.8 7.2 9.3 12 20.4l4.8-11.1-1.4-5.5" strokeOpacity=".72" />
      <path d="M11.2 8.3h1.6M11.6 7.3v2" strokeWidth="1.35" />
    </Icon>
  );
}

export function Flame(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12.3 2.8c.5 3.4 4 4.9 4.7 8.5.7 3.3-1.1 6.6-4.8 7.4-3.7.8-7-1.7-7-5.1 0-2.2 1.2-3.8 2.5-5.2.2 1.5.8 2.3 1.6 2.9.2-3.1 1.1-6.2 3-8.5Z" {...soft} />
      <path d="M12.3 2.8c.5 3.4 4 4.9 4.7 8.5.7 3.3-1.1 6.6-4.8 7.4-3.7.8-7-1.7-7-5.1 0-2.2 1.2-3.8 2.5-5.2.2 1.5.8 2.3 1.6 2.9.2-3.1 1.1-6.2 3-8.5Z" />
      <path d="M12 18.5c1 0 1.7-.7 1.7-1.6 0-1-.8-1.6-1.7-2.7-.9 1.1-1.7 1.7-1.7 2.7 0 .9.7 1.6 1.7 1.6Z" fill="currentColor" fillOpacity=".35" strokeWidth="1.35" />
    </Icon>
  );
}

/** Cash out: wallet with an outgoing send arrow. */
export function Wallet(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.4 8.3A3.3 3.3 0 0 1 7.7 5h8.8a2.6 2.6 0 0 1 2.6 2.6V9H7.7a3.3 3.3 0 0 0 0 6.6h12.4v1.9a2.5 2.5 0 0 1-2.5 2.5H7.7a4.3 4.3 0 0 1-4.3-4.3V9.6c0-.5.3-.9 1-1.3Z" {...soft} />
      <path d="M4.4 8.3A3.3 3.3 0 0 1 7.7 5h8.8a2.6 2.6 0 0 1 2.6 2.6V9H7.7a3.3 3.3 0 0 0 0 6.6h12.4v1.9a2.5 2.5 0 0 1-2.5 2.5H7.7a4.3 4.3 0 0 1-4.3-4.3V9.6c0-.5.3-.9 1-1.3Z" />
      <path d="M15.8 12.3h4.4v3.2h-4.4a1.6 1.6 0 0 1 0-3.2Z" fill="currentColor" fillOpacity=".25" />
      <path d="M16.8 5.2 20 2m0 0h-3M20 2v3" />
    </Icon>
  );
}

export function ReceiptText(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.6 3h12.8v18l-2.2-1.5-2.1 1.5-2.1-1.5L9.9 21l-2.1-1.5L5.6 21V3Z" {...soft} />
      <path d="M5.6 3h12.8v18l-2.2-1.5-2.1 1.5-2.1-1.5L9.9 21l-2.1-1.5L5.6 21V3Z" />
      <path d="M9 8h6M9 11.8h6M9 15.6h3.4" />
    </Icon>
  );
}

export function Trophy(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 3.6h8v5.6a4 4 0 0 1-8 0V3.6Z" {...soft} />
      <path d="M8 3.6h8v5.6a4 4 0 0 1-8 0V3.6Z" />
      <path d="M8 5.8H4.8v1.6A3.8 3.8 0 0 0 8.6 11M16 5.8h3.2v1.6a3.8 3.8 0 0 1-3.8 3.8M12 13.2v3.9M8.4 20h7.2M9.2 17.1h5.6v2.9H9.2z" />
      <path d="m12 6.2.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5.5-1.2Z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Smartphone(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="6.8" y="2.4" width="10.4" height="19.2" rx="2.8" {...soft} />
      <rect x="6.8" y="2.4" width="10.4" height="19.2" rx="2.8" />
      <path d="M10.4 9.7h1.3L13 6.6l1.1 6.2.9-2.3h1.2" strokeWidth="1.5" />
      <circle cx="12" cy="18.6" r="1" fill="currentColor" stroke="none" />
      <path d="M10.2 5h3.6" strokeOpacity=".5" />
    </Icon>
  );
}

export function UsersRound(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9.1" cy="8.1" r="3.2" {...soft} />
      <circle cx="9.1" cy="8.1" r="3.2" />
      <path d="M2.9 20.1c0-3.1 2.7-5.3 6.2-5.3s6.2 2.2 6.2 5.3" {...soft} />
      <path d="M2.9 20.1c0-3.1 2.7-5.3 6.2-5.3s6.2 2.2 6.2 5.3" />
      <circle cx="17.2" cy="8.6" r="2.4" {...soft} />
      <circle cx="17.2" cy="8.6" r="2.4" />
      <path d="M17.6 14.9c2.1.35 3.6 1.9 3.6 4.2" />
    </Icon>
  );
}

export function Activity(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.8" y="4.2" width="18.4" height="15.6" rx="4" {...soft} />
      <rect x="2.8" y="4.2" width="18.4" height="15.6" rx="4" />
      <path d="M5.4 12.2h3l1.6-3.7 2.6 7.2 1.7-4.1 1.2 1.6h3.1" />
    </Icon>
  );
}

export function Bell(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.8 16.6V10.9a6.2 6.2 0 0 1 12.4 0v5.7l1.6 2H4.2l1.6-2Z" {...soft} />
      <path d="M5.8 16.6V10.9a6.2 6.2 0 0 1 12.4 0v5.7l1.6 2H4.2l1.6-2Z" />
      <path d="M9.8 20.4a2.4 2.4 0 0 0 4.4 0M12 2.6v2" />
    </Icon>
  );
}

export function BellRing(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.2 16.8V11a5.8 5.8 0 0 1 11.6 0v5.8l1.4 1.8H4.8l1.4-1.8Z" {...soft} />
      <path d="M6.2 16.8V11a5.8 5.8 0 0 1 11.6 0v5.8l1.4 1.8H4.8l1.4-1.8Z" />
      <path d="M10 20.4a2.2 2.2 0 0 0 4 0M4 5.5 2.6 7.3M20 5.5l1.4 1.8M12 3v1.8" />
      <circle cx="16.6" cy="5" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function KeyRound(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="7.7" cy="8.1" r="4.3" {...soft} />
      <circle cx="7.7" cy="8.1" r="4.3" />
      <path d="M10.8 11.2 20 20.4M16.2 16.6l2-2M18.7 19.1l1.8-1.8" />
      <circle cx="7.7" cy="8.1" r="1.3" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Settings(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.8" y="3.4" width="18.4" height="17.2" rx="4" {...soft} />
      <path d="M5.4 8h5.2M14 8h4.6M5.4 12h7.4M16.2 12h2.4M5.4 16h2.8M11.6 16h7" />
      <circle cx="12.3" cy="8" r="2" fill="currentColor" fillOpacity=".25" />
      <circle cx="12.3" cy="8" r="2" />
      <circle cx="14.6" cy="12" r="2" fill="currentColor" fillOpacity=".25" />
      <circle cx="14.6" cy="12" r="2" />
      <circle cx="9.8" cy="16" r="2" fill="currentColor" fillOpacity=".25" />
      <circle cx="9.8" cy="16" r="2" />
    </Icon>
  );
}

export function Headset(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.2 13.8v-1.6a7.8 7.8 0 0 1 15.6 0v1.6" />
      <rect x="2.6" y="12.6" width="4.4" height="6.8" rx="2.2" {...soft} />
      <rect x="2.6" y="12.6" width="4.4" height="6.8" rx="2.2" />
      <rect x="17" y="12.6" width="4.4" height="6.8" rx="2.2" {...soft} />
      <rect x="17" y="12.6" width="4.4" height="6.8" rx="2.2" />
      <path d="M19.2 19.4c0 1.8-1.6 2.6-3.8 2.6h-2" />
      <circle cx="18.9" cy="6.4" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Search(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="10.7" cy="10.7" r="6.7" {...soft} />
      <circle cx="10.7" cy="10.7" r="6.7" />
      <path d="m15.8 15.8 4.7 4.7" strokeWidth="2" />
      <path d="M8.4 8.2a3.4 3.4 0 0 1 2.6-1.1" strokeOpacity=".55" />
    </Icon>
  );
}

export function X(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 6 12 12M18 6 6 18" strokeWidth="2.1" />
    </Icon>
  );
}

export function PanelLeftClose(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3.2" {...soft} />
      <rect x="3" y="4" width="18" height="16" rx="3.2" />
      <path d="M9 4v16" />
      <path d="M17 9.2 14 12l3 2.8" />
    </Icon>
  );
}

export function PanelLeftOpen(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3.2" {...soft} />
      <rect x="3" y="4" width="18" height="16" rx="3.2" />
      <path d="M9 4v16" />
      <path d="m13.5 9.2 3 2.8-3 2.8" />
    </Icon>
  );
}

export function Zap(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13.4 2.5 4.7 13.2h5.7l-.8 8.3 8.7-11h-5.8l.9-8Z" {...soft} />
      <path d="M13.4 2.5 4.7 13.2h5.7l-.8 8.3 8.7-11h-5.8l.9-8Z" />
    </Icon>
  );
}

export function CornerDownLeft(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19 4v8.2a4 4 0 0 1-4 4H5.6" />
      <path d="m9.3 12.3-3.9 3.9 3.9 3.9" />
    </Icon>
  );
}

export function ArrowRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 12h15.5" strokeWidth="1.9" />
      <path d="m13.2 5.6 6.4 6.4-6.4 6.4" strokeWidth="1.9" />
    </Icon>
  );
}

export function ArrowLeft(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 12H4.5" strokeWidth="1.9" />
      <path d="m10.8 5.6-6.4 6.4 6.4 6.4" strokeWidth="1.9" />
    </Icon>
  );
}

export function ArrowUpRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.4 17.6 17.6 6.4" strokeWidth="1.9" />
      <path d="M8.6 6.4h9v9" strokeWidth="1.9" />
    </Icon>
  );
}

export function ArrowDownLeft(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M17.6 6.4 6.4 17.6" strokeWidth="1.9" />
      <path d="M15.4 17.6h-9v-9" strokeWidth="1.9" />
    </Icon>
  );
}

export function BadgeCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m12 2.8 2.3 1.5 2.7-.2 1 2.5 2.2 1.6-.7 2.6.7 2.7-2.2 1.6-1 2.5-2.7-.2L12 19.8l-2.3-1.4-2.7.2-1-2.5-2.2-1.6.7-2.7-.7-2.6 2.2-1.6 1-2.5 2.7.2L12 2.8Z" {...soft} />
      <path d="m12 2.8 2.3 1.5 2.7-.2 1 2.5 2.2 1.6-.7 2.6.7 2.7-2.2 1.6-1 2.5-2.7-.2L12 19.8l-2.3-1.4-2.7.2-1-2.5-2.2-1.6.7-2.7-.7-2.6 2.2-1.6 1-2.5 2.7.2L12 2.8Z" />
      <path d="m8.3 10.6 2.4 2.4 4.9-4.8" strokeWidth="1.9" />
    </Icon>
  );
}

export function Check(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4.5 12.5 4.7 4.7L19.5 6.9" strokeWidth="2.1" />
    </Icon>
  );
}

export function CheckCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m2.8 12.4 4.1 4.1 8.4-8.4" strokeWidth="1.9" />
      <path d="m9.7 16.5 1.5 1.5L20.5 8.7" strokeWidth="1.9" />
    </Icon>
  );
}

export function CheckCircle2(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" {...soft} />
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.2 2.7 2.7 5.3-5.6" strokeWidth="1.95" />
    </Icon>
  );
}

export function Sparkles(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.2 3.2c.8 4.7 2.3 6.2 7 7-4.7.8-6.2 2.3-7 7-.8-4.7-2.3-6.2-7-7 4.7-.8 6.2-2.3 7-7Z" {...soft} />
      <path d="M10.2 3.2c.8 4.7 2.3 6.2 7 7-4.7.8-6.2 2.3-7 7-.8-4.7-2.3-6.2-7-7 4.7-.8 6.2-2.3 7-7Z" />
      <path d={sparkPath} fill="currentColor" stroke="none" />
      <path d="M4.8 16.8c.3 1.9 1 2.6 2.9 2.9-1.9.3-2.6 1-2.9 2.9-.3-1.9-1-2.6-2.9-2.9 1.9-.3 2.6-1 2.9-2.9Z" fill="currentColor" fillOpacity=".6" stroke="none" />
    </Icon>
  );
}

export function Clock3(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" {...soft} />
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.8V12l3.6 2.2" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Coins(props: IconProps) {
  return (
    <Icon {...props}>
      <ellipse cx="9.2" cy="6.4" rx="5.6" ry="2.6" {...soft} />
      <ellipse cx="9.2" cy="6.4" rx="5.6" ry="2.6" />
      <path d="M3.6 6.4v4.2c0 1.4 2.5 2.5 5.6 2.5 1 0 1.9-.1 2.7-.3M3.6 10.6V15c0 1.4 2.5 2.5 5.6 2.5" />
      <ellipse cx="15.4" cy="15.2" rx="5.4" ry="2.5" {...softer} />
      <ellipse cx="15.4" cy="15.2" rx="5.4" ry="2.5" />
      <path d="M10 15.2v3.2c0 1.4 2.4 2.5 5.4 2.5s5.4-1.1 5.4-2.5v-3.2" />
      <path d="M15.4 13.8v2.8" strokeOpacity=".55" strokeWidth="1.35" />
    </Icon>
  );
}

export function Calculator(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4.4" y="2.6" width="15.2" height="18.8" rx="3.2" {...soft} />
      <rect x="4.4" y="2.6" width="15.2" height="18.8" rx="3.2" />
      <rect x="7.4" y="6.1" width="9.2" height="3.5" rx="1" fill="currentColor" fillOpacity=".2" />
      <path d="M7.8 13.2h.1M12 13.2h.1M16.2 13.2h.1M7.8 17.2h.1M12 17.2h.1M16.2 17.2h.1" strokeWidth="2.7" />
      <path d="M13.2 8h.1" strokeWidth="2.4" strokeOpacity=".6" />
    </Icon>
  );
}

export function TrendingUp(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 17.5 8.7 11l3.5 3.2L20.7 5" />
      <path d="M15 5h5.7v5.7" />
      <path d="M3 20.5h18" strokeOpacity=".35" />
      <path d="M4 16.2 8 12l3.4 3 5.2-6.2" stroke="currentColor" strokeOpacity=".25" strokeWidth="4.5" />
    </Icon>
  );
}

export function Copy(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="8.6" y="8.6" width="11.8" height="12" rx="2.6" {...soft} />
      <rect x="8.6" y="8.6" width="11.8" height="12" rx="2.6" />
      <path d="M15.6 5.6V5a2 2 0 0 0-2-2H5.8a2 2 0 0 0-2 2v9.4a2 2 0 0 0 2 2h.8" />
    </Icon>
  );
}

export function Fingerprint(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.4a8.6 8.6 0 0 1 8.6 8.6" />
      <path d="M3.4 12A8.6 8.6 0 0 1 12 3.4" />
      <path d="M6.3 17.8A8.6 8.6 0 0 1 3.4 12M20.6 12a8.6 8.6 0 0 1-2.9 5.8" />
      <path d="M7.3 19.8A8.5 8.5 0 0 1 5.4 16M18.5 14.7c0 1.8-.5 3.5-1.4 5.1" />
      <path d="M8.3 12a3.7 3.7 0 0 1 7.4 0c0 3.6-.7 5.8-1.5 8M15.7 12c0 1.2-.1 2.3-.2 3.3M9.6 12c0 2.7-.2 4.5-.7 6.2M12 8.3a3.7 3.7 0 0 0-3.7 3.7c0 3.8-.9 6.2-1.7 8" />
    </Icon>
  );
}

export function ShieldHalf(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 2.9 4.8 5.7v5.9c0 4.5 2.9 7.7 7.2 9.5 4.3-1.8 7.2-5 7.2-9.5V5.7L12 2.9Z" {...soft} />
      <path d="M12 2.9 4.8 5.7v5.9c0 4.5 2.9 7.7 7.2 9.5 4.3-1.8 7.2-5 7.2-9.5V5.7L12 2.9Z" />
      <path d="M12 5.9v14" strokeOpacity=".55" />
      <path d="m15.4 9.2-3.4 4.6h3.3l-2.7 4.3" fill="currentColor" stroke="none" fillOpacity=".65" />
    </Icon>
  );
}

export function ShieldCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 2.9 4.8 5.7v5.9c0 4.5 2.9 7.7 7.2 9.5 4.3-1.8 7.2-5 7.2-9.5V5.7L12 2.9Z" {...soft} />
      <path d="M12 2.9 4.8 5.7v5.9c0 4.5 2.9 7.7 7.2 9.5 4.3-1.8 7.2-5 7.2-9.5V5.7L12 2.9Z" />
      <path d="m8.4 11.9 2.5 2.5 4.8-5" strokeWidth="1.95" />
    </Icon>
  );
}

export function LockKeyhole(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4.2" y="10.2" width="15.6" height="11" rx="3.2" {...soft} />
      <rect x="4.2" y="10.2" width="15.6" height="11" rx="3.2" />
      <path d="M7.5 10.2V7.6a4.5 4.5 0 0 1 9 0v2.6" />
      <circle cx="12" cy="15" r="1.7" fill="currentColor" fillOpacity=".35" />
      <circle cx="12" cy="15" r="1.7" />
      <path d="M12 16.4v2" />
    </Icon>
  );
}

export function LogOut(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 4H6.2A2.2 2.2 0 0 0 4 6.2v11.6A2.2 2.2 0 0 0 6.2 20H10" />
      <path d="M9.4 12h11.2" strokeWidth="1.9" />
      <path d="m16.4 7.6 4.4 4.4-4.4 4.4" strokeWidth="1.9" />
      <path d="M4 12h3" strokeOpacity=".4" />
    </Icon>
  );
}

export function Menu(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.8" y="4" width="18.4" height="16" rx="4" {...soft} />
      <rect x="2.8" y="4" width="18.4" height="16" rx="4" />
      <path d="M7 9h10M7 12.2h7M7 15.4h10" strokeWidth="1.8" />
    </Icon>
  );
}

export function Wrench(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14.7 6.4a4.6 4.6 0 0 0-6 5.8L3.3 17.6a2.1 2.1 0 0 0 3 3l5.4-5.4a4.6 4.6 0 0 0 5.8-6l-2.8 2.8-2.6-.7-.7-2.6 2.3-2.3Z" {...soft} />
      <path d="M14.7 6.4a4.6 4.6 0 0 0-6 5.8L3.3 17.6a2.1 2.1 0 0 0 3 3l5.4-5.4a4.6 4.6 0 0 0 5.8-6l-2.8 2.8-2.6-.7-.7-2.6 2.3-2.3Z" />
      <circle cx="5.1" cy="18.9" r=".8" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Users(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9.2" cy="7.8" r="3.4" {...soft} />
      <circle cx="9.2" cy="7.8" r="3.4" />
      <path d="M2.8 20.2c0-3.3 2.9-5.6 6.4-5.6s6.4 2.3 6.4 5.6" />
      <path d="M16.2 4.8a3.4 3.4 0 0 1 0 6.2M17.8 14.9c2 .6 3.4 2.4 3.4 4.6" />
    </Icon>
  );
}

export function UserRound(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="8" r="4" {...soft} />
      <circle cx="12" cy="8" r="4" />
      <path d="M4.4 20.6c0-3.7 3.4-6.1 7.6-6.1s7.6 2.4 7.6 6.1" />
    </Icon>
  );
}

export const User = UserRound;

export function Gift(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.4" y="8.4" width="17.2" height="4.4" rx="1.4" {...soft} />
      <rect x="4.6" y="12.8" width="14.8" height="8.4" rx="2" />
      <rect x="3.4" y="8.4" width="17.2" height="4.4" rx="1.4" />
      <path d="M12 8.4v12.8" />
      <path d="M12 8.4C10.9 8.4 8.5 8 7.3 6.5 6.4 5.4 7 3.6 8.4 3.6c2 0 3.1 2.2 3.6 4.8ZM12 8.4c1.1 0 3.5-.4 4.7-1.9.9-1.1.3-2.9-1.1-2.9-2 0-3.1 2.2-3.6 4.8Z" />
      <circle cx="12" cy="11" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Download(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3v12M7.3 10.5 12 15.2l4.7-4.7" strokeWidth="1.9" />
      <path d="M4 17.5v1.3A2.2 2.2 0 0 0 6.2 21h11.6a2.2 2.2 0 0 0 2.2-2.2v-1.3" />
      <path d="M8 19h.1M16 19h.1" strokeWidth="2.5" strokeOpacity=".55" />
    </Icon>
  );
}

export function History(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4" />
      <path d="M3.5 4.2v4.2h4.2" />
      <path d="M12 7.8V12l3.2 2" strokeWidth="1.8" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" strokeOpacity=".3" strokeWidth="4" />
    </Icon>
  );
}

export function LayoutGrid(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.2" y="3.2" width="7.2" height="7.2" rx="2" {...soft} />
      <rect x="3.2" y="3.2" width="7.2" height="7.2" rx="2" />
      <rect x="13.6" y="3.2" width="7.2" height="7.2" rx="2" />
      <rect x="3.2" y="13.6" width="7.2" height="7.2" rx="2" />
      <rect x="13.6" y="13.6" width="7.2" height="7.2" rx="2" {...soft} />
      <rect x="13.6" y="13.6" width="7.2" height="7.2" rx="2" />
    </Icon>
  );
}

export function LifeBuoy(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" {...soft} />
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
      <path d="m5.6 5.6 3.7 3.7M18.4 5.6l-3.7 3.7M18.4 18.4l-3.7-3.7M5.6 18.4l3.7-3.7" />
    </Icon>
  );
}

export function Radio(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="2.3" {...soft} />
      <circle cx="12" cy="12" r="2.3" />
      <path d="M7.7 7.7a6.1 6.1 0 0 0 0 8.6M16.3 7.7a6.1 6.1 0 0 1 0 8.6M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8" strokeOpacity=".8" />
    </Icon>
  );
}

export function Banknote(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.4" y="5.8" width="19.2" height="12.4" rx="3" {...soft} />
      <rect x="2.4" y="5.8" width="19.2" height="12.4" rx="3" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M5.5 9.2v.1M18.5 14.8v.1M5.5 14.8v.1M18.5 9.2v.1" strokeWidth="2.4" />
    </Icon>
  );
}

export function Snowflake(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8" />
      <path d="m9.4 4.2 2.6 2 2.6-2M9.4 19.8l2.6-2 2.6 2M4.5 10.9l3.2-.6-.6-3.2M19.5 13.1l-3.2.6.6 3.2M19.5 10.9l-3.2-.6.6-3.2M4.5 13.1l3.2.6-.6 3.2" />
    </Icon>
  );
}

export function ChevronDown(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9 6 6 6-6" strokeWidth="1.9" />
    </Icon>
  );
}

export function ChevronRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 6 6 6-6 6" strokeWidth="1.9" />
    </Icon>
  );
}

export function Mail(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.8" y="4.8" width="18.4" height="14.4" rx="3.2" {...soft} />
      <rect x="2.8" y="4.8" width="18.4" height="14.4" rx="3.2" />
      <path d="m4.6 7.4 7.4 5.4 7.4-5.4" />
      <circle cx="18.3" cy="6.2" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Flag(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.4 21V3.6" />
      <path d="M5.4 4.2c4.5-1.9 8.7 1.9 13.2 0v9.4c-4.5 1.9-8.7-1.9-13.2 0V4.2Z" {...soft} />
      <path d="M5.4 4.2c4.5-1.9 8.7 1.9 13.2 0v9.4c-4.5 1.9-8.7-1.9-13.2 0V4.2Z" />
      <circle cx="5.4" cy="20.2" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Ban(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" {...soft} />
      <circle cx="12" cy="12" r="9" />
      <path d="m5.7 5.7 12.6 12.6" strokeWidth="2" />
    </Icon>
  );
}

export function ScrollText(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.2 3.4h10.4a2 2 0 0 1 2 2v13.2a2 2 0 0 1-2 2H7.4a2 2 0 0 1-2-2V3.4Z" {...soft} />
      <path d="M6.2 3.4h10.4a2 2 0 0 1 2 2v13.2a2 2 0 0 1-2 2H7.4a2 2 0 0 1-2-2V3.4Z" />
      <path d="M3.2 6.6h3M3.2 17.4h3M9.2 8.2h6.2M9.2 11.7h6.2M9.2 15.2h3.8" />
    </Icon>
  );
}

export function AlertTriangle(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.4 4.2 2.8 17.4A2 2 0 0 0 4.5 20.4h15a2 2 0 0 0 1.7-3L13.6 4.2a1.85 1.85 0 0 0-3.2 0Z" {...soft} />
      <path d="M10.4 4.2 2.8 17.4A2 2 0 0 0 4.5 20.4h15a2 2 0 0 0 1.7-3L13.6 4.2a1.85 1.85 0 0 0-3.2 0Z" />
      <path d="M12 9v4.6" strokeWidth="1.9" />
      <circle cx="12" cy="16.9" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Target(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.6" {...soft} />
      <circle cx="12" cy="12" r="8.6" />
      <circle cx="12" cy="12" r="4.7" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3" />
    </Icon>
  );
}

export function Star(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L2.9 9.6l6.3-.9L12 3Z" {...soft} />
      <path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L2.9 9.6l6.3-.9L12 3Z" />
    </Icon>
  );
}

export function Medal(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m8 2.8 4 7.2 4-7.2" />
      <circle cx="12" cy="14.6" r="6.2" {...soft} />
      <circle cx="12" cy="14.6" r="6.2" />
      <path d="m12 11.3 1.1 2.2 2.4.35-1.75 1.7.4 2.4L12 16.85 10.25 18l.4-2.4-1.75-1.7 2.4-.35L12 11.3Z" fill="currentColor" fillOpacity=".4" strokeWidth="1.3" />
    </Icon>
  );
}

export function CalendarCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.2" y="4.8" width="17.6" height="16" rx="3.4" {...soft} />
      <rect x="3.2" y="4.8" width="17.6" height="16" rx="3.4" />
      <path d="M7.6 2.8v4M16.4 2.8v4M3.2 9.6h17.6" />
      <path d="m8.6 14.8 2.3 2.3 4.4-4.5" strokeWidth="1.8" />
    </Icon>
  );
}

export function ExternalLink(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13.2 4H20v6.8" />
      <path d="M20 4 10.4 13.6" strokeWidth="1.9" />
      <path d="M18.2 14.2v3.6a2.4 2.4 0 0 1-2.4 2.4H6.2a2.4 2.4 0 0 1-2.4-2.4V8.2a2.4 2.4 0 0 1 2.4-2.4h3.6" />
    </Icon>
  );
}

export function MoreHorizontal(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.8" y="7" width="18.4" height="10" rx="5" {...soft} />
      <circle cx="7.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Trash2(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.4 6.6h15.2M9.2 6.6V4.4a1.4 1.4 0 0 1 1.4-1.4h2.8a1.4 1.4 0 0 1 1.4 1.4v2.2" />
      <path d="m6.4 6.6.8 12.2a2.2 2.2 0 0 0 2.2 2h5.2a2.2 2.2 0 0 0 2.2-2l.8-12.2" {...soft} />
      <path d="m6.4 6.6.8 12.2a2.2 2.2 0 0 0 2.2 2h5.2a2.2 2.2 0 0 0 2.2-2l.8-12.2" />
      <path d="M10 10.8v5.6M14 10.8v5.6" />
    </Icon>
  );
}

export function Eye(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.4 12S5.8 5.4 12 5.4 21.6 12 21.6 12 18.2 18.6 12 18.6 2.4 12 2.4 12Z" {...soft} />
      <path d="M2.4 12S5.8 5.4 12 5.4 21.6 12 21.6 12 18.2 18.6 12 18.6 2.4 12 2.4 12Z" />
      <circle cx="12" cy="12" r="3.1" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function EyeOff(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.6 3.6 20.4 20.4" strokeWidth="1.9" />
      <path d="M9.8 5.8A9.7 9.7 0 0 1 12 5.4c6.2 0 9.6 6.6 9.6 6.6a17 17 0 0 1-3.3 4.2M14.6 18a9.2 9.2 0 0 1-2.6.6C5.8 18.6 2.4 12 2.4 12a17.5 17.5 0 0 1 3.7-4.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </Icon>
  );
}

export function Lock(props: IconProps) {
  return <LockKeyhole {...props} />;
}

export function Send(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20.6 3.4 10.2 13.8M20.6 3.4l-6.1 17.2-4.3-6.8-6.8-4.3 17.2-6.1Z" {...soft} />
      <path d="M20.6 3.4 10.2 13.8M20.6 3.4l-6.1 17.2-4.3-6.8-6.8-4.3 17.2-6.1Z" />
    </Icon>
  );
}

export function Play(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.8" y="3.6" width="18.4" height="16.8" rx="4.6" {...soft} />
      <rect x="2.8" y="3.6" width="18.4" height="16.8" rx="4.6" />
      <path d="M9.8 7.8v8.4l6.8-4.2-6.8-4.2Z" fill="currentColor" fillOpacity=".22" />
      <path d="M9.8 7.8v8.4l6.8-4.2-6.8-4.2Z" strokeWidth="1.7" />
    </Icon>
  );
}

export * from 'lucide-react';
