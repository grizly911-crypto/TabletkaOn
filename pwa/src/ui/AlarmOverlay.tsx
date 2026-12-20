import { hhmm } from '../domain/models';
import { useApp } from '../state/AppContext';
import { StatusPill } from './components';
import { formatTime } from './format';

export function AlarmOverlay() {
  const { alarm, alarmAction, t } = useApp();
  if (!alarm) return null;
  const meta = [alarm.med.dose, alarm.med.note].filter(Boolean).join(' · ');
  const ringingNote = alarm.med.repeatMin > 0 ? t('alarmRingingNote') : t('alarmRingingNoteOnce');
  const snoozeLabel = `${t('alarmSnoozePrefix')} ${alarm.med.snoozeMin} ${t('alarmSnoozeSuffix')}`;
  return (
    <div className="alarm-screen" role="dialog" aria-modal="true" aria-label={t('alarmBadge')}>
      <div className="alarm-top">
        <StatusPill text={t('alarmBadge')} variant="red" />
        <div className="alarm-time">{formatTime(alarm.at)}</div>
      </div>
      <div className="alarm-name">{alarm.med.name}</div>
      {meta ? <div className="alarm-meta">{meta}</div> : null}
      <div className="alarm-schedule">
        <div className="alarm-schedule-label">{t('alarmSchedulePrefix')}</div>
        <div className="chip-wrap" style={{ marginTop: 8 }}>
          {alarm.med.times.map((tm) => (
            <span key={tm} className={tm === alarm.timeMin ? 'time-chip time-chip-active' : 'time-chip'}>
              {hhmm(tm)}
            </span>
          ))}
        </div>
      </div>
      <div className="alarm-note">{ringingNote}</div>
      <div className="alarm-actions">
        <button type="button" className="btn btn-filled" onClick={() => void alarmAction('taken')}>
          {t('alarmTaken')}
        </button>
        <button type="button" className="btn btn-outlined" onClick={() => void alarmAction('snoozed')}>
          {snoozeLabel}
        </button>
        <button type="button" className="btn btn-outlined btn-skip" onClick={() => void alarmAction('skipped')}>
          {t('alarmSkip')}
        </button>
      </div>
    </div>
  );
}
