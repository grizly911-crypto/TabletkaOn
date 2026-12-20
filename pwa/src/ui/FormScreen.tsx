import { useState } from 'react';
import { ALL_WEEKDAYS, dateKey, hhmm, newId, type Medication } from '../domain/models';
import { useApp } from '../state/AppContext';
import { Divider, Panel, SectionLabel, SetRow } from './components';
import {
  ConfirmDialog,
  DateDialog,
  OptionDialog,
  PreAlertsDialog,
  SoundDialog,
  TimeDialog,
} from './dialogs';
import { addDays, formatDate, parseDateKey, soundTitle, weekdayShortLabel } from './format';
import { IconBack, IconPlus, IconTrash, IconX } from './icons';

type FormDialog =
  | { type: 'time' }
  | { type: 'date' }
  | { type: 'sound' }
  | { type: 'preAlerts' }
  | { type: 'duration' }
  | { type: 'repeat' }
  | { type: 'snooze' }
  | { type: 'delete' }
  | null;

export function FormScreen({ med, onClose }: { med: Medication | null; onClose: () => void }) {
  const { settings: defaults, saveMedication, deleteMedication, toast, t } = useApp();
  const isEdit = med !== null;

  const [name, setName] = useState(med?.name ?? '');
  const [dose, setDose] = useState(med?.dose ?? '');
  const [note, setNote] = useState(med?.note ?? '');
  const [times, setTimes] = useState<number[]>(() => [...(med?.times ?? [])]);
  const [weekdays, setWeekdays] = useState<Set<number>>(
    () => new Set(med && med.weekdays.length > 0 ? med.weekdays : ALL_WEEKDAYS),
  );
  const [limitCourse, setLimitCourse] = useState<boolean>(() => Boolean(med?.endsOn && med.endsOn.length > 0));
  const [endsOn, setEndsOn] = useState<string | null>(med?.endsOn ?? null);
  const [sound, setSound] = useState(med?.sound ?? defaults.sound);
  const [preAlerts, setPreAlerts] = useState<number[]>(med?.preAlerts ?? defaults.preAlerts);
  const [durationSec, setDurationSec] = useState(med?.durationSec ?? defaults.durationSec);
  const [repeatMin, setRepeatMin] = useState(med?.repeatMin ?? defaults.repeatMin);
  const [snoozeMin, setSnoozeMin] = useState(med?.snoozeMin ?? defaults.snoozeMin);
  const [dialog, setDialog] = useState<FormDialog>(null);

  const preText = preAlerts.length === 0 ? '—' : preAlerts.map((m) => `${m} ${t('minutesShort')}`).join(', ');
  const repeatText = repeatMin <= 0 ? t('noRepeat') : `${t('everyMinutesPrefix')} ${repeatMin} ${t('minutesShort')}`;

  const toggleLimit = () => {
    const next = !limitCourse;
    setLimitCourse(next);
    if (next && !endsOn) setEndsOn(dateKey(addDays(new Date(), 7)));
  };

  const toggleWeekday = (day: number) => {
    if (weekdays.has(day)) {
      if (weekdays.size === 1) {
        toast(t('errorWeekdays'));
        return;
      }
      const next = new Set(weekdays);
      next.delete(day);
      setWeekdays(next);
    } else {
      setWeekdays(new Set(weekdays).add(day));
    }
  };

  const addTime = (minutes: number) => {
    if (times.includes(minutes)) return;
    setTimes([...times, minutes].sort((a, b) => a - b));
  };

  const save = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast(t('errorName'));
      return;
    }
    if (times.length === 0) {
      toast(t('errorTime'));
      return;
    }
    if (weekdays.size === 0) {
      toast(t('errorWeekdays'));
      return;
    }
    const sortedTimes = [...times].sort((a, b) => a - b);
    const sortedWeekdays = [...weekdays].sort((a, b) => a - b);
    const finalEndsOn = limitCourse && endsOn ? endsOn : null;
    if (med) {
      await saveMedication({
        ...med,
        name: trimmedName,
        dose: dose.trim(),
        note: note.trim(),
        times: sortedTimes,
        weekdays: sortedWeekdays,
        preAlerts,
        durationSec,
        repeatMin,
        snoozeMin,
        sound,
        endsOn: finalEndsOn,
      });
    } else {
      await saveMedication({
        id: newId(),
        name: trimmedName,
        dose: dose.trim(),
        note: note.trim(),
        durationSec,
        repeatMin,
        snoozeMin,
        preAlerts,
        sound,
        endsOn: finalEndsOn,
        times: sortedTimes,
        weekdays: sortedWeekdays,
        createdAt: Date.now(),
      });
    }
    onClose();
  };

  const initialAddMinutes = times.length > 0 ? times[times.length - 1] : 8 * 60;

  return (
    <div className="form-screen">
      <div className="form-head">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t('cancel')}>
          <IconBack size={24} />
        </button>
        <div className="form-title">{isEdit ? t('formEditTitle') : t('formNewTitle')}</div>
        {isEdit ? (
          <button
            type="button"
            className="icon-btn red"
            onClick={() => setDialog({ type: 'delete' })}
            aria-label={t('delete')}
          >
            <IconTrash size={22} />
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </div>

      <div className="form-scroll">
        <label className="field">
          <span className="field-label">{t('fieldName')}</span>
          <input
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoCapitalize="sentences"
          />
        </label>
        <label className="field">
          <span className="field-label">{t('fieldDose')}</span>
          <input className="text-input" value={dose} onChange={(e) => setDose(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t('fieldNote')}</span>
          <input className="text-input" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        <SectionLabel text={t('fieldTimes')} />
        <Panel>
          {times.length === 0 ? <div className="panel-muted" style={{ marginBottom: 10 }}>{t('errorTime')}</div> : null}
          <div className="chip-wrap">
            {times.map((tm) => (
              <span key={tm} className="input-chip">
                <span>{hhmm(tm)}</span>
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={t('delete')}
                  onClick={() => setTimes(times.filter((x) => x !== tm))}
                >
                  <IconX size={16} />
                </button>
              </span>
            ))}
            <button type="button" className="action-chip" onClick={() => setDialog({ type: 'time' })}>
              <IconPlus size={18} />
              <span>{t('addTime').replace(/^\+\s*/, '')}</span>
            </button>
          </div>
        </Panel>

        <SectionLabel text={t('fieldWeekdays')} />
        <Panel>
          <div className="chip-wrap">
            <button
              type="button"
              className={weekdays.size === 7 ? 'filter-chip active' : 'filter-chip'}
              onClick={() => setWeekdays(new Set(ALL_WEEKDAYS))}
            >
              {t('everyDay')}
            </button>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                type="button"
                className={weekdays.has(d) ? 'filter-chip active' : 'filter-chip'}
                onClick={() => toggleWeekday(d)}
              >
                {weekdayShortLabel(t, d)}
              </button>
            ))}
          </div>
        </Panel>

        <div style={{ marginTop: 12 }}>
          <Panel className="rows-panel">
            <div className="set-row">
              <span className="set-row-main">
                <span className="set-row-title">{t('courseLimit')}</span>
                <span className="set-row-hint">{t('courseHint')}</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={limitCourse}
                aria-label={t('courseLimit')}
                className={limitCourse ? 'switch on' : 'switch'}
                onClick={toggleLimit}
              >
                <span className="switch-knob" />
              </button>
            </div>
            {limitCourse ? (
              <>
                <Divider />
                <SetRow
                  title={t('courseUntil')}
                  value={endsOn ? formatDate(parseDateKey(endsOn) ?? new Date()) : t('pickDate')}
                  onClick={() => setDialog({ type: 'date' })}
                />
              </>
            ) : null}
          </Panel>
        </div>

        <SectionLabel text={t('reminderSection')} />
        <Panel className="rows-panel">
          <SetRow title={t('soundLabel')} value={soundTitle(sound, t)} onClick={() => setDialog({ type: 'sound' })} />
          <Divider />
          <SetRow title={t('preAlertsLabel')} value={preText} onClick={() => setDialog({ type: 'preAlerts' })} />
          <Divider />
          <SetRow
            title={t('durationLabel')}
            value={`${durationSec} ${t('secondsShort')}`}
            onClick={() => setDialog({ type: 'duration' })}
          />
          <Divider />
          <SetRow title={t('repeatLabel')} value={repeatText} onClick={() => setDialog({ type: 'repeat' })} />
          <Divider />
          <SetRow
            title={t('snoozeLabel')}
            value={`${snoozeMin} ${t('minutesShort')}`}
            onClick={() => setDialog({ type: 'snooze' })}
          />
        </Panel>

        <button type="button" className="btn btn-filled btn-save" onClick={() => void save()}>
          {t('save')}
        </button>
      </div>

      {dialog?.type === 'time' ? (
        <TimeDialog initialMinutes={initialAddMinutes} onPick={addTime} onClose={() => setDialog(null)} />
      ) : null}

      {dialog?.type === 'date' ? (
        <DateDialog initialDateKey={endsOn} onPick={(v) => setEndsOn(v)} onClose={() => setDialog(null)} />
      ) : null}

      {dialog?.type === 'sound' ? (
        <SoundDialog current={sound} onPick={(v) => setSound(v)} onClose={() => setDialog(null)} />
      ) : null}

      {dialog?.type === 'preAlerts' ? (
        <PreAlertsDialog current={preAlerts} onApply={(v) => setPreAlerts(v)} onClose={() => setDialog(null)} />
      ) : null}

      {dialog?.type === 'duration' ? (
        <OptionDialog
          title={t('durationLabel')}
          current={durationSec}
          options={[10, 15, 20, 30, 45, 60, 90, 120].map((x) => ({ value: x, label: `${x} ${t('secondsShort')}` }))}
          onSelect={(v) => setDurationSec(v)}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'repeat' ? (
        <OptionDialog
          title={t('repeatLabel')}
          current={repeatMin}
          options={[
            { value: 0, label: t('noRepeat') },
            ...[1, 2, 3, 5, 10, 15, 20, 30, 60].map((x) => ({
              value: x,
              label: `${t('everyMinutesPrefix')} ${x} ${t('minutesShort')}`,
            })),
          ]}
          onSelect={(v) => setRepeatMin(v)}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'snooze' ? (
        <OptionDialog
          title={t('snoozeLabel')}
          current={snoozeMin}
          options={[5, 10, 15, 20, 30, 60].map((x) => ({ value: x, label: `${x} ${t('minutesShort')}` }))}
          onSelect={(v) => setSnoozeMin(v)}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'delete' && med ? (
        <ConfirmDialog
          title={t('deleteMedTitle')}
          body={t('deleteMedBody')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          danger
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            void deleteMedication(med.id).then(onClose);
          }}
        />
      ) : null}
    </div>
  );
}
