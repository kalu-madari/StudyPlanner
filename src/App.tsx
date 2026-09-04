import { useEffect } from 'react';
import { useAppStore } from './stores/appStore';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import CoursesArea from './components/CoursesArea';
import CourseDetail from './components/CourseDetail';
import VideoPlayer from './components/VideoPlayer';
import ReminderArea from './components/ReminderArea';

export default function App() {
  const { currentView, sidebarVisible, loadCourses, loadReminders, loadDashboard } = useAppStore();

  useEffect(() => {
    loadCourses();
    loadReminders();
    loadDashboard();
  }, []);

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
      case 'reminders':
        return <ReminderArea />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen w-screen bg-sp-bg">
      {/* Title bar drag region */}
      <div className="fixed top-0 left-0 right-0 h-[36px] titlebar-drag z-50" />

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
