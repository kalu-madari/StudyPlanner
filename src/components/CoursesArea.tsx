import { useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { formatDurationHuman, calcProgress } from '../utils/helpers';
import { Plus, FolderOpen, Trash2, RefreshCw, Video, FileText, Clock } from 'lucide-react';

export default function CoursesArea() {
  const { courses, courseStats, addCourse, deleteCourse, selectCourse, loadCourses } = useAppStore();

  useEffect(() => {
    loadCourses();
  }, []);

  const handleRescan = async (courseId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await window.electronAPI.rescanCourse(courseId);
    await loadCourses();
  };

  const handleDelete = async (courseId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Remove this course from the planner? (Files won\'t be deleted)')) {
      await deleteCourse(courseId);
    }
  };

  return (
    <div className="h-full overflow-y-auto pt-[52px] px-8 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-sp-text">Courses</h2>
          <p className="text-sp-text-secondary mt-1">Manage your study courses</p>
        </div>
        <button
          onClick={addCourse}
          className="flex items-center gap-2 px-4 py-2.5 bg-accent-main hover:bg-accent-main-hover rounded-lg text-accent-foreground font-medium transition-colors text-sm"
        >
          <Plus size={18} />
          Add Course Folder
        </button>
      </div>

      {/* Courses Grid */}
      {courses.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-20 h-20 rounded-2xl bg-sp-surface flex items-center justify-center mb-4">
            <FolderOpen size={36} className="text-sp-text-secondary" />
          </div>
          <h3 className="text-lg font-semibold text-sp-text mb-2">No courses yet</h3>
          <p className="text-sp-text-secondary text-sm mb-6 text-center max-w-md">
            Add a folder containing your course videos and PDFs. The app will automatically
            analyze the folder structure and organize your content.
          </p>
          <button
            onClick={addCourse}
            className="flex items-center gap-2 px-5 py-2.5 bg-accent-main hover:bg-accent-main-hover rounded-lg text-accent-foreground font-medium transition-colors"
          >
            <Plus size={18} />
            Add Your First Course
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
          {courses.map((course) => {
            const stats = courseStats[course.id];
            const progress = stats ? calcProgress(stats.totalWatched, stats.totalDuration) : 0;

            return (
              <div
                key={course.id}
                onClick={() => selectCourse(course.id)}
                className="bg-sp-surface rounded-xl border border-sp-border p-5 cursor-pointer hover:border-accent-main/50 transition-all group"
              >
                {/* Title */}
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-base font-semibold text-sp-text truncate flex-1 pr-2">
                    {course.custom_title || 'Untitled Course'}
                  </h3>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => handleRescan(course.id, e)}
                      className="p-1.5 rounded-lg hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-accent transition-colors"
                      title="Rescan folder"
                    >
                      <RefreshCw size={14} />
                    </button>
                    <button
                      onClick={(e) => handleDelete(course.id, e)}
                      className="p-1.5 rounded-lg hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-danger transition-colors"
                      title="Remove course"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Stats Row */}
                {stats && (
                  <div className="flex items-center gap-4 mb-4 text-xs text-sp-text-secondary">
                    <span className="flex items-center gap-1">
                      <Video size={13} />
                      {stats.completedVideos}/{stats.totalVideos} videos
                    </span>
                    <span className="flex items-center gap-1">
                      <FileText size={13} />
                      {stats.totalPdfs} PDFs
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={13} />
                      {formatDurationHuman(stats.totalDuration || 0)}
                    </span>
                  </div>
                )}

                {/* Progress */}
                <div>
                  <div className="flex justify-between text-xs text-sp-text-secondary mb-1.5">
                    <span>
                      {stats ? formatDurationHuman(stats.totalWatched || 0) : '0m'} watched
                    </span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-2 bg-sp-bg rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full progress-fill"
                      style={{
                        width: `${progress}%`,
                        backgroundColor: progress === 100 ? '#00b894' : '#6c5ce7',
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
