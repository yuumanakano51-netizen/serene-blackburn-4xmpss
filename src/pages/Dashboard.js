import { useMemo } from "react";
import { useStore, companyName } from "../lib/store";
import {
  STATUSES,
  ACTIVE_STATUS_IDS,
  RESEARCH_FIELDS,
  TIPS,
  eventTypeOf,
  buildSampleData,
} from "../lib/data";
import { todayStr, fmtDate, daysUntil, relativeDay } from "../lib/date";
import { Badge, Button, Card, Empty, Icon, useNav } from "../components/ui";

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "夜遅くまでお疲れさまです";
  if (h < 11) return "おはようございます";
  if (h < 18) return "こんにちは";
  return "こんばんは";
}

export default function Dashboard() {
  const { profile, companies, events, drafts, interviewLogs, episodes, replaceAll } = useStore();
  const { go } = useNav();
  const today = todayStr();

  const upcoming = useMemo(
    () =>
      events
        .filter((e) => !e.done && e.date >= today)
        .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")))
        .slice(0, 6),
    [events, today]
  );

  const stats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86400000;
    return {
      active: companies.filter((c) => ACTIVE_STATUS_IDS.includes(c.status)).length,
      offers: companies.filter((c) => c.status === "offer").length,
      weekEvents: events.filter((e) => !e.done && daysUntil(e.date) >= 0 && daysUntil(e.date) <= 7).length,
      practice: interviewLogs.filter((l) => new Date(l.createdAt).getTime() > weekAgo).length,
      drafts: drafts.length,
    };
  }, [companies, events, interviewLogs, drafts]);

  const pipeline = STATUSES.filter((s) => !["declined", "rejected"].includes(s.id)).map((s) => ({
    ...s,
    count: companies.filter((c) => c.status === s.id).length,
  }));
  const maxCount = Math.max(1, ...pipeline.map((p) => p.count));

  const todos = useMemo(() => {
    const list = [];
    const soonInterviews = events.filter(
      (e) => !e.done && e.type === "interview" && daysUntil(e.date) >= 0 && daysUntil(e.date) <= 7
    );
    for (const e of soonInterviews.slice(0, 2)) {
      list.push({
        icon: "mic",
        text: `${companyName(companies, e.companyId) || e.title}の面接（${relativeDay(e.date)}）に向けてAI模擬面接`,
        action: () => go("interview", { mode: "mock", companyId: e.companyId }),
        urgent: daysUntil(e.date) <= 2,
      });
    }
    const soonDeadlines = events.filter(
      (e) => !e.done && e.type === "deadline" && daysUntil(e.date) >= 0 && daysUntil(e.date) <= 7
    );
    for (const e of soonDeadlines.slice(0, 2)) {
      list.push({
        icon: "pen",
        text: `${companyName(companies, e.companyId) || ""} ${e.title}（${relativeDay(e.date)}）`,
        action: () => go("es", { companyId: e.companyId }),
        urgent: daysUntil(e.date) <= 2,
      });
    }
    if (!profile.strengths && !profile.axes) {
      list.push({ icon: "user", text: "自己分析：強みと就活の軸を書き出そう", action: () => go("self") });
    }
    if (episodes.length === 0) {
      list.push({ icon: "book", text: "エピソードを1つSTARで整理しよう", action: () => go("self", { tab: "episodes" }) });
    }
    for (const c of companies.filter((c) => ACTIVE_STATUS_IDS.includes(c.status) || c.status === "interest")) {
      const filled = RESEARCH_FIELDS.filter((f) => c[f.key]?.trim()).length;
      if (filled < 4) {
        list.push({
          icon: "search",
          text: `${c.name}の企業研究を深めよう（${filled}/${RESEARCH_FIELDS.length}項目）`,
          action: () => go("companies", { id: c.id }),
        });
      }
      if (["entry", "es"].includes(c.status) && !drafts.some((d) => d.companyId === c.id && d.type === "motivation")) {
        list.push({
          icon: "pen",
          text: `${c.name}の志望動機を作成しよう`,
          action: () => go("es", { companyId: c.id, type: "motivation", new: 1 }),
        });
      }
    }
    const lastPractice = interviewLogs[0]?.createdAt;
    if (!lastPractice || Date.now() - new Date(lastPractice).getTime() > 3 * 86400000) {
      list.push({ icon: "mic", text: "面接の一問一答を3問練習しよう", action: () => go("interview") });
    }
    return list.slice(0, 6);
  }, [events, companies, profile, episodes, drafts, interviewLogs, go]);

  const tip = TIPS[new Date().getDate() % TIPS.length];
  const isEmpty = companies.length === 0 && episodes.length === 0 && events.length === 0;
  const next = upcoming[0];

  return (
    <div className="page">
      <section className="hero">
        <div>
          <p className="hero-date">{fmtDate(today, true)}</p>
          <h1>
            {greeting()}
            {profile.name ? `、${profile.name}さん` : ""}
          </h1>
          <p className="hero-sub">
            {next ? (
              <>
                次の予定は <strong>{relativeDay(next.date)}</strong>：
                {companyName(companies, next.companyId) && `${companyName(companies, next.companyId)} `}
                {next.title}
              </>
            ) : (
              "今日も一歩ずつ、納得のいく就活を。"
            )}
          </p>
        </div>
        <div className="hero-tip">
          <Icon name="bulb" />
          <span>{tip}</span>
        </div>
      </section>

      {isEmpty && (
        <Card className="onboarding">
          <h2>ようこそ、就活ナビへ</h2>
          <p className="muted">
            自己分析 → 企業研究 → ES・志望動機 → 面接練習 → 選考管理まで、就活のすべてをひとつに。
            データはこのブラウザ内にだけ保存されます。
          </p>
          <ol className="steps">
            <li onClick={() => go("self")}>
              <span>1</span>自己分析で強み・軸・エピソードを整理
            </li>
            <li onClick={() => go("companies")}>
              <span>2</span>気になる企業を登録して研究ノートをつくる
            </li>
            <li onClick={() => go("es")}>
              <span>3</span>材料を組み合わせて志望動機・ESを作成
            </li>
            <li onClick={() => go("interview")}>
              <span>4</span>質問バンクとAI模擬面接で練習
            </li>
          </ol>
          <div className="row gap">
            <Button variant="primary" icon="play" onClick={() => go("self")}>
              自己分析から始める
            </Button>
            <Button icon="sparkles" onClick={() => replaceAll(buildSampleData())}>
              サンプルデータで試す
            </Button>
          </div>
        </Card>
      )}

      <div className="stat-grid">
        <Stat label="選考中の企業" value={stats.active} unit="社" icon="building" onClick={() => go("companies")} />
        <Stat label="内定" value={stats.offers} unit="社" icon="flag" accent onClick={() => go("companies", { status: "offer" })} />
        <Stat label="7日以内の予定" value={stats.weekEvents} unit="件" icon="calendar" onClick={() => go("schedule")} />
        <Stat label="今週の面接練習" value={stats.practice} unit="回" icon="mic" onClick={() => go("interview", { tab: "history" })} />
      </div>

      <div className="grid-2">
        <Card title="次にやること" icon="target">
          {todos.length === 0 ? (
            <p className="muted">順調です！新しい企業を登録するか、面接練習を続けましょう。</p>
          ) : (
            <ul className="todo-list">
              {todos.map((t, i) => (
                <li key={i} className={t.urgent ? "urgent" : ""} onClick={t.action}>
                  <Icon name={t.icon} size={17} />
                  <span>{t.text}</span>
                  <Icon name="chevronRight" size={16} className="muted" />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="直近のスケジュール"
          icon="calendar"
          actions={
            <Button size="sm" variant="ghost" onClick={() => go("schedule")}>
              すべて見る
            </Button>
          }
        >
          {upcoming.length === 0 ? (
            <Empty icon="calendar" title="予定はまだありません">
              <Button size="sm" icon="plus" onClick={() => go("schedule", { new: 1 })}>
                予定を追加
              </Button>
            </Empty>
          ) : (
            <ul className="event-list">
              {upcoming.map((e) => {
                const t = eventTypeOf(e.type);
                const n = daysUntil(e.date);
                return (
                  <li key={e.id}>
                    <div className={`event-day ${n <= 1 ? "soon" : ""}`}>
                      <strong>{relativeDay(e.date)}</strong>
                      <small>{fmtDate(e.date)}</small>
                    </div>
                    <div className="event-main">
                      <div className="row gap-sm">
                        <Badge color={t.color}>{t.label}</Badge>
                        {e.time && <span className="muted small">{e.time}</span>}
                      </div>
                      <strong>
                        {companyName(companies, e.companyId) && (
                          <span className="muted">{companyName(companies, e.companyId)}　</span>
                        )}
                        {e.title}
                      </strong>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="選考パイプライン"
        icon="chart"
        actions={
          <Button size="sm" variant="ghost" onClick={() => go("companies")}>
            企業一覧へ
          </Button>
        }
      >
        {companies.length === 0 ? (
          <p className="muted">企業を登録すると、選考の進み具合がここに表示されます。</p>
        ) : (
          <div className="pipeline">
            {pipeline.map((p) => (
              <button
                type="button"
                key={p.id}
                className="pipe-row"
                onClick={() => go("companies", { status: p.id })}
              >
                <span className="pipe-label">{p.label}</span>
                <span className="pipe-track">
                  <span
                    className="pipe-bar"
                    style={{ width: `${(p.count / maxCount) * 100}%` }}
                  />
                </span>
                <span className="pipe-count">{p.count}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, unit, icon, accent, onClick }) {
  return (
    <button type="button" className={`stat ${accent ? "stat-accent" : ""}`} onClick={onClick}>
      <span className="stat-icon">
        <Icon name={icon} size={18} />
      </span>
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value}
        <small>{unit}</small>
      </span>
    </button>
  );
}
