import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import { EPISODE_CATEGORIES } from "../lib/data";
import { uid } from "../lib/storage";
import { COACH_SYSTEM, hasApiKey, profileContext, streamText } from "../lib/ai";
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Empty,
  ErrorText,
  Field,
  Input,
  Markdown,
  Modal,
  NeedKey,
  PageHeader,
  Select,
  Spinner,
  Tabs,
  TextArea,
  confirmAction,
  useAI,
  useNav,
} from "../components/ui";

const PROFILE_FIELDS = [
  { key: "axes", label: "就活の軸", hint: "企業選びで譲れない条件を2〜3個。例：若手から裁量がある / 社会課題に関われる", rows: 3 },
  { key: "strengths", label: "強み", hint: "一言＋根拠。例：巻き込み力（サークルの新歓で…）", rows: 2 },
  { key: "weaknesses", label: "弱み（と改善のための行動）", hint: "例：心配性 → 事前準備を徹底することで強みに変えている", rows: 2 },
  { key: "values", label: "大切にしている価値観", hint: "どんなときにやりがいを感じるか", rows: 2 },
  { key: "vision", label: "将来のビジョン", hint: "仕事を通じて実現したいこと、10年後の姿", rows: 2 },
];

const STAR = [
  { key: "situation", label: "S：状況", hint: "いつ・どこで・どんな状況だったか（規模や数字も）" },
  { key: "task", label: "T：課題・目標", hint: "何が問題で、何を目指したか" },
  { key: "action", label: "A：行動", hint: "自分が考えて取った行動。工夫した点を具体的に（最重要）" },
  { key: "result", label: "R：結果", hint: "数字で示せる成果、周囲の反応" },
  { key: "learning", label: "学び", hint: "経験から得た学びと、仕事への活かし方" },
];

export default function SelfAnalysis() {
  const { params } = useNav();
  const [tab, setTab] = useState(params.tab || "profile");
  useEffect(() => {
    if (params.tab) setTab(params.tab);
  }, [params.tab]);
  const { episodes, lifeChart } = useStore();
  return (
    <div className="page">
      <PageHeader
        title="自己分析"
        subtitle="すべてのESと面接の土台。ここに書いた内容は志望動機作成やAI模擬面接にも活用されます。"
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "profile", label: "プロフィール・軸", icon: "user" },
          { id: "episodes", label: "エピソード", icon: "book", count: episodes.length },
          { id: "chart", label: "モチベーショングラフ", icon: "chart", count: lifeChart.length || null },
          { id: "ai", label: "AI自己分析", icon: "sparkles" },
        ]}
      />
      {tab === "profile" && <ProfileTab />}
      {tab === "episodes" && <EpisodesTab />}
      {tab === "chart" && <LifeChartTab />}
      {tab === "ai" && <AiTab />}
    </div>
  );
}

function ProfileTab() {
  const { profile, setProfile } = useStore();
  const set = (k) => (e) => setProfile((p) => ({ ...p, [k]: e.target.value }));
  return (
    <div className="grid-2 align-start">
      <Card title="基本情報" icon="user">
        <div className="form-grid">
          <Field label="名前（ニックネーム可）">
            <Input value={profile.name} onChange={set("name")} placeholder="就活 太郎" />
          </Field>
          <Field label="卒業年度">
            <Input value={profile.gradYear} onChange={set("gradYear")} placeholder="2028" />
          </Field>
          <Field label="大学">
            <Input value={profile.university} onChange={set("university")} placeholder="〇〇大学" />
          </Field>
          <Field label="学部・学科">
            <Input value={profile.faculty} onChange={set("faculty")} placeholder="経済学部" />
          </Field>
        </div>
        <Field label="志望業界">
          <Input value={profile.targetIndustries} onChange={set("targetIndustries")} placeholder="IT・通信, コンサル" />
        </Field>
        <Field label="志望職種">
          <Input value={profile.targetJobs} onChange={set("targetJobs")} placeholder="法人営業, 企画" />
        </Field>
        <p className="muted small">入力内容は自動で保存されます。</p>
      </Card>
      <Card title="自分を言語化する" icon="target">
        {PROFILE_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            <TextArea minRows={f.rows} value={profile[f.key]} onChange={set(f.key)} />
          </Field>
        ))}
      </Card>
    </div>
  );
}

const EMPTY_EPISODE = { title: "", category: "ガクチカ", situation: "", task: "", action: "", result: "", learning: "" };

function EpisodesTab() {
  const { episodes, episodesApi } = useStore();
  const [editing, setEditing] = useState(null);

  return (
    <>
      <div className="row space">
        <p className="muted">
          面接で語れるエピソードを STAR（状況・課題・行動・結果）で整理しましょう。3〜5個あると安心です。
        </p>
        <Button variant="primary" icon="plus" onClick={() => setEditing({ ...EMPTY_EPISODE })}>
          エピソードを追加
        </Button>
      </div>
      {episodes.length === 0 ? (
        <Empty icon="book" title="まだエピソードがありません">
          部活・サークル・アルバイト・ゼミ・留学・趣味など、小さなことでも大丈夫です。
        </Empty>
      ) : (
        <div className="card-grid">
          {episodes.map((ep) => (
            <Card key={ep.id} className="episode-card clickable" onClick={() => setEditing(ep)}>
              <div className="row space">
                <Badge color="#6366f1">{ep.category}</Badge>
              </div>
              <h3>{ep.title || "（無題）"}</h3>
              <p className="clamp-3 muted">{ep.action || ep.situation || "未入力"}</p>
              {ep.result && (
                <p className="episode-result">
                  <strong>結果：</strong>
                  {ep.result}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
      {editing && (
        <EpisodeModal
          episode={editing}
          onClose={() => setEditing(null)}
          onSave={(ep) => {
            if (ep.id) episodesApi.update(ep.id, ep);
            else episodesApi.add(ep);
            setEditing(null);
          }}
          onDelete={
            editing.id
              ? () => {
                  if (confirmAction("このエピソードを削除しますか？")) {
                    episodesApi.remove(editing.id);
                    setEditing(null);
                  }
                }
              : null
          }
        />
      )}
    </>
  );
}

function EpisodeModal({ episode, onClose, onSave, onDelete }) {
  const { settings } = useStore();
  const [ep, setEp] = useState(episode);
  const ai = useAI();
  const set = (k) => (e) => setEp((x) => ({ ...x, [k]: e.target.value }));

  const deepDive = () =>
    ai.run(({ signal, onText }) =>
      streamText({
        settings,
        signal,
        onText,
        effort: "low",
        system: COACH_SYSTEM,
        messages: [
          {
            role: "user",
            content: `次のエピソードを面接で語れるレベルに磨きたいです。\n\n${STAR.map(
              (s) => `${s.label}: ${ep[s.key] || "（未入力）"}`
            ).join("\n")}\n\n以下を簡潔なMarkdownで出力してください。\n## 良い点\n## 足りない情報・曖昧な点\n## 面接官が深掘りしそうな質問（5つ）\n## 改善のヒント`,
          },
        ],
      })
    );

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={episode.id ? "エピソードを編集" : "エピソードを追加"}
      footer={
        <>
          {onDelete && (
            <Button variant="danger-ghost" icon="trash" onClick={onDelete}>
              削除
            </Button>
          )}
          <span className="spacer" />
          <Button onClick={onClose}>キャンセル</Button>
          <Button variant="primary" icon="check" onClick={() => onSave(ep)} disabled={!ep.title.trim()}>
            保存
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="タイトル">
          <Input value={ep.title} onChange={set("title")} placeholder="例：テニスサークルの新歓改革" autoFocus />
        </Field>
        <Field label="カテゴリ">
          <Select value={ep.category} onChange={set("category")} options={EPISODE_CATEGORIES} />
        </Field>
      </div>
      {STAR.map((s) => (
        <Field key={s.key} label={s.label} hint={s.hint}>
          <TextArea minRows={2} value={ep[s.key]} onChange={set(s.key)} />
        </Field>
      ))}
      <div className="ai-box">
        <div className="row space">
          <strong className="row gap-sm">
            <span className="ai-dot" />
            AIコーチに深掘りしてもらう
          </strong>
          {hasApiKey(settings) &&
            (ai.loading ? (
              <Button size="sm" icon="stop" onClick={ai.stop}>
                停止
              </Button>
            ) : (
              <Button size="sm" variant="primary" icon="sparkles" onClick={deepDive}>
                深掘りする
              </Button>
            ))}
        </div>
        {!hasApiKey(settings) && <NeedKey compact />}
        {ai.loading && !ai.text && <Spinner />}
        {ai.text && <Markdown text={ai.text} />}
        <ErrorText>{ai.error}</ErrorText>
      </div>
    </Modal>
  );
}

// ── モチベーショングラフ ───────────────────────────────────
function LifeChartTab() {
  const { lifeChart, setLifeChart } = useStore();
  const update = (id, patch) => setLifeChart((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const move = (i, dir) =>
    setLifeChart((l) => {
      const next = [...l];
      const j = i + dir;
      if (j < 0 || j >= next.length) return l;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <div className="grid-2 align-start">
      <Card title="モチベーショングラフ" icon="chart">
        <p className="muted small">
          人生の出来事とその時の気持ち（-100〜+100）を時系列で記録すると、やる気の源泉や価値観が見えてきます。
          上がった理由・下がった理由に注目しましょう。
        </p>
        <LifeChartSvg points={lifeChart} />
      </Card>
      <Card
        title="出来事"
        icon="history"
        actions={
          <Button
            size="sm"
            icon="plus"
            onClick={() => setLifeChart((l) => [...l, { id: uid(), period: "", event: "", score: 0 }])}
          >
            追加
          </Button>
        }
      >
        {lifeChart.length === 0 && <p className="muted">「追加」から、小学生の頃から順に出来事を書いてみましょう。</p>}
        <div className="life-list">
          {lifeChart.map((p, i) => (
            <div key={p.id} className="life-row">
              <div className="life-order">
                <button type="button" className="icon-btn sm" onClick={() => move(i, -1)} aria-label="上へ">
                  ▲
                </button>
                <button type="button" className="icon-btn sm" onClick={() => move(i, 1)} aria-label="下へ">
                  ▼
                </button>
              </div>
              <div className="life-fields">
                <div className="row gap-sm">
                  <Input
                    className="input"
                    style={{ maxWidth: 120 }}
                    value={p.period}
                    placeholder="時期"
                    onChange={(e) => update(p.id, { period: e.target.value })}
                  />
                  <Input
                    value={p.event}
                    placeholder="出来事"
                    onChange={(e) => update(p.id, { event: e.target.value })}
                  />
                </div>
                <div className="row gap-sm">
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={5}
                    value={p.score}
                    onChange={(e) => update(p.id, { score: Number(e.target.value) })}
                    className="range"
                  />
                  <span className={`score-pill ${p.score >= 0 ? "pos" : "neg"}`}>
                    {p.score > 0 ? "+" : ""}
                    {p.score}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="削除"
                onClick={() => setLifeChart((l) => l.filter((x) => x.id !== p.id))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function LifeChartSvg({ points }) {
  const [hover, setHover] = useState(null);
  if (points.length === 0) {
    return <div className="chart-empty muted">出来事を追加するとグラフが表示されます</div>;
  }
  const W = 560;
  const H = 260;
  const pad = { l: 40, r: 20, t: 20, b: 40 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (i) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v) => pad.t + ((100 - v) / 200) * ih;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.score)}`).join(" ");
  const hp = hover != null ? points[hover] : null;

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="life-chart" role="img" aria-label="モチベーショングラフ">
        {[100, 50, 0, -50, -100].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className={v === 0 ? "axis-zero" : "grid-line"} />
            <text x={pad.l - 8} y={y(v) + 4} className="axis-text" textAnchor="end">
              {v > 0 ? `+${v}` : v}
            </text>
          </g>
        ))}
        <path d={path} className="life-line" />
        {points.map((p, i) => (
          <g key={p.id} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <circle cx={x(i)} cy={y(p.score)} r={14} fill="transparent" />
            <circle cx={x(i)} cy={y(p.score)} r={hover === i ? 6 : 4.5} className="life-dot" />
            <text x={x(i)} y={H - pad.b + 20} className="axis-text" textAnchor="middle">
              {p.period.length > 6 ? `${p.period.slice(0, 6)}…` : p.period}
            </text>
          </g>
        ))}
      </svg>
      {hp && (
        <div
          className="chart-tip"
          style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(hp.score) / H) * 100}%` }}
        >
          <strong>
            {hp.period} {hp.score > 0 ? "+" : ""}
            {hp.score}
          </strong>
          <span>{hp.event}</span>
        </div>
      )}
    </div>
  );
}

// ── AI 自己分析 ─────────────────────────────────────────────
function AiTab() {
  const { profile, episodes, lifeChart, settings, setProfile } = useStore();
  const ai = useAI();
  const hasData = episodes.length > 0 || profile.strengths || lifeChart.length > 0;

  const analyze = () => {
    const chart = lifeChart.length
      ? `【モチベーショングラフ】\n${lifeChart.map((p) => `${p.period}: ${p.event}（${p.score}）`).join("\n")}`
      : "";
    return ai.run(({ signal, onText }) =>
      streamText({
        settings,
        signal,
        onText,
        effort: "medium",
        system: COACH_SYSTEM,
        messages: [
          {
            role: "user",
            content: `${profileContext(profile, episodes)}\n\n${chart}\n\n上記の情報から自己分析レポートを作成してください。Markdownで、次の見出しを使ってください。\n## あなたの強み TOP3（それぞれ根拠となるエピソード付き）\n## モチベーションの源泉・価値観\n## 就活の軸（提案）\n## 向いていそうな業界・職種と理由\n## 弱みの伝え方\n## 自己PR例文（300字程度）\n## さらに自己分析を深めるための問い（3つ）`,
          },
        ],
      })
    );
  };

  return (
    <Card title="AI自己分析レポート" icon="sparkles">
      <p className="muted">
        プロフィール・エピソード・モチベーショングラフの内容から、強み・価値観・就活の軸・向いている業界をAIが整理します。
      </p>
      {!hasApiKey(settings) ? (
        <NeedKey />
      ) : !hasData ? (
        <p className="notice">まずはプロフィールかエピソードを入力してください。</p>
      ) : (
        <div className="row gap">
          {ai.loading ? (
            <Button icon="stop" onClick={ai.stop}>
              停止
            </Button>
          ) : (
            <Button variant="primary" icon="sparkles" onClick={analyze}>
              {ai.text ? "もう一度分析する" : "分析する"}
            </Button>
          )}
          {ai.text && !ai.loading && <CopyButton text={ai.text} size={undefined} />}
          {ai.text && !ai.loading && (
            <Button
              icon="download"
              onClick={() =>
                setProfile((p) => ({
                  ...p,
                  memoAi: ai.text,
                }))
              }
              title="レポートをプロフィールに保存"
            >
              保存
            </Button>
          )}
        </div>
      )}
      {ai.loading && !ai.text && <Spinner />}
      <ErrorText>{ai.error}</ErrorText>
      {(ai.text || profile.memoAi) && (
        <div className="ai-output">
          {!ai.text && <p className="muted small">前回保存したレポート</p>}
          <Markdown text={ai.text || profile.memoAi} />
        </div>
      )}
    </Card>
  );
}
