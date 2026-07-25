import { NavLink, Outlet, Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import {
  Package,
  Users,
  MapPin,
  MessageSquare,
  ToggleRight,
  Receipt,
  LogOut,
  Menu,
  Bell,
  Building2,
  X,
  Settings,
  PackagePlus,
  Coins,
  Bot,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";

const navItems = [
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/stores", label: "Stores", icon: Building2 },
  { to: "/admin/scraper-stores", label: "Scraper Stores", icon: Bot },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/regions", label: "Regions", icon: MapPin },
  { to: "/admin/comments", label: "Comments", icon: MessageSquare },
  { to: "/admin/features", label: "Features", icon: ToggleRight },
  { to: "/admin/settings", label: "Settings", icon: Settings },
  { to: "/admin/packs", label: "Packs", icon: PackagePlus },
  { to: "/admin/payments", label: "Payments", icon: Receipt },
  { to: "/admin/credits", label: "Credits", icon: Coins },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
];

const AdminLayout = () => {
  const { user, isLoading, logout } = useAuth();
  const isMobile = useIsMobile();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Close sidebar on route change (mobile)
  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground text-sm animate-fade-in">
          Loading…
        </p>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (user.Role !== "admin") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-serif font-semibold text-foreground mb-2">
            Access Denied
          </h1>
          <p className="text-muted-foreground text-sm mb-4">
            Admin privileges required
          </p>
          <Button variant="outline" onClick={logout}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  const handleNavClick = () => {
    if (isMobile) setSidebarOpen(false);
  };

  const sidebarContent = (
    <>
      <div className="flex items-center h-14 px-3 border-b border-border">
        {isMobile ? (
          <>
            <span className="font-serif font-semibold text-foreground text-sm flex-1">
              Admin
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed(!collapsed)}
              className="shrink-0"
            >
              <Menu className="h-4 w-4" />
            </Button>
            {!collapsed && (
              <span className="ml-2 font-serif font-semibold text-foreground text-sm truncate">
                Admin
              </span>
            )}
          </>
        )}
      </div>

      <nav className="flex-1 py-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={handleNavClick}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 px-3 py-2 mx-1 rounded text-sm transition-colors",
                isActive
                  ? "bg-secondary text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/50",
              )
            }
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {(isMobile || !collapsed) && (
              <span className="truncate">{item.label}</span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border p-2">
        <Button
          variant="ghost"
          size={!isMobile && collapsed ? "icon" : "default"}
          onClick={logout}
          className={cn(
            "w-full text-muted-foreground hover:text-foreground",
            (isMobile || !collapsed) && "justify-start",
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(isMobile || !collapsed) && (
            <span className="ml-2 text-sm">Sign out</span>
          )}
        </Button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Mobile: top bar with hamburger */}
      {isMobile && (
        <header className="fixed top-0 left-0 right-0 z-40 h-14 flex items-center px-3 border-b border-border bg-card">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-4 w-4" />
          </Button>
          <span className="ml-2 font-serif font-semibold text-foreground text-sm">
            Admin
          </span>
        </header>
      )}

      {/* Mobile: overlay sidebar */}
      {isMobile && sidebarOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border flex flex-col animate-fade-in">
            {sidebarContent}
          </aside>
        </>
      )}

      {/* Desktop: static sidebar */}
      {!isMobile && (
        <aside
          className={cn(
            "h-screen sticky top-0 border-r border-border bg-card flex flex-col transition-all duration-300",
            collapsed ? "w-14" : "w-56",
          )}
        >
          {sidebarContent}
        </aside>
      )}

      {/* Main content */}
      <main className={cn("flex-1 min-w-0", isMobile && "pt-14")}>
        <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AdminLayout;
