import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  NavLink,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  Clapperboard,
  LayoutDashboard,
  FolderOpen,
  Plus,
  Menu,
  X,
  Activity,
} from "lucide-react";

import useSystemStatus from "../hooks/useSystemStatus";


const navigation = [
  {
    label: "Dashboard",
    path: "/",
    icon: LayoutDashboard,
  },
  {
    label: "New project",
    path: "/upload",
    icon: Plus,
  },
  {
    label: "Project history",
    path: "/projects",
    icon: FolderOpen,
  },
];


function getPageTitle(pathname) {

  if (pathname === "/") {
    return "Dashboard";
  }

  if (pathname === "/upload") {
    return "New project";
  }

  if (pathname === "/projects") {
    return "Project history";
  }

  if (pathname.startsWith("/videos/")) {
    return "Project workspace";
  }

  return "ScriptVision AI";
}


function StatusIndicator({ label, status }) {

  const labels = {
    checking: "Checking",
    reachable: "Reachable",
    connected: "Connected",
    unavailable: "Unavailable",
    unknown: "Unknown",
  };

  const color = (
    status === "reachable"
    || status === "connected"
  )
    ? "green"
    : status === "unavailable"
      ? "red"
      : "amber";

  return (

    <div className="sv-system-row">

      <span
        className={`sv-status-dot sv-dot-${color}`}
      />

      <span>{label}</span>

      <span className="sv-system-value">
        {labels[status] || "Unknown"}
      </span>

    </div>

  );
}


export default function AppLayout() {

  const location = useLocation();

  const systemStatus = useSystemStatus();

  const [mobileOpen, setMobileOpen] =
    useState(false);

  const isWorkspace =
    location.pathname.startsWith("/videos/");


  useEffect(() => {

    if (!mobileOpen) {
      return;
    }

    function handleKeyDown(event) {

      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {

      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };

  }, [mobileOpen]);


  return (

    <div className="sv-shell">

      {mobileOpen && (

        <button
          type="button"
          className="sv-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />

      )}

      <aside
        id="sv-sidebar"
        className={`
          sv-sidebar
          ${mobileOpen ? "sv-sidebar-open" : ""}
        `}
      >

        <div className="sv-brand-row">

          <Link
            to="/"
            className="sv-brand"
            onClick={() => setMobileOpen(false)}
          >

            <div className="sv-brand-icon">
              <Clapperboard size={23} />
            </div>

            <div>

              <h1>ScriptVision AI</h1>

              <span>Video to screenplay</span>

            </div>

          </Link>

          <button
            type="button"
            className="sv-mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >

            <X size={22} />

          </button>

        </div>


        <div className="sv-nav-section">

          <p className="sv-nav-label">
            Workspace
          </p>

          <nav aria-label="Main navigation">

            {navigation.map((item) => {

              const Icon = item.icon;

              return (

                <NavLink

                  key={item.path}

                  to={item.path}

                  end={item.path === "/"}

                  onClick={() =>
                    setMobileOpen(false)
                  }

                  className={({ isActive }) => {

                    const active =
                      isActive
                      || (
                        item.path === "/projects"
                        && isWorkspace
                      );

                    return `
                      sv-nav-link
                      ${active ? "sv-nav-active" : ""}
                    `;
                  }}
                >

                  <Icon size={20} />

                  <span>{item.label}</span>

                </NavLink>

              );
            })}

          </nav>

        </div>


        <div className="sv-sidebar-footer">

          <div className="sv-system-heading">

            <Activity size={16} />

            System status

          </div>

          <StatusIndicator
            label="FastAPI"
            status={systemStatus.api}
          />

          <StatusIndicator
            label="MongoDB"
            status={systemStatus.database}
          />

          {systemStatus.checkedAt && (

            <p className="sv-last-check">

              Checked{" "}

              {systemStatus.checkedAt
                .toLocaleTimeString("en-IN")}

            </p>

          )}

        </div>

      </aside>


      <div className="sv-app-body">

        <header className="sv-topbar">

          <div className="sv-topbar-left">

            <button

              type="button"

              className="sv-mobile-toggle"

              aria-label="Open navigation"

              aria-controls="sv-sidebar"

              aria-expanded={mobileOpen}

              onClick={() => setMobileOpen(true)}
            >

              <Menu size={24} />

            </button>

            <span className="sv-page-name">

              {getPageTitle(location.pathname)}

            </span>

          </div>


          <div className="sv-topbar-right">

            <span className="sv-topbar-status">

              <span
                className={`
                  sv-status-dot

                  ${systemStatus.api === "reachable"
                    ? "sv-dot-green"
                    : systemStatus.api === "unavailable"
                      ? "sv-dot-red"
                      : "sv-dot-amber"
                  }
                `}
              />

              {systemStatus.api === "reachable"
                ? "API reachable"
                : systemStatus.api === "unavailable"
                  ? "API unavailable"
                  : "Checking API"
              }

            </span>

            {location.pathname !== "/upload" && (

              <Link
                to="/upload"
                className="
                  sv-button
                  sv-button-primary
                  sv-topbar-upload
                "
              >

                <Plus size={17} />

                <span>New project</span>

              </Link>

            )}

          </div>

        </header>


        <main className="sv-main">

          <Outlet context={systemStatus} />

        </main>

      </div>

    </div>

  );
}