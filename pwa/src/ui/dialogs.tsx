import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { dateKey, hhmm } from '../domain/models';
import { formatDate, formatTime, parseDateKey, soundTitle } from './format';
import { Modal } from './components';
import { IconCancel, IconCheck } from './icons';

export function ConfirmDialog({
  title,
  body,
  cancelLabel,
  confirmLabel,
  danger = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  cancelLabel: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      actions={
        <>
          <button type="button" className="btn btn-text" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-text${danger ? ' btn-danger-text' : ''}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="dialog-text">{body}</div>
    </Modal>
  );
}

export function OptionDialog<T extends string | number>({
  title,
  current,
  options,
  onSelect,
  onClose,
}: {
  title: string;
  current: T;
  options: { value: T; label: string }[];
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="option-list">
        {options.map((opt) => (
          <button
            key={String(opt.value)}
            type="button"
            className="option-row"
            onClick={() => {
              onSelect(opt.value);
              onClose();
            }}
          >
            <span>{opt.label}</span>
            {opt.value === current ? <IconCheck size={22} className="option-check" /> : null}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function PreAlertsDialog({
  current,
  onApply,
  onClose,
}: {
  current: number[];
  onApply: (value: number[]) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const [selected, setSelected] = useState<Set<number>>(() => new Set(current));
  const options = [30, 15, 10, 5, 1];
  return (
    <Modal
      title={t('preAlertsLabel')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-text" onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn btn-text"
            onClick={() => {
              onApply([...selected].sort((a, b) => b - a));
              onClose();
            }}
          >
            {t('ok')}
          </button>
        </>
      }
    >
      <div className="chip-wrap">
        {options.map((m) => {
          const on = selected.has(m);
          return (
            <button
              key={m}
              type="button"
              className={`chip${on ? ' chip-active' : ''}`}
              onClick={() => {
                setSelected((prev) => {
                  const next = new Set(prev);
                  if (on) next.delete(m);
                  else next.add(m);
                  return next;
                });
              }}
            >
              {m} {t('minutesShort')}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function SoundDialog({
  current,
  onPick,
  onClose,
}: {
  current: string;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const options: { value: string; label: string }[] = [
    { value: 'bell', label: t('soundBell') },
    { value: 'chime', label: t('soundChime') },
  ];
  if (current !== 'bell' && current !== 'chime') {
    options.push({ value: current, label: `${t('customSoundLabel')}: ${soundTitle(current, t)}` });
  }
  return (
    <Modal title={t('soundPickTitle')} onClose={onClose}>
      <div className="option-list">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className="option-row"
            onClick={() => {
              onPick(opt.value);
              onClose();
            }}
          >
            <span>{opt.label}</span>
            {opt.value === current ? <IconCheck size={22} className="option-check" /> : null}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function TimeDialog({
  initialMinutes,
  onPick,
  onClose,
}: {
  initialMinutes: number;
  onPick: (minutes: number) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const [value, setValue] = useState(hhmm(initialMinutes));
  const apply = () => {
    const parts = value.split(':');
    const h = Number.parseInt(parts[0] ?? '', 10);
    const m = Number.parseInt(parts[1] ?? '', 10);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return;
    onPick(h * 60 + m);
    onClose();
  };
  return (
    <Modal
      title={t('fieldTimes')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-text" onClick={onClose}>
            {t('cancel')}
          </button>
          <button type="button" className="btn btn-text" onClick={apply}>
            {t('ok')}
          </button>
        </>
      }
    >
      <input
        type="time"
        className="native-input"
        value={value}
        step={60}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
      />
    </Modal>
  );
}

export function DateDialog({
  initialDateKey,
  onPick,
  onClose,
}: {
  initialDateKey: string | null;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const initial = parseDateKey(initialDateKey) ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const [value, setValue] = useState(dateKey(initial));
  return (
    <Modal
      title={t('pickDate')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-text" onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn btn-text"
            onClick={() => {
              if (value) {
                onPick(value);
                onClose();
              }
            }}
          >
            {t('ok')}
          </button>
        </>
      }
    >
      <input
        type="date"
        className="native-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="dialog-note">{formatDate(parseDateKey(value) ?? initial)}</div>
    </Modal>
  );
}

export function StatusDialog({
  currentTime,
  medName,
  onPick,
  onClose,
}: {
  currentTime: Date;
  medName: string;
  onPick: (status: 'taken' | 'skipped') => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  return (
    <Modal title={t('changeStatusTitle')} onClose={onClose}>
      <div className="dialog-sub">
        {formatTime(currentTime)} · {medName}
      </div>
      <div className="option-list">
        <button
          type="button"
          className="option-row option-row-start"
          onClick={() => {
            onPick('taken');
            onClose();
          }}
        >
          <span className="row-icon-green">
            <IconCheck size={22} />
          </span>
          <span>{t('editMarkTaken')}</span>
        </button>
        <button
          type="button"
          className="option-row option-row-start"
          onClick={() => {
            onPick('skipped');
            onClose();
          }}
        >
          <span className="row-icon-red">
            <IconCancel size={22} />
          </span>
          <span>{t('editMarkSkipped')}</span>
        </button>
      </div>
    </Modal>
  );
}
