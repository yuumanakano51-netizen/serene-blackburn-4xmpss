import { useEffect, useMemo, useRef, useState } from "react";
import { useStore, companyName } from "../lib/store";
import { EVENT_TYPES, eventTypeOf } from "../lib/data";
import { WEEKDAYS, fmtDate, relativeDay, toDateStr, todayStr, daysUntil } from "../lib/date";
import { downloadFile } from "../lib/storage";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Icon,
  Input,
  Modal,
  PageHeader,
  Select,
  Tabs,
  TextArea,
  confirmAction,
  useNav,
} from "../components/ui";

function toIcs(events, companies) {
  const esc = (s = "") => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//shukatsu-navi//JP", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    const date = e.date.replace(/-/g, "");
    const title = `${companyName(companies, e.companyId) ? `[${companyName(companies, e.companyId)}] ` : ""}${e.title}`;
    lines.push("BEGIN:VEVENT", `UID:${e.id}@shukatsu-navi`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`);
    if (e.time) {
      const [h, m] = e.time.split(":");
      const endH = String(Math.min(23, Number(h) + 1)).padStart(2, "0");
      lines.push(`DTSTART:${date}T${h}${m}00`, `DTEND:${date}T${endH}${m}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${date}`);
    }
    lines.push(`SUMMARY:${esc(title)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.memo) lines.push(`DESCRIPTION:${esc(e.memo)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export default function Schedule() {
  const { events, eventsApi, companies } = useStore();
  const { params, go } = useNav();
  const [view, setView] = useState("list");
  const [editing, setEditing] = useState(null);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [showDone, setShowDone] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    if (params.new && !opened.current) {
      opened.current = true;
      setEditing({ title: "", type: "interview", date: todayStr(), time: "", location: "", memo: "", companyId: params.companyId || "", done: false });
      go("schedule", {}, { replace: true });
    }
    if (!params.new) opened.current = false;
  }, [params.new, params.companyId, go]);

  const today = todayStr();
  const sorted = useMemo(
    () => [...events].sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))),
    [events]
  );
  const upcoming = sorted.filter((e) => e.date >= today && (showDone || !e.done));
  const past = sorted.filter((e) => e.date < today).reverse();

  const grouped = useMemo(() => {
    const g = [];
    for (const e of upcoming) {
      const last = g[g.length - 1];
      if (last && last.date === e.date) last.items.push(e);
      else g.push({ date: e.date, items: [e] });
    }
    return g;
  }, [upcoming]);

  const newEvent = (date = today) =>
    setEditing({ title: "", type: "interview", date, time: "", location: "", memo: "", companyId: "", done: false });

  return (
    <div className="page">
      <PageHeader
        title="スケジュール"
        subtitle="説明会・ES締切・面接の予定を管理。カレンダーアプリへの書き出しもできます。"
        actions={
          <>
            <Button
              icon="download"
              disabled={events.length === 0}
              onClick={() => downloadFile("shukatsu-schedule.ics", toIcs(events.filter((e) => !e.done), companies), "text/calendar")}
            >
              カレンダーに書き出し
            </Button>
            <Button variant="primary" icon="plus" onClick={() => newEvent()}>
              予定を追加
            </Button>
          </>
        }
      />
      <Tabs
        value={view}
        onChange={setView}
        tabs={[
          { id: "list", label: "リスト", icon: "menu" },
          { id: "month", label: "カレンダー", icon: "calendar" },
        ]}
      />

      {view === "list" && (
        <>
          <label className="toggle">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            <span>完了した予定も表示</span>
          </label>
          {grouped.length === 0 ? (
            <Empty icon="calendar" title="今後の予定はありません" action={<Button icon="plus" onClick={() => newEvent()}>予定を追加</Button>} />
          ) : (
            <div className="timeline">
              {grouped.map((g) => (
                <div key={g.date} className="timeline-day">
                  <div className={`timeline-date ${daysUntil(g.date) <= 1 ? "soon" : ""}`}>
                    <strong>{fmtDate(g.date)}</strong>
                    <small>{relativeDay(g.date)}</small>
                  </div>
                  <div className="timeline-items">
                    {g.items.map((e) => (
                      <EventRow key={e.id} e={e} onEdit={() => setEditing(e)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {past.length > 0 && (
            <details className="past">
              <summary>過去の予定（{past.length}件）</summary>
              <div className="stack-sm">
                {past.map((e) => (
                  <EventRow key={e.id} e={e} onEdit={() => setEditing(e)} showDate />
                ))}
              </div>
            </details>
          )}
        </>
      )}

      {view === "month" && <MonthView month={month} setMonth={setMonth} events={events} onDay={newEvent} onEdit={setEditing} />}

      {editing && (
        <EventModal
          event={editing}
          onClose={() => setEditing(null)}
          onSave={(e) => {
            if (e.id) eventsApi.update(e.id, e);
            else eventsApi.add(e);
            setEditing(null);
          }}
          onDelete={
            editing.id
              ? () => {
                  if (confirmAction("この予定を削除しますか？")) {
                    eventsApi.remove(editing.id);
                    setEditing(null);
                  }
                }
              : null
          }
        />
      )}
    </div>
  );
}

function EventRow({ e, onEdit, showDate }) {
  const { eventsApi, companies } = useStore();
  const { go } = useNav();
  const t = eventTypeOf(e.type);
  const cname = companyName(companies, e.companyId);
  return (
    <div className={`event-row ${e.done ? "done" : ""}`}>
      <input type="checkbox" checked={e.done} onChange={() => eventsApi.update(e.id, { done: !e.done })} aria-label="完了" />
      <div className="event-time">{showDate ? fmtDate(e.date) : e.time || "終日"}</div>
      <div className="grow clickable" onClick={onEdit}>
        <div className="row gap-sm wrap">
          <Badge color={t.color}>{t.label}</Badge>
          {cname && <span className="muted small">{cname}</span>}
        </div>
        <strong>{e.title}</strong>
        {(e.location || e.memo) && (
          <p className="muted small clamp-1">
            {e.location}
            {e.location && e.memo && " ・ "}
            {e.memo}
          </p>
        )}
      </div>
      {!e.done && e.type === "interview" && (
        <Button size="sm" icon="mic" onClick={() => go("interview", { mode: "mock", companyId: e.companyId })}>
          対策
        </Button>
      )}
      {!e.done && e.type === "deadline" && e.companyId && (
        <Button size="sm" icon="pen" onClick={() => go("es", { companyId: e.companyId, new: 1 })}>
          ES
        </Button>
      )}
    </div>
  );
}

function MonthView({ month, setMonth, events, onDay, onEdit }) {
  const { companies } = useStore();
  const y = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(y, m, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const byDate = {};
  for (const e of events) (byDate[e.date] = byDate[e.date] || []).push(e);
  const today = todayStr();

  return (
    <Card className="month">
      <div className="row space">
        <button type="button" className="icon-btn" onClick={() => setMonth(new Date(y, m - 1, 1))} aria-label="前月">
          <Icon name="chevronLeft" />
        </button>
        <strong className="month-title">
          {y}年{m + 1}月
        </strong>
        <button type="button" className="icon-btn" onClick={() => setMonth(new Date(y, m + 1, 1))} aria-label="翌月">
          <Icon name="chevronRight" />
        </button>
      </div>
      <div className="month-grid">
        {WEEKDAYS.map((w, i) => (
          <div key={w} className={`month-wd ${i === 0 ? "sun" : i === 6 ? "sat" : ""}`}>
            {w}
          </div>
        ))}
        {cells.map((d) => {
          const ds = toDateStr(d);
          const list = byDate[ds] || [];
          return (
            <div
              key={ds}
              className={`month-cell ${d.getMonth() !== m ? "other" : ""} ${ds === today ? "today" : ""}`}
              onClick={() => onDay(ds)}
            >
              <span className="month-num">{d.getDate()}</span>
              {list.slice(0, 3).map((e) => (
                <button
                  type="button"
                  key={e.id}
                  className={`month-ev ${e.done ? "done" : ""}`}
                  style={{ "--c": eventTypeOf(e.type).color }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onEdit(e);
                  }}
                  title={`${companyName(companies, e.companyId)} ${e.title}`}
                >
                  {e.time && <b>{e.time}</b>} {companyName(companies, e.companyId) || e.title}
                </button>
              ))}
              {list.length > 3 && <span className="month-more">+{list.length - 3}</span>}
            </div>
          );
        })}
      </div>
      <div className="legend">
        {EVENT_TYPES.map((t) => (
          <span key={t.id}>
            <i style={{ background: t.color }} />
            {t.label}
          </span>
        ))}
      </div>
    </Card>
  );
}

function EventModal({ event, onClose, onSave, onDelete }) {
  const { companies } = useStore();
  const [e, setE] = useState(event);
  const set = (k) => (ev) => setE((x) => ({ ...x, [k]: ev.target.value }));
  const autoTitle = () => {
    if (e.title.trim()) return e.title;
    return eventTypeOf(e.type).label;
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={event.id ? "予定を編集" : "予定を追加"}
      footer={
        <>
          {onDelete && (
            <Button variant="danger-ghost" icon="trash" onClick={onDelete}>
              削除
            </Button>
          )}
          <span className="spacer" />
          <Button onClick={onClose}>キャンセル</Button>
          <Button variant="primary" icon="check" disabled={!e.date} onClick={() => onSave({ ...e, title: autoTitle() })}>
            保存
          </Button>
        </>
      }
    >
      <Field label="種類">
        <div className="chips">
          {EVENT_TYPES.map((t) => (
            <button
              type="button"
              key={t.id}
              className={`chip ${e.type === t.id ? "active" : ""}`}
              onClick={() => setE((x) => ({ ...x, type: t.id }))}
            >
              <i style={{ background: t.color }} />
              {t.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="企業">
        <Select
          value={e.companyId || ""}
          onChange={set("companyId")}
          options={[{ value: "", label: "（なし）" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </Field>
      <Field label="タイトル">
        <Input value={e.title} onChange={set("title")} placeholder={`例：${eventTypeOf(e.type).label}`} />
      </Field>
      <div className="form-grid">
        <Field label="日付">
          <Input type="date" value={e.date} onChange={set("date")} />
        </Field>
        <Field label="時刻（任意）">
          <Input type="time" value={e.time} onChange={set("time")} />
        </Field>
      </div>
      <Field label="場所・URL">
        <Input value={e.location} onChange={set("location")} placeholder="本社 / Zoom など" />
      </Field>
      <Field label="メモ">
        <TextArea minRows={2} value={e.memo} onChange={set("memo")} placeholder="持ち物、服装、設問など" />
      </Field>
    </Modal>
  );
}
