import { NavLink } from 'react-router-dom';
import {
  CheckSquare,
  Calendar,
  KanbanSquare,
  BarChartHorizontal,
  Target,
  TrendingUp,
  Settings,
  LogOut,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { cn } from '../lib/cn';
import { useAuth } from '../context/AuthContext';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export default function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const { logout } = useAuth();

  const navItems = [
    { name: 'Task List', path: '/tasks', icon: CheckSquare },
    { name: 'Calendar', path: '/calendar', icon: Calendar },
    { name: 'Kanban', path: '/kanban', icon: KanbanSquare },
    { name: 'Gantt / Timeline', path: '/gantt', icon: BarChartHorizontal },
    { name: 'Focus', path: '/focus', icon: Target },
    { name: 'Progress', path: '/progress', icon: TrendingUp },
  ];

  return (
    <aside
      className={cn(
        'bg-[var(--color-sidebar)] text-white flex flex-col h-screen fixed top-0 left-0 transition-[width] duration-200 z-20',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      <div className={cn('p-6 flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-8 h-8 bg-primary-500 rounded-lg flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 text-white">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          {!collapsed && <span className="text-xl font-semibold tracking-wide truncate">Tempo</span>}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="text-gray-400 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors"
        >
          {collapsed ? <ChevronsRight className="w-5 h-5" /> : <ChevronsLeft className="w-5 h-5" />}
        </button>
      </div>

      <div className={cn('py-4', collapsed ? 'px-3' : 'px-6')}>
        {!collapsed && (
          <h3 className="text-xs font-semibold text-gray-400 tracking-wider mb-4 uppercase">Workspace</h3>
        )}
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.name}
                to={item.path}
                title={collapsed ? item.name : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
                    collapsed && 'justify-center px-0',
                    isActive
                      ? 'bg-primary-600 text-white font-medium'
                      : 'text-gray-300 hover:bg-white/10'
                  )
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span className="truncate">{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className={cn('mt-auto py-6 space-y-1', collapsed ? 'px-3' : 'px-6')}>
        <NavLink
          to="/settings"
          title={collapsed ? 'Settings' : undefined}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
              collapsed && 'justify-center px-0',
              isActive
                ? 'bg-primary-600 text-white font-medium'
                : 'text-gray-300 hover:bg-white/10'
            )
          }
        >
          <Settings className="w-5 h-5 shrink-0" />
          {!collapsed && <span>Settings</span>}
        </NavLink>
        <button
          type="button"
          onClick={logout}
          title={collapsed ? 'Log out' : undefined}
          className={cn(
            'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-300 hover:bg-red-500/20 hover:text-red-200 transition-colors',
            collapsed && 'justify-center px-0'
          )}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {!collapsed && <span>Log out</span>}
        </button>
      </div>
    </aside>
  );
}
