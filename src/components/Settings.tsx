import { useAppStore } from '../stores/appStore';
import type { ThemeType, AccentColor } from '../types';
import { Select } from './ui/Select';
import { Check, Trash2 } from 'lucide-react';

const accents: { id: AccentColor; color: string; label: string }[] = [
  { id: 'neutral', color: 'bg-slate-500', label: 'Neutral' },
  { id: 'blue', color: 'bg-blue-500', label: 'Blue' },
  { id: 'violet', color: 'bg-violet-500', label: 'Violet' },
  { id: 'rose', color: 'bg-rose-500', label: 'Rose' },
  { id: 'emerald', color: 'bg-emerald-500', label: 'Emerald' },
  { id: 'amber', color: 'bg-amber-500', label: 'Amber' },
  { id: 'white', color: 'bg-white border border-gray-300', label: 'White' },
  { id: 'black', color: 'bg-black border border-gray-600', label: 'Black' },
];

export default function Settings() {
  const { settings, updateSettings } = useAppStore();

  const handleUpdate = (key: keyof typeof settings, value: any) => {
    updateSettings({ [key]: value });
  };

  return (
    <div className="h-full overflow-y-auto pt-[52px] px-8 pb-8 bg-background-primary text-text-primary">
      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
        <div>
          <h2 className="text-2xl font-bold text-text-primary mb-1">Settings</h2>
          <p className="text-sm text-text-secondary mb-6">Customize how Study Planner looks.</p>
        </div>

        <div className="space-y-6 max-w-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 border-b border-background-tertiary">
            <div>
              <label className="text-sm font-medium text-text-primary block">Theme</label>
              <span className="text-xs text-text-tertiary">Select light, dark, or system default</span>
            </div>
            <div className="w-full sm:w-48">
              <Select
                value={settings.theme}
                onChange={(v) => handleUpdate('theme', v as ThemeType)}
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                  { value: 'system', label: 'System' }
                ]}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 border-b border-background-tertiary">
            <div>
              <label className="text-sm font-medium text-text-primary block">Accent Color (Backgrounds)</label>
              <span className="text-xs text-text-tertiary">Primary color for solid buttons and highlights</span>
            </div>
            <div className="flex flex-wrap gap-3 mt-2 sm:mt-0">
              {accents.map((accent) => (
                <button
                  key={accent.id}
                  onClick={() => handleUpdate('accent', accent.id)}
                  aria-label={`Select ${accent.label} background accent`}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${accent.color} ${
                    settings.accent === accent.id ? 'ring-2 ring-offset-2 ring-text-primary ring-offset-background-primary' : ''
                  }`}
                >
                  {settings.accent === accent.id && (
                    <Check className={`w-4 h-4 ${accent.id === 'white' ? 'text-black' : 'text-white'}`} />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 border-b border-background-tertiary">
            <div>
              <label className="text-sm font-medium text-text-primary block">Accent Color (Text)</label>
              <span className="text-xs text-text-tertiary">Primary color for highlighted text and icons</span>
            </div>
            <div className="flex flex-wrap gap-3 mt-2 sm:mt-0">
              {accents.map((accent) => (
                <button
                  key={accent.id}
                  onClick={() => handleUpdate('textAccent', accent.id)}
                  aria-label={`Select ${accent.label} text accent`}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${accent.color} ${
                    settings.textAccent === accent.id ? 'ring-2 ring-offset-2 ring-text-primary ring-offset-background-primary' : ''
                  }`}
                >
                  {settings.textAccent === accent.id && (
                    <Check className={`w-4 h-4 ${accent.id === 'white' ? 'text-black' : 'text-white'}`} />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-background-tertiary">
            <h3 className="text-lg font-bold text-red-500 mb-2">Danger Zone</h3>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4">
              <div>
                <label className="text-sm font-medium text-text-primary block">Factory Reset</label>
                <span className="text-xs text-text-tertiary">Delete all courses, progress, reminders, and reset settings to default. This action cannot be undone.</span>
              </div>
              <button
                onClick={async () => {
                  if (window.confirm('Are you absolutely sure you want to reset the app? This will permanently delete ALL data and restart the app.')) {
                    await window.electronAPI.resetApp();
                  }
                }}
                className="flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-500 hover:bg-red-500/20 hover:text-red-400 rounded-lg transition-colors border border-red-500/20 shrink-0"
              >
                <Trash2 size={16} />
                <span className="text-sm font-medium">Reset Data</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
