import { useAppStore } from '../stores/appStore';
import { formatDurationHuman, calcProgress } from '../utils/helpers';
import { LayoutDashboard, BookOpen, Bell, Plus, ChevronRight, CalendarClock, Settings as SettingsIcon } from 'lucide-react';
import type { ViewType } from '../types';

export default function Sidebar() {
  const { currentView, setView, courses, courseStats, addCourse, selectCourse } = useAppStore();

  const navItems: { view: ViewType; icon: React.ReactNode; label: string }[] = [
    { view: 'dashboard', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
    { view: 'routines', icon: <CalendarClock size={20} />, label: 'Routines' },
    { view: 'courses', icon: <BookOpen size={20} />, label: 'Courses' },
    { view: 'reminders', icon: <Bell size={20} />, label: 'Reminders' },
    { view: 'settings', icon: <SettingsIcon size={20} />, label: 'Settings' },
  ];

  return (
    <aside className="w-[280px] h-full bg-sp-surface border-r border-sp-border flex flex-col pt-[36px]">
      {/* Logo / App Name */}
      <div className="px-5 py-4 titlebar-no-drag">
        <h1 className="text-xl font-bold text-sp-text flex items-center gap-2">
          <span className="text-2xl">📚</span>
          <span>Study Planner</span>
        </h1>
      </div>

      {/* Navigation */}
      <nav className="px-3 mt-2">
        {navItems.map(({ view, icon, label }) => (
          <button
            key={view}
            onClick={() => setView(view)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg mb-1 transition-all titlebar-no-drag ${
              currentView === view
                ? 'bg-accent-main/15 text-accent-text'
                : 'text-sp-text-secondary hover:bg-sp-surface-2 hover:text-sp-text'
            }`}
          >
            {icon}
            <span className="text-sm font-medium">{label}</span>
          </button>
        ))}
      </nav>

      {/* Divider */}
      <div className="mx-5 my-3 border-t border-sp-border" />

      {/* My Courses */}
      <div className="px-5 mb-2 flex items-center justify-between titlebar-no-drag">
        <span className="text-xs font-semibold text-sp-text-secondary uppercase tracking-wider">My Courses</span>
        <button
          onClick={addCourse}
          className="p-1 rounded hover:bg-sp-surface-2 text-sp-text-secondary hover:text-accent-main transition-colors"
          title="Add Course"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Course List */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 titlebar-no-drag">
        {courses.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sp-text-secondary text-sm">No courses yet</p>
            <button
              onClick={addCourse}
              className="mt-3 text-sm text-accent-main hover:text-accent-hover transition-colors"
            >
              + Add your first course
            </button>
          </div>
        ) : (
          courses.map((course) => {
            const stats = courseStats[course.id];
            const progress = stats ? calcProgress(stats.totalWatched, stats.totalDuration) : 0;
            const isSelected = currentView === 'course-detail';

            return (
              <button
                key={course.id}
                onClick={() => selectCourse(course.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg mb-1 transition-all group ${
                  isSelected
                    ? 'bg-sp-surface-2'
                    : 'hover:bg-sp-surface-2'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm text-sp-text truncate flex-1">
                    {course.custom_title || 'Untitled Course'}
                  </span>
                  <ChevronRight size={14} className="text-sp-text-secondary opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                {stats && stats.totalDuration > 0 && (
                  <div className="mt-1.5">
                    <div className="flex justify-between text-xs text-sp-text-secondary mb-1">
                      <span>{formatDurationHuman(stats.totalWatched)} / {formatDurationHuman(stats.totalDuration)}</span>
                      <span>{progress}%</span>
                    </div>
                    <div className="h-1 bg-sp-bg rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full progress-fill"
                        style={{
                          width: `${progress}%`,
                          backgroundColor: progress === 100 ? '#00b894' : '#6c5ce7',
                        }}
                      />
                    </div>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
