import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { cn } from '../lib/cn';

export default function Layout() {
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const getHeaderInfo = () => {
    switch (location.pathname) {
      case '/tasks': return { title: 'Task List', subtitle: 'Plan and schedule your day' };
      case '/calendar': return { title: 'Calendar', subtitle: 'Schedule and work sessions' };
      case '/kanban': return { title: 'Kanban', subtitle: 'Track progress across stages' };
      case '/gantt': return { title: 'Gantt / Timeline', subtitle: 'Task timelines and dependencies' };
      case '/focus': return { title: 'Focus Mode', subtitle: 'Deep work and time tracking' };
      case '/progress': return { title: 'Progress', subtitle: 'Analytics from your real tasks and sessions' };
      case '/settings': return { title: 'Settings', subtitle: 'Working hours & availability' };
      default: return { title: 'Tempo', subtitle: 'Task Management' };
    }
  };

  const { title, subtitle } = getHeaderInfo();

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={() => setSidebarCollapsed((c) => !c)} />
      <div className={cn('flex-1 min-w-0 flex flex-col transition-[margin] duration-200', sidebarCollapsed ? 'ml-20' : 'ml-64')}>
        <Header title={title} subtitle={subtitle} />
        <main className="flex-1 min-w-0 p-8 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
