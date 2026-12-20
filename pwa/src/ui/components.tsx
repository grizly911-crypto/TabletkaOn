import type { ReactNode } from 'react';
import { IconChevronRight, IconX } from './icons';

type PanelTone = 'green' | 'red';

export function Panel({
  children,
  className = '',
  tone,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  tone?: PanelTone;
  onClick?: () => void;
}) {
  const cls = [
    'panel',
    tone === 'green' ? 'panel-green' : '',
    tone === 'red' ? 'panel-red' : '',
    onClick ? 'panel-click' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  if (onClick) {
    return (
      <div
        className={cls}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
      >
        {children}
      </div>
    );
  }
  return <div className={cls}>{children}</div>;
}

export function SectionLabel({ text }: { text: string }) {
  return <div className="section-label">{text.toUpperCase()}</div>;
}

export type PillVariant = 'green' | 'green-outline' | 'red' | 'red-outline' | 'amber';

export function StatusPill({ text, variant = 'green' }: { text: string; variant?: PillVariant }) {
  return <span className={`pill pill-${variant}`}>{text}</span>;
}

export function Divider() {
  return <div className="divider" />;
}

export function SetRow({
  title,
  value,
  hint,
  trailing,
  onClick,
}: {
  title: string;
  value?: string;
  hint?: string;
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="set-row-main">
        <span className="set-row-title">{title}</span>
        {hint ? <span className="set-row-hint">{hint}</span> : null}
      </span>
      {value ? <span className="set-row-value">{value}</span> : null}
      {trailing}
      {onClick && !trailing ? (
        <span className="set-row-chevron">
          <IconChevronRight size={22} />
        </span>
      ) : null}
    </>
  );
  if (onClick) {
    return (
      <div
        className="set-row set-row-click"
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
      >
        {inner}
      </div>
    );
  }
  return <div className="set-row">{inner}</div>;
}

export function Modal({
  title,
  children,
  actions,
  onClose,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <IconX size={22} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {actions ? <div className="modal-actions">{actions}</div> : null}
      </div>
    </div>
  );
}
