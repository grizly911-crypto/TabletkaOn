import { useState, type ReactNode } from 'react';
import type { Medication } from './domain/models';
import { AppProvider, useApp } from './state/AppContext';
import { AlarmOverlay } from './ui/AlarmOverlay';
import { FormScreen } from './ui/FormScreen';
import { HistoryScreen } from './ui/HistoryScreen';
import { HomeScreen } from './ui/HomeScreen';
import { MedsScreen } from './ui/MedsScreen';
import { SettingsScreen } from './ui/SettingsScreen';
import { IconClock, IconHistory, IconPill, IconPlus, IconTune } from './ui/icons';

type Tab = 'home' | 'meds' | 'history' | 'settings';

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

function Shell() {
  const { ready, t, toasts, alarm } = useApp();
  const [tab, setTab] = useState<Tab>('home');
  const [form, setForm] = useState<{ med: Medication | null } | null>(null);

  if (!ready) {
    return (
      <div className="app-shell">
        <div className="splash">
          <IconPill size={56} className="accent-green" />
          <div className="spinner" aria-hidden="true" />
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: 'home', label: t('navDoses'), icon: <IconClock size={26} /> },
    { id: 'meds', label: t('navMeds'), icon: <IconPill size={26} /> },
    { id: 'history', label: t('navHistory'), icon: <IconHistory size={26} /> },
    { id: 'settings', label: t('navSettings'), icon: <IconTune size={26} /> },
  ];

  return (
    <div className="app-shell">
      <main className="screen" key={tab}>
        {tab === 'home' ? (
          <HomeScreen onOpenSettings={() => setTab('settings')} onEditMed={(med) => setForm({ med })} />
        ) : null}
        {tab === 'meds' ? <MedsScreen onEditMed={(med) => setForm({ med })} /> : null}
        {tab === 'history' ? <HistoryScreen /> : null}
        {tab === 'settings' ? <SettingsScreen /> : null}
      </main>

      {tab === 'home' || tab === 'meds' ? (
        <button
          type="button"
          className="fab"
          aria-label={t('addMedication')}
          onClick={() => setForm({ med: null })}
        >
          <IconPlus size={34} />
        </button>
      ) : null}

      <nav className="bottom-nav" aria-label={t('navDoses')}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'nav-item active' : 'nav-item'}
            onClick={() => setTab(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>

      {form ? <FormScreen med={form.med} onClose={() => setForm(null)} /> : null}
      {alarm ? <AlarmOverlay /> : null}
      {toasts.length > 0 ? (
        <div className="toasts">
          {toasts.map((x) => (
            <div key={x.id} className="toast">
              {x.text}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
