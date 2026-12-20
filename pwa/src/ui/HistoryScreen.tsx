import { useState } from 'react';
import type { DoseLog, Occurrence } from '../domain/models';
import { isResolved, latestLogFor, occurrencesBetween } from '../domain/schedule';
import { useApp } from '../state/AppContext';
import { Panel, SectionLabel, StatusPill, type PillVariant } from './components';
import { StatusDialog } from './dialogs';
import { addDays, formatDate, formatTime, sameDay, startOfDay } from './format';
import { IconHistory } from './icons';

interface HistoryRow {
  occ: Occurrence;
  status: 'taken' | 'skipped' | 'snoozed' | 'pending' | 'noMark';
  log: DoseLog | null;
}

interface DayGroup {
  day: Date;
  rows: HistoryRow[];
}

export function HistoryScreen() {
  const { meds, logs, now, t, markOccurrence } = useApp();
  const [filterMedId, setFilterMedId] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<Occurrence | null>(null);

  const nowDate = new Date(now);
  const today = startOfDay(nowDate);

  const groups: DayGroup[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = addDays(today, -i);
    const dayStart = startOfDay(day);
    const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
    const occs = occurrencesBetween(meds, dayStart, dayEnd);
    const rows: HistoryRow[] = [];
    for (const occ of occs) {
      if (occ.med.createdAt > 0 && occ.at.getTime() < occ.med.createdAt) continue;
      const last = latestLogFor(occ.key, logs);
      let status: HistoryRow['status'];
      if (occ.at.getTime() > now) {
        status = isResolved(occ, logs) && last ? (last.status as HistoryRow['status']) : 'pending';
      } else if (!last) {
        status = 'noMark';
      } else if (last.status === 'taken' || last.status === 'skipped') {
        status = last.status;
      } else if (last.status === 'snoozed') {
        status = last.snoozedTo !== null && last.snoozedTo > now ? 'snoozed' : 'noMark';
      } else {
        status = 'noMark';
      }
      rows.push({ occ, status, log: last });
    }
    groups.push({ day, rows });
  }

  let taken = 0;
  let missed = 0;
  for (const g of groups) {
    for (const row of g.rows) {
      if (row.occ.at.getTime() > now) continue;
      if (row.status === 'taken') taken++;
      else missed++;
    }
  }
  const total = taken + missed;
  const percent = total === 0 ? 0 : Math.round((taken * 100) / total);

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{t('navHistory')}</h1>
          <div className="page-subtitle">{t('historySubtitle')}</div>
        </div>
      </header>

      <div style={{ marginTop: 16 }}>
        <Panel>
          <div className="stat-row">
            <div className="stat-percent">{percent}%</div>
            <div className="stat-lines">
              <div className="stat-taken">
                {taken} {t('statTaken')}
              </div>
              <div className="stat-missed">
                {missed} {t('statMissed')}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <div style={{ marginTop: 14 }} className="chip-wrap">
        <button
          type="button"
          className={filterMedId === null ? 'filter-chip active' : 'filter-chip'}
          onClick={() => setFilterMedId(null)}
        >
          {t('allFilter')}
        </button>
        {meds.map((m) => (
          <button
            key={m.id}
            type="button"
            className={filterMedId === m.id ? 'filter-chip active' : 'filter-chip'}
            onClick={() => setFilterMedId(m.id)}
          >
            {m.name}
          </button>
        ))}
      </div>

      {meds.length === 0 ? (
        <div className="empty-state" style={{ paddingTop: 60 }}>
          <IconHistory size={64} className="accent-green" />
          <div className="empty-title">{t('noHistory')}</div>
          <div className="empty-hint">{t('historyHint')}</div>
        </div>
      ) : (
        <>
          {[...groups].reverse().map((g) => {
            const rows = g.rows.filter((r) => filterMedId === null || r.occ.med.id === filterMedId);
            if (rows.length === 0) return null;
            return (
              <div key={g.day.getTime()}>
                <SectionLabel text={dayLabel(g.day, today, t)} />
                <Panel className="history-panel">
                  {rows.map((row) => (
                    <HistoryTile
                      key={row.occ.key}
                      row={row}
                      onTap={row.occ.at.getTime() > now ? undefined : () => setStatusTarget(row.occ)}
                    />
                  ))}
                </Panel>
              </div>
            );
          })}
          <div className="hint-center" style={{ marginTop: 14 }}>
            {t('historyHint')}
          </div>
        </>
      )}

      {statusTarget ? (
        <StatusDialog
          currentTime={statusTarget.at}
          medName={statusTarget.med.name}
          onPick={(status) => void markOccurrence(statusTarget, status)}
          onClose={() => setStatusTarget(null)}
        />
      ) : null}
    </div>
  );
}

function dayLabel(day: Date, today: Date, t: ReturnType<typeof useApp>['t']): string {
  if (sameDay(day, today)) return t('today');
  if (sameDay(day, addDays(today, -1))) return t('yesterday');
  return formatDate(day);
}

function pillForStatus(status: HistoryRow['status']): { textKey: Parameters<ReturnType<typeof useApp>['t']>[0]; variant: PillVariant } {
  switch (status) {
    case 'taken':
      return { textKey: 'statusTaken', variant: 'green' };
    case 'skipped':
      return { textKey: 'statusSkipped', variant: 'red' };
    case 'snoozed':
      return { textKey: 'statusSnoozed', variant: 'amber' };
    case 'pending':
      return { textKey: 'statusPending', variant: 'green-outline' };
    default:
      return { textKey: 'statusNoMark', variant: 'red' };
  }
}

function HistoryTile({ row, onTap }: { row: HistoryRow; onTap?: () => void }) {
  const { t } = useApp();
  const { occ, status, log } = row;
  const pill = pillForStatus(status);
  let sub: string | null = null;
  if (status === 'taken') {
    if (log) sub = `${t('takenAtPrefix')} ${formatTime(new Date(log.actedAt))}`;
  } else if (status === 'snoozed') {
    if (log && log.snoozedTo !== null) sub = `${t('snoozedUntilPrefix')} ${formatTime(new Date(log.snoozedTo))}`;
  } else if (status === 'pending') {
    sub = t('expected');
  } else {
    sub = t('notMarked');
  }
  const content = (
    <>
      <div className="history-time">{formatTime(occ.at)}</div>
      <div className="history-main">
        <div className="history-name">{[occ.med.name, occ.med.dose].filter(Boolean).join(' · ')}</div>
        {sub ? <div className="history-sub">{sub}</div> : null}
      </div>
      <StatusPill text={t(pill.textKey)} variant={pill.variant} />
    </>
  );
  if (!onTap) return <div className="history-tile">{content}</div>;
  return (
    <div
      className="history-tile history-tile-click"
      role="button"
      tabIndex={0}
      onClick={onTap}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap();
        }
      }}
    >
      {content}
    </div>
  );
}
