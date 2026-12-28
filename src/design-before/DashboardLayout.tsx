import React, { ReactNode, useState, useRef, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { getDashboardPath, ROLE_LABELS } from "@/lib/auth";
import {
  LayoutDashboard, FileText, Users, Building2, UserCheck, BarChart3,
  LogOut, Menu, X, Car, Bell, CreditCard, Shield, ChevronLeft, ChevronRight, MapPin, UserPlus, Settings,
  Wallet, Receipt, ShieldCheck, Sliders, ChevronDown, ChevronUp, Folder, Copy, Share2, UserCircle, Download, Eye, Calendar, Phone, Database, Zap, Globe, Calculator, Percent, Search, FilePlus
} from 'lucide-react';
import MobileBottomNav from '@/components/MobileBottomNav';
import MobilePremiumDrawer from '@/components/MobilePremiumDrawer';
import Navbar from '@/components/Navbar';
import { toast } from 'sonner';
import NotificationBell from '@/components/NotificationBell';
import { NAV_ITEMS, useNavItems } from "@/components/DashboardLayout";


// The earlier sidebar layout, kept for phones and tablets.
export default function DashboardLayoutBefore({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const logo = "/Finonest%20logo.png?v=2";
  const location = useLocation();
  const navigate = useNavigate();

  // Same menu list as the desktop top bar (role, permission and page-access rules).
  const filteredNav = useNavItems();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem("sidebarCollapsed");
    return saved === "true";
  });
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () => {
      try {
        const saved = localStorage.getItem("sidebarExpandedGroups");
        return saved ? JSON.parse(saved) : {};
      } catch {
        return {};
      }
    },
  );
  const [flyoutGroup, setFlyoutGroup] = useState<string | null>(null);

  // Save collapse state to localStorage
  React.useEffect(() => {
    localStorage.setItem("sidebarCollapsed", String(collapsed));
    window.dispatchEvent(new Event("storage"));
  }, [collapsed]);

  // Save expandedGroups to localStorage whenever it changes
  React.useEffect(() => {
    localStorage.setItem(
      "sidebarExpandedGroups",
      JSON.stringify(expandedGroups),
    );
  }, [expandedGroups]);

  // Auto-expand the group that contains the active route, and collapse others
  React.useEffect(() => {
    setExpandedGroups(() => {
      const next: Record<string, boolean> = {};
      NAV_ITEMS.forEach((item) => {
        if (item.children) {
          // const hasActive = item.children.some((child) => {
          //   const cleanPath = location.pathname.replace(/\/$/, "");
          //   const cleanChild = child.path.replace(/\/$/, "");
          //   return (
          //     cleanPath === cleanChild ||
          //     (cleanChild !== "/dashboard" &&
          //       cleanPath.startsWith(cleanChild + "/"))
          //   );
          // });
          const cleanPath = location.pathname.replace(/\/$/, "");
          const cleanItem = (item.path || "").replace(/\/$/, "");

          const hasActive =
            // Parent route active
            (cleanItem && cleanPath === cleanItem) ||

            // Any child active
            item.children.some((child) => {
              const cleanChild = child.path.replace(/\/$/, "");

              return (
                cleanPath === cleanChild ||
                (cleanChild !== "/dashboard" &&
                  cleanPath.startsWith(cleanChild + "/"))
              );
            });
          next[item.label] = hasActive;
        }
      });
      return next;
    });
  }, [location.pathname]);

  // Listen for openSidebar event (e.g. from MobileBottomNav)
  React.useEffect(() => {
    const handleOpenSidebar = () => setSidebarOpen(true);
    window.addEventListener("openSidebar", handleOpenSidebar);
    return () => window.removeEventListener("openSidebar", handleOpenSidebar);
  }, []);

  if (!user) return null;

  const allRoutes = useMemo(() => {
    const routes: string[] = [];
    filteredNav.forEach((item) => {
      if (item.path) {
        routes.push(item.path);
      }
      if (item.children) {
        item.children.forEach((child) => {
          if (child.path) {
            routes.push(child.path);
          }
        });
      }
    });
    return routes;
  }, [filteredNav]);

  // Get current route index
  const currentRouteIndex = allRoutes.indexOf(location.pathname);

  const toggleGroup = (label: string) => {
    if (collapsed) {
      setCollapsed(false);
      setExpandedGroups((prev) => ({ ...prev, [label]: true }));
    } else {
      setExpandedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
    }
  };

  const activeCutoutLabel = useMemo(() => {
    const activeItem = filteredNav.find((item) => {
      // if (item.children) {
      //   return item.children.some((child) => {
      //     const cleanPath = location.pathname.replace(/\/$/, "");
      //     const cleanChild = child.path.replace(/\/$/, "");
      //     if (cleanPath === cleanChild) return true;
      //     if (
      //       cleanChild !== "/dashboard" &&
      //       cleanPath.startsWith(cleanChild + "/")
      //     )
      //       return true;
      //     return false;
      //   });
      // }
      if (item.children) {
        const cleanPath = location.pathname.replace(/\/$/, "");
        const cleanItem = (item.path || "").replace(/\/$/, "");

        // Parent route bhi active ho
        if (cleanItem && cleanPath === cleanItem) {
          return true;
        }

        return item.children.some((child) => {
          const cleanChild = child.path.replace(/\/$/, "");

          return (
            cleanPath === cleanChild ||
            (cleanChild !== "/dashboard" &&
              cleanPath.startsWith(cleanChild + "/"))
          );
        });
      }
      const cleanPath = location.pathname.replace(/\/$/, "");
      const cleanItem = (item.path || "").replace(/\/$/, "");
      if (cleanPath === cleanItem) return true;
      if (cleanItem !== "/dashboard" && cleanPath.startsWith(cleanItem + "/"))
        return true;
      return false;
    });
    return activeItem?.label || null;
  }, [location.pathname, filteredNav]);

  const handleLogout = async () => {
    if (await logout()) navigate("/login");
  };

  const handleLogoClick = () => {
    navigate(getDashboardPath(user?.role));
  };

  const initials = user.name
    ? user.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase()
    : user.phone.slice(0, 2).toUpperCase();

  const navTitle = location.pathname.endsWith("dashboard")
    ? `Welcome, ${user.name || "User"}`
    : undefined;

  const isLeadsPage = useMemo(() => {
    const path = location.pathname.toLowerCase();
    return (
      path === "/leads-list" ||
      path === "/ops/leads" ||
      path === "/add-lead" ||
      path.startsWith("/leads/")
    );
  }, [location.pathname]);

  const isFullBleed = useMemo(() => {
    const path = location.pathname.toLowerCase();
    return (
      path === "/dashboard" ||
      path === "/" ||
      path === "/profile" ||
      path === "/leads-list" ||
      path === "/loans" ||
      path === "/add-lead" ||
            path === "/payouts" ||
      path.startsWith("/payouts") ||
      path === "/tools/emi-calculator" ||
      path.startsWith("/loans/") ||
      path.startsWith("/leads/") 
    );
  }, [location.pathname]);

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-sidebar">
      {/* Desktop Sidebar (Hidden on mobile) */}
      <aside
        data-sidebar="sidebar"
        data-state={collapsed ? "collapsed" : "expanded"}
        className={`hidden lg:flex flex-col lg:static inset-y-0 left-0 z-[90] bg-sidebar transition-all duration-300 shadow-none rounded-none w-auto
          ${collapsed ? "lg:w-[3.5rem] overflow-visible" : "lg:w-[13rem] overflow-hidden"}
        `}
        style={{ height: "100dvh" }}
      >
        {/* Logo */}
        <div
          className={`h-[80px] flex items-center pb-2 shrink-0 relative z-[100] bg-sidebar border-b border-sidebar-border
          ${collapsed ? "justify-center px-2" : "justify-between px-3"}`}
        >
          {collapsed ? (
            <button
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="flex items-center justify-center hover:scale-105 transition-transform"
            >
              <img
                src="/FN ICON PNG1.png"
                alt="FI"
                className="h-14 w-14 rounded-lg object-cover"
              />
            </button>
          ) : (
            <>
              <button
                onClick={handleLogoClick}
                className="flex-1 min-w-0 flex items-center justify-center hover:opacity-80 transition-opacity text-left pl-2"
              >
                <img
                  src={logo}
                  alt="Finonest India"
                  className="h-14 w-full max-w-[150px] object-contain drop-shadow-md"
                />
              </button>
              <button
                onClick={() => setCollapsed(true)}
                className="hidden lg:flex shrink-0 p-1.5 rounded-lg text-sidebar-muted hover:text-sidebar-accent-foreground hover:bg-sidebar-accent transition-all duration-200"
                title="Collapse sidebar"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="lg:hidden ml-auto text-sidebar-foreground/60 hover:text-sidebar-foreground transition-colors"
                onClick={() => setSidebarOpen(false)}
              >
                <X size={20} />
              </button>
            </>
          )}
        </div>

        {/* Nav */}
        <nav
          className={`flex-1 pt-4 pb-2 relative z-10 custom-scrollbar ${collapsed ? "overflow-visible" : "overflow-y-auto"}`}
        >
          {filteredNav.map((item) => {
            if (item.children) {
              const isExpanded = expandedGroups[item.label];
              const hasActiveChild = item.children.some(
                (child) => location.pathname === child.path,
              );
              const showCutout = activeCutoutLabel === item.label;

              return (
                <div
                  key={item.label}
                  className="flex flex-col mb-0.5 relative w-full group"
                >
                  {/* Group Header Button */}
                  <button
                    onClick={() => {
                      toggleGroup(item.label);
                      if (item.path) {
                        navigate(item.path);
                      }
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`group flex items-center gap-2 transition-all duration-300 relative outline-none focus:outline-none ${showCutout
                      ? `sidebar-active-cutout bg-white text-[#1e293b] text-[13px] tracking-wide font-bold z-10 w-[calc(100%-0.5rem)] ml-2 mr-0 my-0.5 ${collapsed ? "py-3 px-2 justify-center" : "py-3 pl-4 pr-2"}`
                      : `mx-2 my-0.5 rounded-lg text-xs font-bold text-sidebar-muted hover:text-sidebar-accent-foreground hover:bg-sidebar-accent ${collapsed
                        ? "py-3 px-2 justify-center"
                        : "py-3 pl-4 pr-2"
                      } ${hasActiveChild ||
                        isExpanded ||
                        flyoutGroup === item.label
                        ? "text-sidebar-accent-foreground"
                        : ""
                      }`
                      }`}
                  >
                    <span
                      className={`shrink-0 transition-colors duration-300 ${showCutout
                        ? "text-[#00A859] scale-110 drop-shadow-sm"
                        : hasActiveChild ||
                          isExpanded ||
                          flyoutGroup === item.label
                          ? "text-sidebar-accent-foreground"
                          : "text-sidebar-muted group-hover:text-sidebar-accent-foreground"
                        }`}
                    >
                      {item.icon}
                    </span>
                    {!collapsed && (
                      <>
                        <span className="truncate tracking-wide flex-1 text-left text-xs">
                          {item.label}
                        </span>
                        {!isExpanded && (
                          <span className="text-sidebar-muted transition-transform duration-300">
                            <ChevronDown size={14} />
                          </span>
                        )}
                      </>
                    )}
                  </button>

                  {/* Hover Sublist Popover for Collapsed Sidebar */}
                  {collapsed && (
                    <div
                      className={`absolute left-full ml-1 opacity-0 pointer-events-none translate-x-[-10px] scale-95 transition-[opacity,transform] duration-300 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:scale-100 z-[120] w-56 p-2 bg-sidebar border border-sidebar-border rounded-2xl shadow-2xl backdrop-blur-2xl before:absolute before:-left-2 before:w-2 before:top-0 before:bottom-0 before:content-[''] ${item.label === "Administration" ? "top-[-120px]" : "top-0"}`}
                    >
                      {/* Popover Header showing Group Name */}
                      <p className="text-[10px] font-extrabold text-sidebar-muted uppercase tracking-widest px-3 pb-2 pt-1 border-b border-sidebar-border mb-2">
                        {item.label}
                      </p>
                      <div className="flex flex-col gap-0.5 px-1 py-1">
                        {item.children.map((child) => {
                          const childActive = location.pathname === child.path;
                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              onClick={() => setSidebarOpen(false)}
                              className={`flex items-center gap-3 py-2 px-3 rounded-lg text-[13px] transition-colors duration-300 ${childActive
                                ? "text-sidebar-accent-foreground font-bold bg-sidebar-accent"
                                : "text-sidebar-muted hover:text-sidebar-accent-foreground hover:bg-sidebar-accent"
                                }`}
                            >
                              <span className="shrink-0">
                                {child.icon || (
                                  <div className="w-1.5 h-1.5 rounded-full bg-current" />
                                )}
                              </span>
                              <span className="truncate tracking-wide">
                                {child.label}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Dropdown Children for Expanded Sidebar */}
                  {!collapsed && (
                    <div
                      className="overflow-hidden transition-all duration-300 ease-in-out relative z-10"
                      style={{
                        maxHeight: isExpanded
                          ? `${item.children.length * 44 + 40}px`
                          : "0px",
                        opacity: isExpanded ? 1 : 0,
                      }}
                    >
                      <div className="flex flex-col gap-0.5 mx-2 mt-1 mb-1.5 p-2 rounded-2xl bg-sidebar-accent">
                        {item.children.map((child) => {
                          const childActive = location.pathname === child.path;

                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              onClick={() => setSidebarOpen(false)}
                              className={`flex items-center gap-3 py-2 px-3 text-[13px] transition-colors duration-300 rounded-lg ${childActive
                                ? "text-sidebar-accent-foreground font-bold"
                                : "text-sidebar-muted hover:text-sidebar-accent-foreground"
                                }`}
                            >
                              <span className="shrink-0">
                                {child.icon || (
                                  <div className="w-1.5 h-1.5 rounded-full bg-current" />
                                )}
                              </span>
                              <span className="truncate tracking-wide">
                                {child.label}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const showCutout = activeCutoutLabel === item.label;
            return (
              <div key={item.path} className="w-full">
                <Link
                  to={item.path || "#"}
                  onClick={() => setSidebarOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={`group flex items-center gap-3 transition-all duration-300 relative outline-none focus:outline-none ${showCutout
                    ? `sidebar-active-cutout bg-white text-[#1e293b] text-[13px] tracking-wide font-bold z-10 w-[calc(100%-0.5rem)] ml-2 mr-0 my-0.5 ${collapsed ? "py-3 px-2 justify-center" : "py-3 pl-4 pr-2"}`
                    : `mx-2 my-0.5 rounded-xl text-xs font-bold text-sidebar-muted hover:text-sidebar-accent-foreground hover:bg-sidebar-accent ${collapsed
                      ? "py-3 px-2 justify-center"
                      : "py-3 pl-4 pr-2"
                    }`
                    }`}
                >
                  <span
                    className={`${showCutout ? "text-[#00A859] scale-110 drop-shadow-sm" : "text-sidebar-muted group-hover:text-sidebar-accent-foreground"} transition-all duration-300`}
                  >
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              </div>
            );
          })}
        </nav>

        {/* User */}
        <div
          className={`px-2 pb-1.5 pt-1.5 border-t border-sidebar-border ${collapsed ? "flex flex-col items-center gap-1.5" : ""}`}
        >
          {/* Refer Code Section */}
          {["team_leader", "branch_manager", "dsa", "sales_manager"].includes(
            user.role,
          ) &&
            user.refer_code &&
            (collapsed ? (
              <div
                className="w-8 h-8 rounded-lg bg-sidebar-primary/10 flex items-center justify-center hover:bg-sidebar-accent transition-colors cursor-pointer group relative"
                title="Refer Code"
              >
                <Share2 size={14} className="text-white" />
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-sidebar-accent text-sidebar-foreground text-[9px] px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  {user.refer_code}
                </div>
              </div>
            ) : (
              <div className="mb-2 px-2 py-1.5 rounded-2xl bg-sidebar-accent">
                <p className="text-[9px] font-bold text-sidebar-muted mb-1">
                  Refer Code
                </p>
                <div className="flex items-center gap-1">
                  <code className="flex-1 text-[9px] font-mono font-bold text-white bg-sidebar-accent/40 px-1.5 py-1 rounded">
                    {user.refer_code}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(user.refer_code);
                      toast.success("Refer code copied!");
                    }}
                    className="p-1 rounded hover:bg-sidebar-accent text-sidebar-foreground/70 hover:text-sidebar-foreground transition-colors"
                    title="Copy"
                  >
                    <Copy size={11} />
                  </button>
                </div>
              </div>
            ))}
          {!collapsed && (
            <div className="flex items-center gap-2 px-2 py-1.5 mb-1 rounded-2xl bg-sidebar-accent">
              <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#1e293b] font-bold text-[9px] shrink-0">
                {initials}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] font-bold text-sidebar-foreground truncate">
                  {user.name || "User"}
                </p>
                <p className="text-[8px] font-medium text-sidebar-muted">
                  {user.role ? ROLE_LABELS[user.role] : "N/A"}
                </p>
              </div>
            </div>
          )}
          {collapsed ? (
            <button
              onClick={handleLogout}
              title="Logout"
              className="p-2 rounded-lg text-red-300 hover:text-red-200 hover:bg-red-500/10 transition-all duration-300 border border-transparent hover:border-red-500/20"
            >
              <LogOut size={16} />
            </button>
          ) : (
            <div className="flex flex-col gap-1 w-full">
              <button
                onClick={() => navigate('/account-deletion')}
                className="text-[8px] text-sidebar-foreground/40 hover:text-red-300 transition-colors text-center py-0.5"
              >
                Delete Account
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[9px] font-bold text-red-300 hover:text-white hover:bg-red-500 transition-all duration-300 w-full border border-red-500/20 hover:border-transparent hover:shadow-md"
              >
                <LogOut size={14} />
                Logout
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Premium 3D Drawer (Hidden on Desktop) */}
      <MobilePremiumDrawer
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        filteredNav={filteredNav}
        user={user}
        initials={initials}
        handleLogout={handleLogout}
      />

      {/* Behind layer shadow effect for mobile 3D drawer */}
      <div
        className="fixed inset-0 bg-white/30 z-20 transition-all duration-300 origin-left pointer-events-none lg:hidden"
        style={{
          transform: sidebarOpen
            ? "translateX(66%) scale(0.66)"
            : "translateX(0) scale(1)",
          borderRadius: sidebarOpen ? "24px" : "0px",
          opacity: sidebarOpen ? 1 : 0,
        }}
      />

      <div
        className={`flex-1 flex flex-col min-h-0 overflow-hidden lg:rounded-l-[2.5rem] relative z-30 lg:z-0 transition-all duration-300 origin-left ${isFullBleed ? "bg-[#F5F7FA] lg:bg-white" : "bg-background lg:bg-white"
          }`}
        style={
          sidebarOpen && window.innerWidth < 1024
            ? {
              transform: "translateX(75%) scale(0.7)",
              borderRadius: "24px",
            }
            : {}
        }
      >
        {/* Transparent tap-to-close overlay on Mobile when drawer is open */}
        {sidebarOpen && (
          <div
            className="absolute inset-0 z-50 lg:hidden cursor-pointer"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <div className="hidden lg:block">
          <Navbar title={navTitle} showTimeline={true} showExport={true} navigation={filteredNav} />
        </div>

        <main
          className={`flex-1 overflow-y-auto overflow-x-hidden ${isFullBleed ? "pt-0 pb-0" : "pt-0 sm:pt-4"
            }`}
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 5rem)",
          }}
        >
          {/* RWD fluid container: tight on mobile, comfortable on desktop */}
          <div
            className={`animate-fade-in w-full ${isFullBleed ? "p-0 sm:pl-6 sm:pt-6 sm:pr-6 m-0" : "page-container pb-3 sm:py-4 xl:py-5"}`}
          >
            {children}
          </div>
        </main>

        {/* Bottom Navigation — mobile & tablet only (Inside scaling container) */}
        <div className="absolute bottom-0 left-0 right-0 lg:hidden z-50 pointer-events-auto">
          <MobileBottomNav />
        </div>
      </div>
    </div>
  );
}
