import { useState, useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { CalendarClock, Plus, Trash2, Clock, FolderOpen, Play } from 'lucide-react';
import { formatDuration } from '../utils/helpers';
import type { FileEntry } from '../types';

export default function RoutineManager() {
  const { routines, todayTasks, deleteRoutine, addRoutine, courses, courseFiles, loadCourseFiles, openVideo, loadRoutines } = useAppStore();
  const [showAdd, setShowAdd] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<number | ''>('');
  const [pathSegments, setPathSegments] = useState<string[]>([]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [watchPercent, setWatchPercent] = useState(60);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      if (now.getDate() !== currentTime.getDate()) {
        loadRoutines(); // Reload at midnight to reschedule for next day
      }
      setCurrentTime(now);
    }, 60000);
    return () => clearInterval(timer);
  }, [currentTime, loadRoutines]);

  // Load files when a course is selected so we can pick a folder
  useEffect(() => {
    if (selectedCourse !== '') {
      loadCourseFiles(Number(selectedCourse));
      setPathSegments([]);
    }
  }, [selectedCourse]);

  const handleAdd = async () => {
    if (selectedCourse === '') return;
    await addRoutine({
      course_id: Number(selectedCourse),
      target_path: pathSegments.join('/'),
      start_time: startTime,
      end_time: endTime,
      watch_percent: watchPercent,
      notes_percent: 100 - watchPercent
    });
    setShowAdd(false);
    setSelectedCourse('');
    setPathSegments([]);
  };

  const getSubFolders = (prefix: string) => {
    if (selectedCourse === '') return [];
    const files = courseFiles[selectedCourse] || [];
    const folders = files.filter(f => f.file_type === 'folder');
    
    const prefixNormalized = prefix ? prefix + '/' : '';
    const subFolders = new Set<string>();
    
    folders.forEach(f => {
      const relPath = f.relative_path.replace(/\\/g, '/');
      if (relPath.startsWith(prefixNormalized) && relPath !== prefix) {
        const remaining = relPath.substring(prefixNormalized.length);
        const nextSegment = remaining.split('/')[0];
        if (nextSegment) subFolders.add(nextSegment);
      }
    });
    
    return Array.from(subFolders).sort(new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare);
  };

  const renderDropdowns = () => {
    if (selectedCourse === '') return null;
    const dropdowns = [];
    let currentPrefix = '';
    
    for (let i = 0; i <= pathSegments.length; i++) {
      const options = getSubFolders(currentPrefix);
      if (options.length === 0) break;
      
      const isLast = i === pathSegments.length;
      const value = isLast ? '' : pathSegments[i];
      
      dropdowns.push(
        <div key={i} className="mb-4">
          <label className="block text-sm text-sp-text-secondary mb-1">
            {i === 0 ? 'Start From Folder (Optional)' : `Sub-folder Level ${i}`}
          </label>
          <select
            value={value}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '') {
                setPathSegments(pathSegments.slice(0, i));
              } else {
                const newSegments = pathSegments.slice(0, i);
                newSegments.push(val);
                setPathSegments(newSegments);
              }
            }}
            className="w-full bg-sp-bg border border-sp-border rounded-lg px-3 py-2 text-sp-text outline-none focus:border-accent-main"
          >
            <option value="">{i === 0 ? 'Entire Course' : 'Entire Folder'}</option>
            {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
          </select>
        </div>
      );
      
      if (value !== '') {
        currentPrefix = currentPrefix ? `${currentPrefix}/${value}` : value;
      }
    }
    
    return dropdowns;
  };

  const currentMins = currentTime.getHours() * 60 + currentTime.getMinutes();
  const ongoingTasks: any[] = [];
  const upcomingTasks: any[] = [];
  const overdueTasks: any[] = [];

  todayTasks.forEach(task => {
    const [sh, sm] = task.routine.start_time.split(':').map(Number);
    const [eh, em] = task.routine.end_time.split(':').map(Number);
    const startMins = sh * 60 + sm;
    let endMins = eh * 60 + em;
    
    // Wrap around for end time past midnight
    if (endMins < startMins) endMins += 24 * 60;
    let adjustedCurrent = currentMins;
    if (endMins > 24 * 60 && currentMins < startMins) adjustedCurrent += 24 * 60;

    if (adjustedCurrent < startMins) upcomingTasks.push(task);
    else if (adjustedCurrent > endMins) overdueTasks.push(task);
    else ongoingTasks.push(task);
  });

  const renderTask = (task: any, statusColor: string) => (
    <div key={task.routine.id} className="bg-sp-surface border border-sp-border rounded-xl p-5 relative overflow-hidden group">
      <div className={`absolute top-0 left-0 w-1 h-full ${statusColor}`}></div>
      <div className="flex justify-between items-start mb-3">
        <div>
          <h4 className="font-semibold text-sp-text">{task.course?.custom_title || 'Course'}</h4>
          <p className="text-xs text-sp-text-secondary flex items-center gap-1 mt-1">
            <Clock size={12} /> {task.routine.start_time} - {task.routine.end_time} ({Math.round(task.watchTimeSec / 60)} mins watch time limit)
          </p>
        </div>
        <div className="text-xs bg-sp-bg px-2 py-1 rounded text-sp-text font-medium border border-sp-border">
          {task.routine.watch_percent}% Watch / {task.routine.notes_percent}% Notes
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <span className="text-xs font-semibold text-sp-text-secondary uppercase tracking-wider">Scheduled Videos:</span>
        {task.videos.map((v: FileEntry) => (
          <div key={v.id} className="bg-sp-bg rounded border border-sp-border hover:border-accent-main/50 transition-colors group/item overflow-hidden">
            <div className="flex items-center justify-between p-2">
              <div className="flex items-center gap-2 overflow-hidden">
                <Play size={14} className="text-accent-main shrink-0" />
                <span className="text-sm text-sp-text truncate" title={v.relative_path}>{v.custom_title || v.relative_path.split(/[/\\]/).pop()}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-sp-text-secondary shrink-0">{formatDuration(v.duration_seconds || 0)}</span>
                <button 
                  onClick={() => openVideo(v, task.course.id)}
                  className="opacity-0 group-hover/item:opacity-100 p-1.5 bg-accent-main rounded text-accent-foreground hover:bg-accent-main-hover transition-all"
                >
                  <Play size={14} />
                </button>
              </div>
            </div>
            {v.watched_seconds > 0 && (
              <div className="h-1 bg-sp-surface-2 w-full">
                <div 
                  className="h-full bg-accent-main transition-all duration-300"
                  style={{ width: `${Math.min(100, (v.watched_seconds / (v.duration_seconds || 1)) * 100)}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="h-full overflow-y-auto pt-[52px] px-8 pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-sp-text">Study Routines</h2>
          <p className="text-sp-text-secondary mt-1">Plan your daily study schedule and video targets</p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-2 px-4 py-2 bg-accent-main hover:bg-accent-main-hover rounded-lg text-accent-foreground font-medium transition-colors"
        >
          <Plus size={18} />
          New Routine
        </button>
      </div>

      {showAdd && (
        <div className="bg-sp-surface border border-sp-border rounded-xl p-5 mb-8 animate-fade-in">
          <h3 className="text-lg font-semibold text-sp-text mb-4">Create New Routine</h3>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm text-sp-text-secondary mb-1">Course</label>
              <select
                value={selectedCourse}
                onChange={(e) => setSelectedCourse(e.target.value ? Number(e.target.value) : '')}
                className="w-full bg-sp-bg border border-sp-border rounded-lg px-3 py-2 text-sp-text outline-none focus:border-accent-main"
              >
                <option value="">Select a course...</option>
                {courses.map(c => <option key={c.id} value={c.id}>{c.custom_title || 'Untitled'}</option>)}
              </select>
            </div>
            {renderDropdowns()}
            <div>
              <label className="block text-sm text-sp-text-secondary mb-1">Start Time</label>
              <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)}
                className="w-full bg-sp-bg border border-sp-border rounded-lg px-3 py-2 text-sp-text outline-none focus:border-accent-main" />
            </div>
            <div>
              <label className="block text-sm text-sp-text-secondary mb-1">End Time</label>
              <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)}
                className="w-full bg-sp-bg border border-sp-border rounded-lg px-3 py-2 text-sp-text outline-none focus:border-accent-main" />
            </div>
          </div>
          
          <div className="mb-6">
            <label className="block text-sm text-sp-text-secondary mb-1">
              Time Split: {watchPercent}% Watching / {100 - watchPercent}% Notes
            </label>
            <input 
              type="range" min="10" max="90" step="5" value={watchPercent} onChange={e => setWatchPercent(Number(e.target.value))}
              className="w-full accent-accent-main mt-2" 
            />
          </div>

          <div className="flex justify-end gap-3">
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg text-sp-text-secondary hover:bg-sp-surface-2 transition-colors">Cancel</button>
            <button onClick={handleAdd} disabled={selectedCourse === ''} className="px-4 py-2 bg-accent-main hover:bg-accent-main-hover rounded-lg text-accent-foreground font-medium disabled:opacity-50 transition-colors">Save Routine</button>
          </div>
        </div>
      )}

      {/* Today's Targets */}
      <h3 className="text-lg font-semibold text-sp-text mb-4 flex items-center gap-2"><CalendarClock size={20} className="text-accent-main" /> Today's Routine Targets</h3>
      
      {todayTasks.length === 0 ? (
        <div className="bg-sp-surface border border-sp-border rounded-xl p-6 mb-8 text-center text-sp-text-secondary">
          No routine tasks scheduled for today (Sundays and Month-Ends are rest days, or you have completed all videos).
        </div>
      ) : (
        <div className="space-y-8 mb-8">
          {ongoingTasks.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-sp-success uppercase tracking-wider mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sp-success animate-pulse"></span> Ongoing Now
              </h4>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {ongoingTasks.map(t => renderTask(t, 'bg-sp-success'))}
              </div>
            </div>
          )}

          {upcomingTasks.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-accent-main uppercase tracking-wider mb-3">Upcoming Today</h4>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {upcomingTasks.map(t => renderTask(t, 'bg-accent-main'))}
              </div>
            </div>
          )}

          {overdueTasks.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-sp-danger uppercase tracking-wider mb-3">Overdue (Missed Time Slot)</h4>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 opacity-75 hover:opacity-100 transition-opacity">
                {overdueTasks.map(t => renderTask(t, 'bg-sp-danger'))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Routines List */}
      <h3 className="text-lg font-semibold text-sp-text mb-4 mt-8 flex items-center gap-2"><FolderOpen size={20} className="text-sp-text-secondary" /> Active Routines</h3>
      {routines.length === 0 ? (
        <p className="text-sm text-sp-text-secondary">No routines configured.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {routines.map(r => (
            <div key={r.id} className="bg-sp-surface border border-sp-border rounded-xl p-4 flex items-center justify-between hover:border-sp-border-hover transition-colors">
              <div>
                <div className="text-sm font-medium text-sp-text mb-1">
                  {courses.find(c => c.id === r.course_id)?.custom_title || 'Course'}
                </div>
                <div className="text-xs text-sp-text-secondary mb-1">
                  Path: {r.target_path || 'Entire Course'}
                </div>
                <div className="text-xs text-sp-text-secondary flex items-center gap-1">
                  <Clock size={12} /> {r.start_time} - {r.end_time} &bull; {r.watch_percent}% Watch
                </div>
              </div>
              <button 
                onClick={() => deleteRoutine(r.id)}
                className="p-2 text-sp-text-secondary hover:text-sp-danger hover:bg-sp-surface-2 rounded-lg transition-colors"
                title="Delete routine"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
