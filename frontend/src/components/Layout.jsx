import { Bell, FileText, LayoutDashboard, LogOut, MessageCircle, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import PageBackdrop from "./PageBackdrop";
import { useAuth } from "../context/AuthContext";

const NAV_BY_ROLE = {
  customer: [
    { to: "/", label: "Overview", icon: LayoutDashboard },
    { to: "/health-profile", label: "Health Profile", icon: Stethoscope },
    { to: "/recommendations", label: "Recommendations", icon: Sparkles },
    { to: "/workflow", label: "Claims & Prior Auth", icon: FileText },
    { to: "/advisor", label: "AI Advisor", icon: MessageCircle },
  ],
  provider: [
    { to: "/", label: "Review Queue", icon: LayoutDashboard },
    { to: "/advisor", label: "AI Advisor", icon: MessageCircle },
  ],
  admin: [
    { to: "/", label: "Analytics", icon: LayoutDashboard },
    { to: "/advisor", label: "AI Advisor", icon: MessageCircle },
  ],
};

// Which illustrated background each route gets
const BACKDROP_BY_PATH = {
  "/health-profile": "health",
  "/recommendations": "recommendations",
  "/workflow": "workflow",
  "/advisor": "advisor",
};

function initials(name = "") {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const backdrop = BACKDROP_BY_PATH[pathname] || "overview";
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const wsRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem("insuresync_token");
    if (!token) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/notifications?token=${token}`);
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setNotifications((prev) => [{ ...data, id: Date.now(), read: false }, ...prev].slice(0, 20));
    };
    wsRef.current = ws;
    return () => ws.close();
  }, []);

  const items = NAV_BY_ROLE[user?.role] || [];
  const unread = notifications.filter((n) => !n.read).length;

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-60 bg-white border-r border-line flex flex-col shrink-0">
        <div className="px-5 py-4 flex items-center gap-2.5 border-b border-line h-16">
          <div className="w-9 h-9 rounded bg-brand flex items-center justify-center">
            <ShieldCheck size={20} className="text-white" />
          </div>
          <div>
            <div className="text-base font-semibold text-dark leading-tight">InsureSync</div>
            <div className="text-xs text-muted leading-tight">AI Platform</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded text-sm ${
                  isActive
                    ? "bg-brand-light text-brand font-medium"
                    : "text-dark-light hover:bg-gray-100"
                }`
              }
            >
              <Icon size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-4 border-t border-line">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center text-xs font-semibold shrink-0">
              {initials(user?.full_name)}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-dark truncate">{user?.full_name}</div>
              <div className="text-xs text-muted capitalize">{user?.role}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-muted hover:bg-gray-100 hover:text-danger"
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-line bg-white flex items-center justify-end px-6 gap-4 sticky top-0 z-20">
          <button
            onClick={() => {
              setShowNotifs((s) => !s);
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            }}
            className="relative p-2 rounded hover:bg-gray-100"
            aria-label="Notifications"
          >
            <Bell size={19} className="text-muted" />
            {unread > 0 && (
              <span className="absolute top-0.5 right-0.5 bg-danger text-white text-[10px] font-semibold rounded-full w-4 h-4 flex items-center justify-center">
                {unread}
              </span>
            )}
          </button>
          {showNotifs && (
            <div className="absolute right-6 top-14 w-80 bg-white border border-line rounded-md shadow-lift z-10 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-line text-sm font-medium text-dark bg-gray-50">
                Notifications
              </div>
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-sm text-muted text-center">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="px-4 py-3 border-b border-line last:border-0 text-sm">
                      <div className="font-medium text-dark capitalize">{n.type?.replace(/_/g, " ")}</div>
                      <div className="text-muted text-xs mt-0.5 capitalize">status: {n.status}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </header>
        <PageBackdrop key={backdrop} variant={backdrop} />
        <main className="page-main flex-1 p-6 md:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
