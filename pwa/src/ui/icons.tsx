interface IconProps {
  size?: number;
  className?: string;
}

function Svg({ d, size = 24, className }: IconProps & { d: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}

export function IconPill({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"
    />
  );
}

export function IconClock({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"
    />
  );
}

export function IconHistory({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"
    />
  );
}

export function IconTune({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z"
    />
  );
}

export function IconPlus({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />;
}

export function IconEdit({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"
    />
  );
}

export function IconChevronRight({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />;
}

export function IconTrash({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM8 9h8v10H8V9zm7.5-5l-1-1h-5l-1 1H5v2h14V4z"
    />
  );
}

export function IconWarning({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" />;
}

export function IconUpload({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z" />;
}

export function IconDownload({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />;
}

export function IconLock({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"
    />
  );
}

export function IconRefresh({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"
    />
  );
}

export function IconBack({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />;
}

export function IconX({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
    />
  );
}

export function IconCheck({ size = 24, className }: IconProps) {
  return <Svg size={size} className={className} d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />;
}

export function IconCancel({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.59-13L12 10.59 8.41 7 7 8.41 10.59 12 7 15.59 8.41 17 12 13.41 15.59 17 17 15.59 13.41 12 17 8.41z"
    />
  );
}

export function IconEventAvailable({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M16.53 11.06L15.47 10l-4.88 4.88-2.12-2.12-1.06 1.06L10.59 17l5.94-5.94zM19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z"
    />
  );
}

export function IconBell({ size = 24, className }: IconProps) {
  return (
    <Svg
      size={size}
      className={className}
      d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"
    />
  );
}
