import { useCallback, useEffect, useMemo, useState } from "react";
import "./styles.css";
import { StoreProvider, useStore } from "./lib/store";
import { Icon, NavContext } from "./components/ui";
import Dashboard from "./pages/Dashboard";
import SelfAnalysis from "./pages/SelfAnalysis";
import Companies from "./pages/Companies";
import EsWriter from "./pages/EsWriter";
import Interview from "./pages/Interview";
import Schedule from "./pages/Schedule";
import Settings from "./pages/Settings";

const PAGES = [
  { id: "home", label: "ホーム", icon: "home", Comp: Dashboard },
  { id: "self", label: "自己分析", icon: "user", Comp: SelfAnalysis },
  { id: "companies", label: "企業研究", icon: "building", Comp: Companies },
  { id: "es", label: "ES・志望動機", short: "ES作成", icon: "pen", Comp: EsWriter },
  { id: "interview", label: "面接練習", icon: "mic", Comp: Interview },
  { id: "schedule", label: "スケジュール", short: "予定", icon: "calendar", Comp: Schedule },
  { id: "settings", label: "設定", icon: "settings", Comp: Settings },
];
const MOBILE_TABS = ["home", "self", "companies", "es", "interview"];

function readHash() {
  const [page, query] = window.location.hash.replace(/^#\/?/, "").split("?");
  const params = Object.fromEntries(new URLSearchParams(query || ""));
  return { page: PAGES.some((p) => p.id === page) ? page : "home", params };
}

function Shell() {
  const { settings, updateSettings } = useStore();
  const [route, setRoute] = useState(readHash);

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.dark ? "dark" : "light";
  }, [settings.dark]);

  const go = useCallback((page, params = {}, { replace = false } = {}) => {
    const q = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v != null && v !== "")
    ).toString();
    const hash = `#/${page}${q ? `?${q}` : ""}`;
    if (replace) window.location.replace(hash);
    else window.location.hash = hash;
    window.scrollTo({ top: 0 });
  }, []);

  const nav = useMemo(() => ({ ...route, go }), [route, go]);
  const current = PAGES.find((p) => p.id === route.page) || PAGES[0];
  const Page = current.Comp;

  return (
    <NavContext.Provider value={nav}>
      <div className="app">
        <aside className="sidebar">
          <div className="brand" onClick={() => go("home")}>
            <span className="brand-mark">就</span>
            <div>
              <strong>就活ナビ</strong>
              <small>AI就活パートナー</small>
            </div>
          </div>
          <nav className="side-nav">
            {PAGES.map((p) => (
              <button
                type="button"
                key={p.id}
                className={`side-link ${route.page === p.id ? "active" : ""}`}
                onClick={() => go(p.id)}
              >
                <Icon name={p.icon} size={19} />
                {p.label}
              </button>
            ))}
          </nav>
          <button
            type="button"
            className="side-link theme-toggle"
            onClick={() => updateSettings({ dark: !settings.dark })}
          >
            <Icon name={settings.dark ? "sun" : "moon"} size={19} />
            {settings.dark ? "ライトモード" : "ダークモード"}
          </button>
        </aside>

        <header className="topbar">
          <div className="brand" onClick={() => go("home")}>
            <span className="brand-mark">就</span>
            <strong>就活ナビ</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="icon-btn" aria-label="スケジュール" onClick={() => go("schedule")}>
              <Icon name="calendar" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="テーマ切替"
              onClick={() => updateSettings({ dark: !settings.dark })}
            >
              <Icon name={settings.dark ? "sun" : "moon"} />
            </button>
            <button type="button" className="icon-btn" aria-label="設定" onClick={() => go("settings")}>
              <Icon name="settings" />
            </button>
          </div>
        </header>

        <main className="main" key={route.page}>
          <Page />
        </main>

        <nav className="bottom-nav">
          {MOBILE_TABS.map((id) => {
            const p = PAGES.find((x) => x.id === id);
            return (
              <button
                type="button"
                key={id}
                className={`bottom-link ${route.page === id ? "active" : ""}`}
                onClick={() => go(id)}
              >
                <Icon name={p.icon} size={21} />
                <span>{p.short || p.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </NavContext.Provider>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
