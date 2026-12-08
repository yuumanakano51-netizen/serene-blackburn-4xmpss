import { createContext, useContext, useEffect, useRef, useState } from "react";
import { friendlyError } from "../lib/ai";

// ── アイコン（24px ストローク） ─────────────────────────────
const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  building:
    "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4",
  pen: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  mic: "M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v3",
  calendar: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 2v4M16 2v4",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
  sparkles:
    "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8zM5 2l.6 1.4L7 4l-1.4.6L5 6l-.6-1.4L3 4l1.4-.6z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  chevronLeft: "M15 18l-6-6 6-6",
  chevronRight: "M9 18l6-6-6-6",
  play: "M6 4l14 8-14 8z",
  stop: "M6 6h12v12H6z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z",
  volume: "M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14",
  refresh: "M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6",
  download: "M12 3v12M7 10l5 5 5-5M5 21h14",
  upload: "M12 21V9M7 14l5-5 5 5M5 3h14",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  chart: "M3 3v18h18M7 15l4-4 3 3 6-6",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2",
  edit: "M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z",
  menu: "M3 6h18M3 12h18M3 18h18",
  target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  flag: "M4 22V4a1 1 0 0 1 1-1h12l-2 4 2 4H5",
  bulb: "M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z",
};

export function Icon({ name, size = 18, className = "", strokeWidth = 1.9 }) {
  const d = ICONS[name];
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d && <path d={d} />}
    </svg>
  );
}

// ── ナビゲーション ─────────────────────────────────────────
export const NavContext = createContext({ page: "home", params: {}, go: () => {} });
export const useNav = () => useContext(NavContext);

// ── 基本パーツ ─────────────────────────────────────────────
export function Button({ variant = "default", size, icon, children, className = "", ...rest }) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} ${size ? `btn-${size}` : ""} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function Card({ title, icon, actions, children, className = "", ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {(title || actions) && (
        <header className="card-head">
          {title && (
            <h3 className="card-title">
              {icon && <Icon name={icon} size={18} />}
              {title}
            </h3>
          )}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, children, counter }) {
  return (
    <label className="field">
      {(label || counter) && (
        <span className="field-label">
          {label}
          {counter}
        </span>
      )}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Input(props) {
  return <input className="input" {...props} />;
}

export function TextArea({ autoGrow = true, minRows = 3, value, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!autoGrow || !ref.current) return;
    ref.current.style.height = "auto";
    ref.current.style.height = `${ref.current.scrollHeight + 2}px`;
  }, [value, autoGrow]);
  return <textarea ref={ref} className="input textarea" rows={minRows} value={value} {...props} />;
}

export function Select({ options, ...props }) {
  return (
    <select className="input select" {...props}>
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o} value={o}>
            {o}
          </option>
        ) : (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        )
      )}
    </select>
  );
}

export function Tabs({ tabs, value, onChange, className = "" }) {
  return (
    <div className={`tabs ${className}`} role="tablist">
      {tabs.map((t) => (
        <button
          type="button"
          role="tab"
          key={t.id}
          aria-selected={value === t.id}
          className={`tab ${value === t.id ? "active" : ""}`}
          onClick={() => onChange(t.id)}
        >
          {t.icon && <Icon name={t.icon} size={16} />}
          {t.label}
          {t.count != null && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Badge({ color = "#64748b", children, solid = false }) {
  return (
    <span
      className="badge"
      style={
        solid
          ? { background: color, color: "#fff", borderColor: color }
          : { color, borderColor: `${color}55`, background: `${color}14` }
      }
    >
      {children}
    </span>
  );
}

export function Stars({ value = 0, onChange, size = 16 }) {
  return (
    <span className="stars" role={onChange ? "radiogroup" : undefined}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          className={`star ${n <= value ? "on" : ""}`}
          disabled={!onChange}
          onClick={(e) => {
            e.stopPropagation();
            onChange?.(n === value ? 0 : n);
          }}
          aria-label={`${n}`}
        >
          <Icon name="star" size={size} strokeWidth={1.6} />
        </button>
      ))}
    </span>
  );
}

export function Empty({ icon = "sparkles", title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <strong>{title}</strong>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className={`modal ${wide ? "modal-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

/** 文字数カウンター。上限の90〜100%で「ちょうど良い」表示 */
export function CharCount({ text = "", limit }) {
  const n = [...text.replace(/\n/g, "")].length;
  let cls = "";
  if (limit) {
    if (n > limit) cls = "over";
    else if (n >= limit * 0.9) cls = "good";
    else if (n >= limit * 0.8) cls = "near";
  }
  return (
    <span className={`charcount ${cls}`}>
      {n}
      {limit ? ` / ${limit}字` : "字"}
    </span>
  );
}

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return [copied, copy];
}

export function CopyButton({ text, size = "sm", label = "コピー" }) {
  const [copied, copy] = useCopy();
  return (
    <Button size={size} variant="ghost" icon={copied ? "check" : "copy"} onClick={() => copy(text)}>
      {copied ? "コピーしました" : label}
    </Button>
  );
}

// ── 簡易 Markdown レンダラー（AI出力用） ─────────────────────
function inline(text, keyBase) {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) {
      parts.push(<strong key={`${keyBase}-${i++}`}>{tok.slice(2, -2)}</strong>);
    } else {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      parts.push(
        <a key={`${keyBase}-${i++}`} href={lm[2]} target="_blank" rel="noreferrer noopener">
          {lm[1]}
        </a>
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function Markdown({ text = "" }) {
  const lines = text.split("\n");
  const out = [];
  let list = null;
  const flush = () => {
    if (list) {
      const Tag = list.ordered ? "ol" : "ul";
      out.push(
        <Tag key={`l${out.length}`}>
          {list.items.map((it, i) => (
            <li key={i}>{inline(it, `li${out.length}-${i}`)}</li>
          ))}
        </Tag>
      );
      list = null;
    }
  };
  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    const ul = line.match(/^\s*[-*・]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (h) {
      flush();
      const level = Math.min(h[1].length + 2, 6);
      const Tag = `h${level}`;
      out.push(<Tag key={idx}>{inline(h[2], `h${idx}`)}</Tag>);
    } else if (ul || ol) {
      const ordered = Boolean(ol && !ul);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((ul || ol)[1]);
    } else if (/^-{3,}$/.test(line.trim())) {
      flush();
      out.push(<hr key={idx} />);
    } else if (!line.trim()) {
      flush();
    } else {
      flush();
      out.push(<p key={idx}>{inline(line, `p${idx}`)}</p>);
    }
  });
  flush();
  return <div className="md">{out}</div>;
}

// ── AI 呼び出しの状態管理フック ──────────────────────────────
export function useAI() {
  const [state, setState] = useState({ loading: false, text: "", error: "" });
  const ctrlRef = useRef(null);
  useEffect(() => () => ctrlRef.current?.abort(), []);

  const run = async (fn) => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setState({ loading: true, text: "", error: "" });
    try {
      const out = await fn({
        signal: ctrl.signal,
        onText: (t) => setState((s) => ({ ...s, text: t })),
      });
      setState((s) => ({
        ...s,
        loading: false,
        text: typeof out === "string" ? out : s.text,
      }));
      return out;
    } catch (e) {
      if (ctrl.signal.aborted) {
        setState((s) => ({ ...s, loading: false }));
      } else {
        setState((s) => ({ ...s, loading: false, error: friendlyError(e) }));
      }
      return null;
    }
  };
  return {
    ...state,
    run,
    stop: () => ctrlRef.current?.abort(),
    reset: () => setState({ loading: false, text: "", error: "" }),
    setText: (text) => setState((s) => ({ ...s, text })),
  };
}

export function Spinner({ label = "AIが考えています…" }) {
  return (
    <span className="spinner-wrap">
      <span className="spinner" />
      {label}
    </span>
  );
}

/** APIキー未設定時の案内 */
export function NeedKey({ compact }) {
  const { go } = useNav();
  return (
    <div className={`notice ${compact ? "notice-compact" : ""}`}>
      <Icon name="sparkles" />
      <div>
        <strong>AI機能を使うには Claude の APIキーを設定してください。</strong>
        {!compact && (
          <p className="muted">
            キーがなくても、テンプレート・質問バンク・タイマー練習などの機能はすべて使えます。
          </p>
        )}
      </div>
      <Button size="sm" variant="primary" onClick={() => go("settings")}>
        設定へ
      </Button>
    </div>
  );
}

export function ErrorText({ children }) {
  if (!children) return null;
  return <p className="error-text">{children}</p>;
}

export function confirmAction(message) {
  return window.confirm(message);
}
