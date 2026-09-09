import { useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { formatDurationHuman, calcProgress, getDisplayName } from '../utils/helpers';
import { BookOpen, Video, FileText, Clock, TrendingUp, Play } from 'lucide-react';

export default function Dashboard() {
  const { dashboardStats, recentActivity, recentPdfs, loadDashboard, selectCourse, courses, openVideo, openPdf } = useAppStore();

  useEffect(() => {
    loadDashboard();
  }, []);

  const stats = dashboardStats;
  const overallProgress = stats ? calcProgress(stats.totalWatched || 0, stats.totalDuration || 0) : 0;

  return (
    <div className="h-full overflow-y-auto pt-[52px] px-8 pb-8">
      {/* Header */}
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-sp-text">Dashboard</h2>
        <p className="text-sp-text-secondary mt-1">Overview of your study progress</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          {
            icon: <BookOpen size={22} className="text-accent-main" />,
            label: 'Total Courses',
            value: stats?.totalCourses ?? 0,
            color: 'accent-main'
          },
          {
            icon: <Video size={22} className="text-blue-400" />,
            label: 'Videos',
            value: `${stats?.completedVideos ?? 0} / ${stats?.totalVideos ?? 0}`,
            sub: 'completed',
            color: 'blue-400'
          },
          {
            icon: <Clock size={22} className="text-sp-accent" />,
            label: 'Watch Time',
            value: formatDurationHuman(stats?.totalWatched ?? 0),
            sub: `of ${formatDurationHuman(stats?.totalDuration ?? 0)}`,
            color: 'sp-accent'
          },
          {
            icon: <TrendingUp size={22} className="text-sp-success" />,
            label: 'Overall Progress',
            value: `${overallProgress}%`,
            color: 'sp-success'
          },
        ].map((stat, i) => (
          <div key={i} className="bg-sp-surface rounded-xl p-5 border border-sp-border">
            <div className="flex items-center gap-3 mb-3">
              {stat.icon}
              <span className="text-sm text-sp-text-secondary">{stat.label}</span>
            </div>
            <div className="text-2xl font-bold text-sp-text">{stat.value}</div>
            {stat.sub && <div className="text-xs text-sp-text-secondary mt-1">{stat.sub}</div>}
          </div>
        ))}
      </div>

      {/* Overall Progress Bar */}
      <div className="bg-sp-surface rounded-xl p-6 border border-sp-border mb-8">
        <div className="flex justify-between items-center mb-3">
          <span className="text-sm font-medium text-sp-text">Overall Study Progress</span>
          <span className="text-sm text-sp-text-secondary">{overallProgress}%</span>
        </div>
        <div className="h-3 bg-sp-bg rounded-full overflow-hidden">
          <div
            className="h-full rounded-full progress-fill bg-gradient-to-r from-accent-main to-accent-hover"
            style={{ width: `${overallProgress}%` }}
          />
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-2 gap-6">
        {/* Recent Activity */}
        <div className="bg-sp-surface rounded-xl p-6 border border-sp-border">
          <h3 className="text-lg font-semibold text-sp-text mb-4 flex items-center gap-2">
            <Play size={18} />
            Recent Activity
          </h3>
          {recentActivity.length === 0 ? (
            <p className="text-sp-text-secondary text-sm py-4 text-center">No activity yet. Start watching!</p>
          ) : (
            <div className="space-y-3">
              {recentActivity.slice(0, 5).map((item) => {
                const progress = calcProgress(item.watched_seconds, item.duration_seconds);
                return (
                  <div 
                    key={item.id} 
                    onClick={() => openVideo(item, item.course_id)}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-sp-surface-2 transition-colors cursor-pointer group"
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      item.is_completed ? 'bg-sp-success/20 text-sp-success' : 'bg-accent-main/20 text-accent-main group-hover:bg-accent-main group-hover:text-accent-foreground transition-colors'
                    }`}>
                      {item.is_completed ? '✔' : <Play size={14} className="ml-0.5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-sp-text truncate group-hover:text-accent-main transition-colors">{getDisplayName(item)}</div>
                      <div className="text-xs text-sp-text-secondary truncate">{item.course_title}</div>
                    </div>
                    <span className="text-xs text-sp-text-secondary shrink-0">{progress}%</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent PDFs */}
        <div className="bg-sp-surface rounded-xl p-6 border border-sp-border">
          <h3 className="text-lg font-semibold text-sp-text mb-4 flex items-center gap-2">
            <FileText size={18} />
            Recent PDFs
          </h3>
          {recentPdfs.length === 0 ? (
            <p className="text-sp-text-secondary text-sm py-4 text-center">No PDFs opened yet</p>
          ) : (
            <div className="space-y-3">
              {recentPdfs.slice(0, 5).map((pdf) => {
                return (
                  <button
                    key={pdf.id}
                    onClick={() => openPdf(pdf, pdf.course_id)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-sp-surface-2 transition-colors text-left"
                  >
                    <div className="w-8 h-8 rounded-lg bg-red-500/20 text-red-400 flex items-center justify-center shrink-0">
                      <FileText size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-sp-text truncate hover:text-accent-main transition-colors">{getDisplayName(pdf)}</div>
                      <div className="text-xs text-sp-text-secondary truncate">{pdf.course_title}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

