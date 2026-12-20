import {
  Clapperboard,
  Server,
  Folder,
  Upload,
} from "lucide-react";

import {
  Link,
  NavLink,
} from "react-router-dom";

import BackendStatus from "./BackendStatus";

import DatabaseStatus from "./DatabaseStatus";

export default function Navbar() {
  const appName =
    import.meta.env.VITE_APP_NAME ||
    "ScriptVision AI";

  const navClass = ({ isActive }) =>
    `flex items-center gap-2 text-sm transition ${
      isActive
        ? "text-violet-400"
        : "text-zinc-400 hover:text-white"
    }`;

  return (
    <header className="border-b border-white/10
                       bg-[#0a0a0f]">

      <nav className="mx-auto flex max-w-7xl
                      flex-wrap items-center
                      justify-between gap-5 px-6 py-5">

        <Link
          to="/"
          className="flex items-center gap-3"
        >

          <div className="flex h-10 w-10
                          items-center justify-center
                          rounded-xl bg-violet-600">
            <Clapperboard size={22} />
          </div>

          <div>
            <h1 className="text-lg font-bold">
              {appName}
            </h1>

            <p className="text-[10px]
                          tracking-widest
                          text-zinc-500">
              VIDEO INTELLIGENCE
            </p>
          </div>

        </Link>

        <div className="flex flex-wrap
                        items-center gap-5">

          <NavLink
            to="/"
            end
            className={navClass}
          >
            Home
          </NavLink>

          <NavLink
            to="/projects"
            className={navClass}
          >
            <Folder size={16} />
            Projects
          </NavLink>
        <NavLink
  to="/upload"
  className={navClass}
>
  <Upload size={16} />

  Upload
</NavLink>
          <NavLink
            to="/system"
            className={navClass}
          >
            <Server size={16} />
            System
          </NavLink>

          <BackendStatus />

          <DatabaseStatus />

        </div>

      </nav>

    </header>
  );
}