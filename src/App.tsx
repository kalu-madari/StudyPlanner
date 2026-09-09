import { useEffect } from 'react';
import { useAppStore } from './stores/appStore';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import CoursesArea from './components/CoursesArea';
import CourseDetail from './components/CourseDetail';
import VideoPlayer from './components/VideoPlayer';
import ReminderArea from './components/ReminderArea';
import RoutineManager from './components/RoutineManager';
import Settings from './components/Settings';
import StandalonePdfViewer from './components/StandalonePdfViewer';

export default function App() {
  const { currentView, sidebarVisible, loadCourses, loadReminders, loadDashboard, loadRoutines, settings, updateSettings } = useAppStore();

  useEffect(() => {
    // Load initial settings
    try {
      const saved = localStorage.getItem('sp-settings');
      if (saved) {
        updateSettings(JSON.parse(saved));
      }
    } catch(e) {}

    loadCourses();
    loadReminders();
    loadDashboard();
    loadRoutines();
  }, []);

  // Theme logic
  useEffect(() => {
    const root = document.documentElement;
    
    // Theme
    if (settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // Accent
    const accents = ['neutral', 'blue', 'violet', 'rose', 'emerald', 'amber', 'white', 'black'];
    accents.forEach(acc => {
      root.classList.remove(`theme-${acc}`);
      root.classList.remove(`text-theme-${acc}`);
    });
    
    root.classList.add(`theme-${settings.accent}`);
    root.classList.add(`text-theme-${settings.textAccent}`);
  }, [settings.theme, settings.accent, settings.textAccent]);

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard />;
      case 'courses':
        return <CoursesArea />;
      case 'course-detail':
        return <CourseDetail />;
      case 'video-player':
        return <VideoPlayer />;
      case 'pdf-viewer':
        return <StandalonePdfViewer />;
      case 'reminders':
        return <ReminderArea />;
      case 'routines':
        return <RoutineManager />;
      case 'settings':
        return <Settings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen w-screen bg-background-primary text-text-primary font-ui transition-colors duration-200">
      {/* Title bar drag region — hidden during video playback so top-bar buttons remain clickable */}
      {currentView !== 'video-player' && currentView !== 'pdf-viewer' && (
        <div className="fixed top-0 left-0 right-0 h-[36px] titlebar-drag z-50" />
      )}

      {/* Sidebar */}
      {sidebarVisible && (
        <div className="animate-slide-in">
          <Sidebar />
        </div>
      )}

      {/* Main content */}
      <main className={`flex-1 overflow-hidden ${sidebarVisible ? '' : 'w-full'}`}>
        <div className="h-full view-transition" key={currentView}>
          {renderView()}
        </div>
      </main>
    </div>
  );
}
