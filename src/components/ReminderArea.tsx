import { useState, useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { formatDate } from '../utils/helpers';
import {
  Bell, Plus, Trash2, Clock, Calendar, RefreshCw,
  X, AlertCircle
} from 'lucide-react';
import type { ReminderInput } from '../types';
import { Select } from './ui/Select';

export default function ReminderArea() {
  const { reminders, loadReminders, addReminder, deleteReminder, courses } = useAppStore();
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState<ReminderInput>({
    title: '',
    description: '',
    remindAt: '',
    isRecurring: false,
    recurrenceInterval: 'daily',
  });

  useEffect(() => {
    loadReminders();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.remindAt) return;

    await addReminder({
      ...formData,
      remindAt: new Date(formData.remindAt).toISOString(),
    });
    setFormData({ title: '', description: '', remindAt: '', isRecurring: false, recurrenceInterval: 'daily' });
    setShowAddForm(false);
  };

  const handleTestNotification = async () => {
    await window.electronAPI.showNotification(
      '🔔 Test Notification',
      'Your notifications are working! You\'ll receive study reminders like this.'
    );
  };

  const upcomingReminders = reminders
    .filter(r => new Date(r.remind_at) > new Date())
    .sort((a, b) => new Date(a.remind_at).getTime() - new Date(b.remind_at).getTime());

  const pastReminders = reminders
    .filter(r => new Date(r.remind_at) <= new Date())
    .sort((a, b) => new Date(b.remind_at).getTime() - new Date(a.remind_at).getTime());

  const groupedUpcoming = upcomingReminders.reduce((acc, curr) => {
    if (!acc[curr.title]) acc[curr.title] = [];
    acc[curr.title].push(curr);
    return acc;
  }, {} as Record<string, typeof upcomingReminders>);

  const groupedPast = pastReminders.reduce((acc, curr) => {
    if (!acc[curr.title]) acc[curr.title] = [];
    acc[curr.title].push(curr);
    return acc;
  }, {} as Record<string, typeof pastReminders>);

  const pastReminders = reminders
    .filter(r => new Date(r.remind_at) <= new Date())
    .sort((a, b) => new Date(b.remind_at).getTime() - new Date(a.remind_at).getTime());

  return (
    <div className="h-full overflow-y-auto pt-[52px] px-8 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-sp-text">Reminders</h2>
          <p className="text-sp-text-secondary mt-1">Stay on track with study reminders</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleTestNotification}
            className="flex items-center gap-2 px-4 py-2.5 bg-sp-surface hover:bg-sp-surface-2 border border-sp-border rounded-lg text-sp-text-secondary hover:text-sp-text transition-colors text-sm"
          >
            <Bell size={16} />
            Test Notification
          </button>
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-accent-main hover:bg-accent-main-hover rounded-lg text-accent-foreground font-medium transition-colors text-sm"
          >
            <Plus size={18} />
            Add Reminder
          </button>
        </div>
      </div>

      {/* Add Reminder Form */}
      {showAddForm && (
        <div className="bg-sp-surface rounded-xl border border-sp-border p-6 mb-6 animate-slide-up">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-sp-text">New Reminder</h3>
            <button
              onClick={() => setShowAddForm(false)}
              className="p-1.5 rounded-lg hover:bg-sp-surface-2 text-sp-text-secondary transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-sp-text-secondary mb-1.5">Title *</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g., Study React Hooks Chapter"
                className="w-full px-4 py-2.5 bg-sp-bg border border-sp-border rounded-lg text-sp-text placeholder:text-sp-text-secondary/50 focus:border-accent-main focus:outline-none transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-sm text-sp-text-secondary mb-1.5">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Optional notes..."
                rows={2}
                className="w-full px-4 py-2.5 bg-sp-bg border border-sp-border rounded-lg text-sp-text placeholder:text-sp-text-secondary/50 focus:border-accent-main focus:outline-none transition-colors resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-sp-text-secondary mb-1.5">Remind At *</label>
                <input
                  type="datetime-local"
                  value={formData.remindAt}
                  onChange={(e) => setFormData({ ...formData, remindAt: e.target.value })}
                  className="w-full px-4 py-2.5 bg-sp-bg border border-sp-border rounded-lg text-sp-text focus:border-accent-main focus:outline-none transition-colors [color-scheme:dark]"
                  required
                />
              </div>

              <div>
                <label className="block text-sm text-sp-text-secondary mb-1.5">Repeat</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.isRecurring}
                      onChange={(e) => setFormData({ ...formData, isRecurring: e.target.checked })}
                      className="w-4 h-4 rounded border-sp-border accent-accent-main"
                    />
                    <span className="text-sm text-sp-text">Recurring</span>
                  </label>
                  {formData.isRecurring && (
                    <div className="w-32">
                      <Select
                        value={formData.recurrenceInterval}
                        onChange={(val) => setFormData({ ...formData, recurrenceInterval: val })}
                        options={[
                          { value: 'hourly', label: 'Hourly' },
                          { value: 'daily', label: 'Daily' },
                          { value: 'weekly', label: 'Weekly' }
                        ]}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-sm text-sp-text-secondary hover:text-sp-text transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-accent-main hover:bg-accent-main-hover rounded-lg text-accent-foreground text-sm font-medium transition-colors"
              >
                Create Reminder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upcoming Reminders */}
      <div className="mb-8">
        <h3 className="text-sm font-semibold text-sp-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
          <Clock size={14} />
          Upcoming ({upcomingReminders.length})
        </h3>
        {upcomingReminders.length === 0 ? (
          <div className="bg-sp-surface rounded-xl border border-sp-border p-8 text-center">
            <Bell size={32} className="mx-auto text-sp-text-secondary mb-3 opacity-40" />
            <p className="text-sp-text-secondary text-sm">No upcoming reminders</p>
          </div>
        ) : (
          <div className="space-y-2">
            {Object.values(groupedUpcoming).map((group) => {
              const mainReminder = group[0];
              return (
                <div
                  key={mainReminder.id}
                  className="bg-sp-surface rounded-xl border border-sp-border p-4 flex items-center gap-4 group hover:border-accent-main/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-accent-main/15 text-accent-main flex items-center justify-center shrink-0">
                    <Bell size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-sp-text">{mainReminder.title}</div>
                    {mainReminder.description && (
                      <div className="text-xs text-sp-text-secondary mt-0.5 truncate">{mainReminder.description}</div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    {group.map(reminder => (
                      <div key={reminder.id} className="flex items-center justify-end gap-3">
                        {reminder.is_recurring === 1 && (
                          <span className="flex items-center gap-1 text-xs text-sp-accent">
                            <RefreshCw size={12} />
                            {reminder.recurrence_interval}
                          </span>
                        )}
                        <span className="text-sm text-sp-text-secondary flex items-center gap-1">
                          <Calendar size={13} />
                          {formatDate(reminder.remind_at)}
                        </span>
                        <button
                          onClick={() => deleteReminder(reminder.id)}
                          className="p-1.5 rounded-lg hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-danger transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Past Reminders */}
      {pastReminders.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-sp-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
            <AlertCircle size={14} />
            Past ({pastReminders.length})
          </h3>
          <div className="space-y-2 opacity-60">
            {Object.values(groupedPast).map((group) => {
              const mainReminder = group[0];
              return (
                <div
                  key={mainReminder.id}
                  className="bg-sp-surface rounded-xl border border-sp-border p-4 flex items-center gap-4 group"
                >
                  <div className="w-10 h-10 rounded-xl bg-sp-surface-2 text-sp-text-secondary flex items-center justify-center shrink-0">
                    <Bell size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-sp-text">{mainReminder.title}</div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    {group.map(reminder => (
                      <div key={reminder.id} className="flex items-center justify-end gap-3">
                        <span className="text-sm text-sp-text-secondary">{formatDate(reminder.remind_at)}</span>
                        <button
                          onClick={() => deleteReminder(reminder.id)}
                          className="p-1.5 rounded-lg hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-danger transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
