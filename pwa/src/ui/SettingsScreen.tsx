import { useRef, useState } from 'react';
import { buildBackupJson, parseBackupJson, type BackupData } from '../data/backup';
import { copySettings, type ThemeMode } from '../domain/settings';
import { useApp } from '../state/AppContext';
import { Divider, Panel, SectionLabel, SetRow, StatusPill } from './components';
import { ConfirmDialog, OptionDialog, PreAlertsDialog, SoundDialog } from './dialogs';
import { soundTitle } from './format';
import { IconBell, IconDownload, IconLock, IconUpload } from './icons';

type DialogState =
  | { type: 'sound' }
  | { type: 'preAlerts' }
  | { type: 'duration' }
  | { type: 'repeat' }
  | { type: 'snooze' }
  | null;

export function SettingsScreen() {
  const {
    meds,
    logs,
    settings,
    t,
    notifPerm,
    requestNotifications,
    sendTest,
    setTheme,
    saveDefaults,
    importData,
    toast,
    pushStatus,
    pushBusy,
    enablePush,
    disablePush,
    testPush,
    canInstall,
    isIos,
    isStandalone,
    installApp,
  } = useApp();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pendingImport, setPendingImport] = useState<BackupData | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const preText =
    settings.preAlerts.length === 0 ? '—' : settings.preAlerts.map((m) => `${m} ${t('minutesShort')}`).join(', ');

  const repeatText =
    settings.repeatMin <= 0 ? t('noRepeat') : `${t('everyMinutesPrefix')} ${settings.repeatMin} ${t('minutesShort')}`;

  const handleExport = async () => {
    try {
      const raw = buildBackupJson(meds, logs, settings);
      const file = new File([raw], 'tabletkaon-backup.json', { type: 'application/json' });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
        share?: (data: { files?: File[]; title?: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        try {
          await nav.share({ files: [file], title: 'TabletkaOn' });
          toast(t('exportSuccess'));
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tabletkaon-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(t('exportSuccess'));
    } catch {
      toast(t('exportError'));
    }
  };

  const handleFileChosen = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      setPendingImport(parseBackupJson(raw));
    } catch {
      toast(t('importError'));
    }
  };

  const themeModes: { mode: ThemeMode; label: string }[] = [
    { mode: 'system', label: t('themeSystem') },
    { mode: 'light', label: t('themeLight') },
    { mode: 'dark', label: t('themeDark') },
  ];

  const permText =
    notifPerm === 'granted'
      ? t('permGranted')
      : notifPerm === 'unsupported'
        ? t('pwaNotifUnsupported')
        : t('permMissing');
  const permVariant = notifPerm === 'granted' ? 'green' : notifPerm === 'unsupported' ? 'amber' : 'red';

  const pushText =
    pushStatus === 'subscribed'
      ? t('pwaPushStatusOn')
      : pushStatus === 'off'
        ? t('pwaPushStatusOff')
        : pushStatus === 'denied'
          ? t('pwaPushStatusDenied')
          : pushStatus === 'need-install'
            ? t('pwaPushStatusNeedInstall')
            : pushStatus === 'unsupported'
              ? t('pwaPushStatusUnsupported')
              : pushStatus === 'error'
                ? t('pwaPushStatusError')
                : '';
  const pushVariant: 'green' | 'amber' | 'red' =
    pushStatus === 'subscribed' ? 'green' : pushStatus === 'denied' || pushStatus === 'error' ? 'red' : 'amber';
  const pushHint =
    pushStatus === 'need-install'
      ? t('pwaPushNeedInstallHint')
      : pushStatus === 'unsupported'
        ? t('pwaPushUnsupportedHint')
        : pushStatus === 'denied'
          ? t('pwaPushDeniedHint')
          : pushStatus === 'error'
            ? t('pwaPushErrorHint')
            : t('pwaPushHint');
  const showInstall = canInstall || (isIos && !isStandalone);

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{t('navSettings')}</h1>
        </div>
      </header>

      <SectionLabel text={t('sectionAppearance')} />
      <Panel>
        <div className="panel-label">{t('themeLabel')}</div>
        <div className="chip-wrap" style={{ marginTop: 10 }}>
          {themeModes.map((m) => (
            <button
              key={m.mode}
              type="button"
              className={settings.themeMode === m.mode ? 'filter-chip active' : 'filter-chip'}
              onClick={() => void setTheme(m.mode)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </Panel>

      <SectionLabel text={t('pwaSectionNotifications')} />
      <Panel className="rows-panel">
        <div className="permission-row">
          <span className="permission-head">
            <span className="set-row-title">{t('pwaNotifPermission')}</span>
            <StatusPill text={permText} variant={permVariant} />
          </span>
          <span className="set-row-hint">{t('pwaNotifHint')}</span>
          {notifPerm === 'default' || notifPerm === 'denied' ? (
            <button
              type="button"
              className="btn btn-outlined btn-small"
              onClick={() => void requestNotifications()}
            >
              {t('allow')}
            </button>
          ) : null}
        </div>
        {pushStatus !== 'unconfigured' ? (
          <>
            <Divider />
            <div className="permission-row">
              <span className="permission-head">
                <span className="set-row-title">{t('pwaPushTitle')}</span>
                <StatusPill text={pushText} variant={pushVariant} />
              </span>
              <span className="set-row-hint">{pushHint}</span>
              {pushStatus !== 'need-install' && pushStatus !== 'unsupported' ? (
                <div className="push-actions">
                  {pushStatus === 'subscribed' ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-outlined btn-small"
                        disabled={pushBusy}
                        onClick={() => void testPush()}
                      >
                        {t('pwaPushTest')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-text btn-small"
                        disabled={pushBusy}
                        onClick={() => void disablePush()}
                      >
                        {t('pwaPushDisable')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-filled btn-small"
                      disabled={pushBusy}
                      onClick={() => void enablePush()}
                    >
                      {t('pwaPushEnable')}
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          </>
        ) : null}
        <Divider />
        <SetRow
          title={t('pwaTestAlarm')}
          onClick={() => void sendTest()}
          trailing={
            <span className="green">
              <IconBell size={22} />
            </span>
          }
        />
      </Panel>

      {showInstall ? (
        <>
          <SectionLabel text={t('pwaSectionApp')} />
          <Panel className="rows-panel">
            {canInstall ? (
              <SetRow
                title={t('pwaInstall')}
                hint={t('pwaInstallHint')}
                onClick={() => void installApp()}
                trailing={
                  <span className="green">
                    <IconDownload size={22} />
                  </span>
                }
              />
            ) : null}
            {canInstall && isIos && !isStandalone ? <Divider /> : null}
            {isIos && !isStandalone ? (
              <SetRow title={t('pwaInstallIos')} hint={t('pwaInstallIosHint')} />
            ) : null}
          </Panel>
        </>
      ) : null}

      <SectionLabel text={t('sectionDefaults')} />
      <Panel className="rows-panel">
        <SetRow
          title={t('soundLabel')}
          value={soundTitle(settings.sound, t)}
          onClick={() => setDialog({ type: 'sound' })}
        />
        <Divider />
        <SetRow title={t('preAlertsLabel')} value={preText} onClick={() => setDialog({ type: 'preAlerts' })} />
        <Divider />
        <SetRow
          title={t('durationLabel')}
          value={`${settings.durationSec} ${t('secondsShort')}`}
          onClick={() => setDialog({ type: 'duration' })}
        />
        <Divider />
        <SetRow title={t('repeatLabel')} value={repeatText} onClick={() => setDialog({ type: 'repeat' })} />
        <Divider />
        <SetRow
          title={t('snoozeLabel')}
          value={`${settings.snoozeMin} ${t('minutesShort')}`}
          onClick={() => setDialog({ type: 'snooze' })}
        />
      </Panel>

      <SectionLabel text={t('sectionData')} />
      <Panel className="rows-panel">
        <SetRow
          title={t('exportJson')}
          onClick={() => void handleExport()}
          trailing={
            <span className="green">
              <IconUpload size={22} />
            </span>
          }
        />
        <Divider />
        <SetRow
          title={t('importJson')}
          onClick={() => fileInputRef.current?.click()}
          trailing={
            <span className="green">
              <IconDownload size={22} />
            </span>
          }
        />
        <Divider />
        <SetRow title={t('languageLabel')} value={t('languageSystem')} />
      </Panel>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleFileChosen(file);
        }}
      />

      <div style={{ marginTop: 16 }}>
        <Panel>
          <div className="about-row">
            <span className="green">
              <IconLock size={22} />
            </span>
            <span className="about-text">{t('pwaAboutText')}</span>
          </div>
        </Panel>
      </div>

      {dialog?.type === 'sound' ? (
        <SoundDialog
          current={settings.sound}
          onPick={(v) => void saveDefaults(copySettings(settings, { sound: v }))}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'preAlerts' ? (
        <PreAlertsDialog
          current={settings.preAlerts}
          onApply={(v) => void saveDefaults(copySettings(settings, { preAlerts: v }))}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'duration' ? (
        <OptionDialog
          title={t('durationLabel')}
          current={settings.durationSec}
          options={[10, 15, 20, 30, 45, 60, 90, 120].map((x) => ({ value: x, label: `${x} ${t('secondsShort')}` }))}
          onSelect={(v) => void saveDefaults(copySettings(settings, { durationSec: v }))}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'repeat' ? (
        <OptionDialog
          title={t('repeatLabel')}
          current={settings.repeatMin}
          options={[
            { value: 0, label: t('noRepeat') },
            ...[1, 2, 3, 5, 10, 15, 20, 30, 60].map((x) => ({
              value: x,
              label: `${t('everyMinutesPrefix')} ${x} ${t('minutesShort')}`,
            })),
          ]}
          onSelect={(v) => void saveDefaults(copySettings(settings, { repeatMin: v }))}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'snooze' ? (
        <OptionDialog
          title={t('snoozeLabel')}
          current={settings.snoozeMin}
          options={[5, 10, 15, 20, 30, 60].map((x) => ({ value: x, label: `${x} ${t('minutesShort')}` }))}
          onSelect={(v) => void saveDefaults(copySettings(settings, { snoozeMin: v }))}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {pendingImport ? (
        <ConfirmDialog
          title={t('importConfirmTitle')}
          body={t('importConfirmBody')}
          cancelLabel={t('cancel')}
          confirmLabel={t('replace')}
          danger
          onCancel={() => setPendingImport(null)}
          onConfirm={() => {
            const backup = pendingImport;
            setPendingImport(null);
            void importData(backup).then(() => toast(t('importSuccess')));
          }}
        />
      ) : null}
    </div>
  );
}
