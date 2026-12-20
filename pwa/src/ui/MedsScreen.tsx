import type { Medication } from '../domain/models';
import { hhmm } from '../domain/models';
import { activeDays, nextOccurrenceFor } from '../domain/schedule';
import { useApp } from '../state/AppContext';
import { Panel, StatusPill } from './components';
import { addDays, formatDayMonth, formatIn, formatTime, sameDay, startOfDay, weekdayShortLabel } from './format';
import { IconEdit, IconPill } from './icons';

function isoWeekday(day: Date): number {
  return day.getDay() === 0 ? 7 : day.getDay();
}

export function MedsScreen({ onEditMed }: { onEditMed: (med: Medication) => void }) {
  const { meds, logs, now, t } = useApp();
  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{t('navMeds')}</h1>
          <div className="page-subtitle">
            {t('medsAllPrefix')} · {meds.length}
          </div>
        </div>
      </header>

      {meds.length === 0 ? (
        <div className="empty-state" style={{ paddingTop: 70 }}>
          <IconPill size={64} className="accent-green" />
          <div className="empty-title">{t('medsEmptyTitle')}</div>
          <div className="empty-hint">{t('medsEmptyHint')}</div>
        </div>
      ) : (
        <div style={{ marginTop: 14 }}>
          {meds.map((med) => (
            <div key={med.id} style={{ marginBottom: 10 }}>
              <MedCard med={med} logs={logs} now={now} onEdit={() => onEditMed(med)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MedCard({
  med,
  logs,
  now,
  onEdit,
}: {
  med: Medication;
  logs: Parameters<typeof nextOccurrenceFor>[2];
  now: number;
  onEdit: () => void;
}) {
  const { t, lang } = useApp();
  const days = activeDays(med);
  const next = nextOccurrenceFor(med, new Date(now), logs);
  const today = startOfDay(new Date(now));

  const nextDateLabel = (at: Date): string => {
    const day = startOfDay(at);
    let dayPart: string;
    if (sameDay(day, today)) {
      dayPart = t('today');
    } else if (sameDay(day, addDays(today, 1))) {
      dayPart = t('tomorrow');
    } else {
      dayPart = `${weekdayShortLabel(t, isoWeekday(at))}, ${formatDayMonth(t, lang, at)}`;
    }
    return `${dayPart}, ${formatTime(at)}`;
  };

  return (
    <Panel className="med-card" onClick={onEdit}>
      <div className="med-head">
        <div className="med-icon">
          <IconPill size={22} />
        </div>
        <div className="med-main">
          <div className="med-name">{med.name}</div>
          {med.dose ? <div className="med-dose">{med.dose}</div> : null}
        </div>
        <span className="green-dark med-edit">
          <IconEdit size={21} />
        </span>
      </div>

      <div className="chip-wrap" style={{ marginTop: 12, gap: 6 }}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <span key={d} className={days.includes(d) ? 'day-chip active' : 'day-chip'}>
            {weekdayShortLabel(t, d)}
          </span>
        ))}
      </div>

      <div className="chip-wrap" style={{ marginTop: 10, gap: 6 }}>
        {med.times.map((tm) => (
          <span key={tm} className="time-chip">
            {hhmm(tm)}
          </span>
        ))}
      </div>

      <div className="divider" style={{ marginTop: 12 }} />

      <div className="med-footer">
        {next === null ? (
          <span className="med-footer-empty">{t('medsNoUpcoming')}</span>
        ) : (
          <>
            <span className="med-footer-text">
              {t('widgetNext')}: {nextDateLabel(next.at)}
            </span>
            <StatusPill text={formatIn(t, next.at.getTime() - now)} variant="green" />
          </>
        )}
      </div>
    </Panel>
  );
}
