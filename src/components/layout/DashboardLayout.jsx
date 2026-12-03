import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  Bell,
  BookOpen,
  LogOut,
  Menu,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import SupportChatbot from "../chatbot/SupportChatbot";

export function DashboardLayout({
  portalLabel = "PORTAL",
  menuItems = [],
  bottomItems = [],
  pageTitle = "Dashboard",
  breadcrumb = "CampusConnect AI",
  userName = "User",
  userMeta = "",
  avatarUrl = "",
  unreadCount = 0,
  onNotificationClick,
  onLogout,
  demoMode = false,
  onToggleDemoMode,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = () => setSidebarOpen(false);

  const renderNavItem = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={closeSidebar}
        className={({ isActive }) =>
          `flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
            isActive
              ? "bg-[#2160F5] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`
        }
      >
        {({ isActive }) => (
          <>
            <span className="flex items-center gap-3 min-w-0">
              {Icon ? (
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-white" : "text-slate-500"
                  }`}
                />
              ) : null}
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-blue-50 text-[#2160F5]"
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-900 flex">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={closeSidebar}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="flex h-18 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2160F5] text-white shadow-xs">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-900">
                CampusConnect <span className="text-[#2160F5]">AI</span>
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {portalLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSidebar}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto px-3.5 py-5">
          <p className="mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Main Menu
          </p>
          <nav className="space-y-1">{menuItems.map(renderNavItem)}</nav>
        </div>

        {/* Bottom Menu */}
        <div className="border-t border-slate-100 px-3.5 py-4 space-y-1">
          {bottomItems.map(renderNavItem)}
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-rose-600 transition hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-20 flex h-18 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900">
                {pageTitle}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {breadcrumb}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {onToggleDemoMode ? (
              <button
                type="button"
                onClick={onToggleDemoMode}
                title="Toggle sample demo data preview"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  demoMode
                    ? "border-blue-200 bg-blue-50 text-[#2160F5]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {demoMode ? "Demo Preview: ON" : "Demo Preview"}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onNotificationClick}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </button>

            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
              <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-[#2160F5]">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={userName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound className="h-4 w-4" />
                )}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-slate-900 leading-tight">
                  {userName}
                </p>
                {userMeta ? (
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {userMeta}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {/* Demo Mode Notice */}
        {demoMode ? (
          <div className="border-b border-blue-200/80 bg-blue-50/90 px-4 py-2 text-xs font-medium text-[#2160F5] sm:px-6 lg:px-8">
            Sample Demo Preview active — displaying consistent CampusConnect AI sample records for{" "}
            <strong>{userName}</strong>. Turn off Demo Preview in the top bar anytime to view only live database records.
          </div>
        ) : null}

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200/80 bg-white px-4 py-3.5 text-xs text-slate-500 sm:px-6 lg:px-8">
          © 2026 CampusConnect AI. All rights reserved.
        </footer>
      </div>

      {/* Floating Support Chatbot (Student, Teacher, Parent Portals) */}
      <SupportChatbot />
    </div>
  );
}

export default DashboardLayout;