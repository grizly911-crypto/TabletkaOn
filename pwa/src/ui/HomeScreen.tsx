import { useApp } from '../state/AppContext';
import type { Medication, Occurrence } from '../domain/models';
import { hhmm } from '../domain/models';
import { isResolved, occurrencesBetween } from '../domain/schedule';
import { Panel, SectionLabel, StatusPill } from './components';
import {
  addDays,
  formatDate,
  formatDayMonth,
  formatIn,
  formatTime,
  sameDay,
  startOfDay,
  weekdayFullLabel,
} from './format';
import { IconChevronRight, IconEdit, IconEventAvailable, IconPill, IconWarning } from './icons';

function isoWeekday(day: Date): number {
  return day.getDay() === 0 ? 7 : day.getDay();
}

export function HomeScreen({
  onOpenSettings,
  onEditMed,
}: {
  onOpenSettings: () => void;
  onEditMed: (med: Medication) => void;
}) {
  const { meds, logs, now, t, notifPerm, markOccurrence } = useApp();
  const nowDate = new Date(now);
  const today = startOfDay(nowDate);

  const isReal = (occ: Occurrence) => occ.med.createdAt <= 0 || occ.at.getTime() >= occ.med.createdAt;

  const dayEnd = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 23, 59, 59, 999);
  const todayOccs = occurrencesBetween(meds, today, dayEnd);
  const overdue = todayOccs.filter((o) => isReal(o) && o.at.getTime() <= now && !isResolved(o, logs));

  const upcoming = occurrencesBetween(meds, new Date(now + 1000), new Date(now + 48 * 60 * 60 * 1000)).filter(
    (o) => isReal(o) && !isResolved(o, logs),
  );

  const next = upcoming[0];
  const rest = upcoming.slice(1, 7);

  const headersAndRows: { day: Date; first: boolean }[] = [];
  let lastDay: Date | null = null;
  for (const occ of rest) {
    const day = startOfDay(occ.at);
    const isNew = lastDay === null || !sameDay(day, lastDay);
    if (isNew) lastDay = day;
    headersAndRows.push({ day, first: isNew });
  }

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{t('appName')}</h1>
          <div className="page-subtitle">{formatDate(nowDate)}</div>
        </div>
        <IconPill size={32} className="accent-green" />
      </header>

      {notifPerm !== 'granted' ? (
        <div style={{ marginTop: 14 }}>
          <Panel tone="red" onClick={onOpenSettings} className="banner">
            <IconWarning size={24} />
            <span className="banner-text">{t('pwaBanner')}</span>
            <IconChevronRight size={22} />
          </Panel>
        </div>
      ) : null}

      {meds.length === 0 ? (
        <div className="empty-state" style={{ paddingTop: 70 }}>
          <IconEventAvailable size={64} className="accent-green" />
          <div className="empty-title">{t('homeNoMeds')}</div>
          <div className="empty-hint">{t('homeNoMedsHint')}</div>
        </div>
      ) : (
        <>
          {overdue.map((occ) => (
            <div key={occ.key} style={{ marginTop: 14 }}>
              <OverdueCard
                occ={occ}
                onTaken={() => void markOccurrence(occ, 'taken')}
                onSkipped={() => void markOccurrence(occ, 'skipped')}
              />
            </div>
          ))}

          <SectionLabel text={t('homeUpcoming')} />

          {!next ? (
            <Panel>
              <div className="empty-inline">{t('homeNoMeds')}</div>
            </Panel>
          ) : (
            <>
              <NextCard occ={next} nowMs={now} onEdit={() => onEditMed(next.med)} />
              {rest.map((occ, idx) => {
                const info = headersAndRows[idx];
                return (
                  <div key={occ.key}>
                    {info?.first ? (
                      <DateHeader day={info.day} today={today} />
                    ) : null}
                    <div style={{ marginBottom: 10 }}>
                      <Panel className="dose-row" onClick={() => onEditMed(occ.med)}>
                        <div className="dose-time">{formatTime(occ.at)}</div>
                        <div className="dose-main">
                          <div className="dose-name">{occ.med.name}</div>
                          {occ.med.dose ? <div className="dose-sub">{occ.med.dose}</div> : null}
                        </div>
                        <IconChevronRight size={22} className="muted" />
                      </Panel>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </>
      )}
    </div>
  );
}

function DateHeader({ day, today }: { day: Date; today: Date }) {
  const { t, lang } = useApp();
  const isToday = sameDay(day, today);
  const isTomorrow = sameDay(day, addDays(today, 1));
  const main = isToday ? t('today') : isTomorrow ? t('tomorrow') : weekdayFullLabel(t, isoWeekday(day));
  return (
    <div className="date-header">
      <span className={isToday ? 'date-header-main today' : 'date-header-main'}>{main}</span>
      <span className="date-header-sub">{formatDayMonth(t, lang, day)}</span>
    </div>
  );
}

function OverdueCard({
  occ,
  onTaken,
  onSkipped,
}: {
  occ: Occurrence;
  onTaken: () => void;
  onSkipped: () => void;
}) {
  const { t } = useApp();
  return (
    <Panel tone="red">
      <div className="row-between">
        <StatusPill text={`${t('overduePrefix')} · ${formatTime(occ.at)}`} variant="red-outline" />
        {occ.med.dose ? <span className="overdue-dose">{occ.med.dose}</span> : null}
      </div>
      <div className="overdue-name">{occ.med.name}</div>
      {occ.med.note ? <div className="overdue-note">{occ.med.note}</div> : null}
      <div className="btn-row" style={{ marginTop: 14 }}>
        <button type="button" className="btn btn-filled" onClick={onTaken}>
          {t('taken')}
        </button>
        <button type="button" className="btn btn-outlined" onClick={onSkipped}>
          {t('skipped')}
        </button>
      </div>
    </Panel>
  );
}

function NextCard({ occ, nowMs, onEdit }: { occ: Occurrence; nowMs: number; onEdit: () => void }) {
  const { t } = useApp();
  const diff = occ.at.getTime() - nowMs;
  const meta = [occ.med.dose, occ.med.note].filter(Boolean).join(' · ');
  return (
    <Panel tone="green" className="next-card">
      <div className="row-between">
        <StatusPill text={formatIn(t, diff)} variant="green-outline" />
        <span className="next-time">{formatTime(occ.at)}</span>
      </div>
      <div className="next-name-row">
        <div className="next-name">{occ.med.name}</div>
        <button type="button" className="icon-btn green-dark" onClick={onEdit} aria-label={t('formEditTitle')}>
          <IconEdit size={22} />
        </button>
      </div>
      {meta ? <div className="next-meta">{meta}</div> : null}
      <div className="chip-wrap" style={{ marginTop: 14 }}>
        {occ.med.times.map((tm) => (
          <span key={tm} className={tm === occ.timeMin ? 'time-chip time-chip-active' : 'time-chip'}>
            {hhmm(tm)}
          </span>
        ))}
      </div>
    </Panel>
  );
}
