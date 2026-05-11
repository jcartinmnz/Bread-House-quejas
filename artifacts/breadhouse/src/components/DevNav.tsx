import { useLocation } from "wouter";

const LINKS = [
  { path: "/encuesta", label: "Encuesta" },
  { path: "/staff", label: "Staff" },
  { path: "/admin", label: "Admin" },
];

export default function DevNav() {
  const [location, setLocation] = useLocation();

  return (
    <div
      className="flex items-center gap-1 px-3 py-1.5 z-50"
      style={{ background: "#1A1410", borderBottom: "1px solid #2A2018" }}
    >
      <span
        className="text-xs font-bold tracking-wider mr-3"
        style={{ color: "#C8773A", fontFamily: "'DM Mono', monospace" }}
      >
        BREAD HOUSE
      </span>
      {LINKS.map(({ path, label }) => {
        const active = location === path || (path === "/staff" && location.startsWith("/staff")) || (path === "/admin" && location.startsWith("/admin"));
        return (
          <button
            key={path}
            onClick={() => setLocation(path)}
            className="px-3 py-1 rounded text-xs font-semibold transition-all"
            style={{
              fontFamily: "'DM Sans', sans-serif",
              background: active ? "#C8773A" : "transparent",
              color: active ? "#fff" : "#9A8A7A",
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
