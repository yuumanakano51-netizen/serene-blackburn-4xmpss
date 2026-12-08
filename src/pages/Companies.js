import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import {
  INDUSTRIES,
  RESEARCH_FIELDS,
  STATUSES,
  eventTypeOf,
  statusOf,
  draftTypeOf,
} from "../lib/data";
import { COACH_SYSTEM, companyContext, hasApiKey, profileContext, streamText } from "../lib/ai";
import { fmtDate, relativeDay, daysUntil } from "../lib/date";
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Empty,
  ErrorText,
  Field,
  Icon,
  Input,
  Markdown,
  Modal,
  NeedKey,
  PageHeader,
  Select,
  Spinner,
  Stars,
  Tabs,
  TextArea,
  confirmAction,
  useAI,
  useNav,
} from "../components/ui";

export function parseAxes(axesText = "") {
  return axesText
    .split("\n")
    .map((l) => l.replace(/^\s*(\d+[.)．、]|[-*・])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
}

export function researchProgress(c) {
  return RESEARCH_FIELDS.filter((f) => c[f.key]?.trim()).length / RESEARCH_FIELDS.length;
}

export default function Companies() {
  const { params } = useNav();
  if (params.id) return <CompanyDetail key={params.id} id={params.id} />;
  return <CompanyList initialStatus={params.status} />;
}

// ── 一覧 ───────────────────────────────────────────────────
function CompanyList({ initialStatus }) {
  const { companies } = useStore();
  const { go } = useNav();
  const [status, setStatus] = useState(initialStatus || "all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("priority");
  const [view, setView] = useState("cards");
  const [adding, setAdding] = useState(false);

  const list = useMemo(() => {
    let l = companies.filter(
      (c) =>
        (status === "all" || c.status === status) &&
        (!q || `${c.name}${c.industry}${c.business}`.toLowerCase().includes(q.toLowerCase()))
    );
    l = [...l].sort((a, b) => {
      if (sort === "priority") return (b.priority || 0) - (a.priority || 0);
      if (sort === "updated") return (b.updatedAt || "").localeCompare(a.updatedAt || "");
      if (sort === "status")
        return STATUSES.findIndex((s) => s.id === b.status) - STATUSES.findIndex((s) => s.id === a.status);
      return a.name.localeCompare(b.name, "ja");
    });
    return l;
  }, [companies, status, q, sort]);

  const counts = Object.fromEntries(STATUSES.map((s) => [s.id, companies.filter((c) => c.status === s.id).length]));

  return (
    <div className="page">
      <PageHeader
        title="企業研究"
        subtitle="気になる企業を登録して、研究ノート・選考状況・志望度を一元管理。"
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            企業を追加
          </Button>
        }
      />

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="企業名・業界で検索" />
        </div>
        <Select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          options={[
            { value: "priority", label: "志望度順" },
            { value: "status", label: "選考が進んでいる順" },
            { value: "updated", label: "更新が新しい順" },
            { value: "name", label: "名前順" },
          ]}
        />
        <Tabs
          className="tabs-compact"
          value={view}
          onChange={setView}
          tabs={[
            { id: "cards", label: "カード" },
            { id: "compare", label: "軸で比較" },
          ]}
        />
      </div>

      <div className="chips">
        <button type="button" className={`chip ${status === "all" ? "active" : ""}`} onClick={() => setStatus("all")}>
          すべて <span>{companies.length}</span>
        </button>
        {STATUSES.map((s) =>
          counts[s.id] || status === s.id ? (
            <button
              type="button"
              key={s.id}
              className={`chip ${status === s.id ? "active" : ""}`}
              onClick={() => setStatus(s.id)}
            >
              <i style={{ background: s.color }} />
              {s.label} <span>{counts[s.id]}</span>
            </button>
          ) : null
        )}
      </div>

      {companies.length === 0 ? (
        <Empty icon="building" title="まだ企業が登録されていません" action={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>最初の企業を追加</Button>}>
          説明会に参加した企業、気になっている企業から登録してみましょう。
        </Empty>
      ) : view === "compare" ? (
        <CompareTable companies={list} />
      ) : list.length === 0 ? (
        <p className="muted">条件に合う企業がありません。</p>
      ) : (
        <div className="card-grid">
          {list.map((c) => (
            <CompanyCard key={c.id} c={c} onClick={() => go("companies", { id: c.id })} />
          ))}
        </div>
      )}

      {adding && <AddCompanyModal onClose={() => setAdding(false)} />}
    </div>
  );
}

function CompanyCard({ c, onClick }) {
  const { events } = useStore();
  const s = statusOf(c.status);
  const progress = researchProgress(c);
  const next = events
    .filter((e) => e.companyId === c.id && !e.done && daysUntil(e.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <Card className="company-card clickable" onClick={onClick}>
      <div className="row space">
        <Badge color={s.color}>{s.label}</Badge>
        <Stars value={c.priority} size={14} />
      </div>
      <h3>{c.name}</h3>
      <p className="muted small">{c.industry || "業界未設定"}</p>
      <p className="clamp-2 small">{c.business || "事業内容が未入力です"}</p>
      <div className="progress-line" title="企業研究の充実度">
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="row space small muted">
        <span>研究ノート {Math.round(progress * 100)}%</span>
        {next && (
          <span className={daysUntil(next.date) <= 2 ? "text-warn" : ""}>
            {relativeDay(next.date)}：{next.title}
          </span>
        )}
      </div>
    </Card>
  );
}

function AddCompanyModal({ onClose }) {
  const { companiesApi } = useStore();
  const { go } = useNav();
  const [c, setC] = useState({ name: "", industry: INDUSTRIES[0], priority: 3, status: "interest", url: "" });
  const save = () => {
    const created = companiesApi.add({ ...c, name: c.name.trim() });
    onClose();
    go("companies", { id: created.id });
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="企業を追加"
      footer={
        <>
          <span className="spacer" />
          <Button onClick={onClose}>キャンセル</Button>
          <Button variant="primary" icon="check" disabled={!c.name.trim()} onClick={save}>
            追加して研究を始める
          </Button>
        </>
      }
    >
      <Field label="企業名">
        <Input
          autoFocus
          value={c.name}
          onChange={(e) => setC({ ...c, name: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && c.name.trim() && save()}
          placeholder="株式会社〇〇"
        />
      </Field>
      <div className="form-grid">
        <Field label="業界">
          <Select value={c.industry} onChange={(e) => setC({ ...c, industry: e.target.value })} options={INDUSTRIES} />
        </Field>
        <Field label="選考状況">
          <Select
            value={c.status}
            onChange={(e) => setC({ ...c, status: e.target.value })}
            options={STATUSES.map((s) => ({ value: s.id, label: s.label }))}
          />
        </Field>
      </div>
      <Field label="志望度">
        <Stars value={c.priority} onChange={(v) => setC({ ...c, priority: v })} size={22} />
      </Field>
      <Field label="採用ページURL（任意）">
        <Input value={c.url} onChange={(e) => setC({ ...c, url: e.target.value })} placeholder="https://" />
      </Field>
    </Modal>
  );
}

// ── 軸で比較 ────────────────────────────────────────────────
function CompareTable({ companies }) {
  const { profile, companiesApi } = useStore();
  const { go } = useNav();
  const axes = parseAxes(profile.axes);

  if (axes.length === 0) {
    return (
      <Empty
        icon="target"
        title="就活の軸が未設定です"
        action={
          <Button variant="primary" onClick={() => go("self")}>
            自己分析で軸を設定する
          </Button>
        }
      >
        自己分析で「就活の軸」を1行に1つずつ書くと、企業ごとに軸の合致度を採点して比較できます。
      </Empty>
    );
  }

  const total = (c) => axes.reduce((sum, _, i) => sum + (Number(c.axisScores?.[i]) || 0), 0);
  const rows = [...companies].sort((a, b) => total(b) - total(a));
  const max = axes.length * 5;

  return (
    <Card className="table-card">
      <div className="table-scroll">
        <table className="compare-table">
          <thead>
            <tr>
              <th>企業</th>
              {axes.map((a, i) => (
                <th key={i} title={a}>
                  <span className="clamp-2">{a}</span>
                </th>
              ))}
              <th>合計</th>
              <th>志望度</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td>
                  <button type="button" className="link-btn" onClick={() => go("companies", { id: c.id })}>
                    {c.name}
                  </button>
                  <div>
                    <Badge color={statusOf(c.status).color}>{statusOf(c.status).label}</Badge>
                  </div>
                </td>
                {axes.map((_, i) => (
                  <td key={i}>
                    <select
                      className="score-select"
                      value={c.axisScores?.[i] ?? ""}
                      onChange={(e) =>
                        companiesApi.update(c.id, {
                          axisScores: { ...(c.axisScores || {}), [i]: e.target.value ? Number(e.target.value) : "" },
                        })
                      }
                    >
                      <option value="">-</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </td>
                ))}
                <td>
                  <div className="total-cell">
                    <strong>{total(c)}</strong>
                    <span className="mini-bar">
                      <span style={{ width: `${(total(c) / max) * 100}%` }} />
                    </span>
                  </div>
                </td>
                <td>
                  <Stars value={c.priority} size={13} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">各軸について、その企業がどれだけ当てはまるかを1〜5で採点。合計点の高い順に並びます。</p>
    </Card>
  );
}

// ── 詳細 ───────────────────────────────────────────────────
function CompanyDetail({ id }) {
  const { companies, companiesApi } = useStore();
  const { go, params } = useNav();
  const [tab, setTab] = useState(params.tab || "note");
  const c = companies.find((x) => x.id === id);
  if (!c) {
    return (
      <div className="page">
        <Empty icon="building" title="企業が見つかりません" action={<Button onClick={() => go("companies")}>一覧に戻る</Button>} />
      </div>
    );
  }
  const update = (patch) => companiesApi.update(c.id, patch);
  const progress = researchProgress(c);

  return (
    <div className="page">
      <button type="button" className="back-link" onClick={() => go("companies")}>
        <Icon name="chevronLeft" size={16} /> 企業一覧
      </button>
      <div className="company-head card">
        <div className="company-head-main">
          <Input className="input title-input" value={c.name} onChange={(e) => update({ name: e.target.value })} />
          <div className="row gap wrap">
            <Select
              value={c.status}
              onChange={(e) => update({ status: e.target.value })}
              options={STATUSES.map((s) => ({ value: s.id, label: s.label }))}
            />
            <Select value={c.industry} onChange={(e) => update({ industry: e.target.value })} options={INDUSTRIES} />
            <span className="row gap-sm">
              <span className="muted small">志望度</span>
              <Stars value={c.priority} onChange={(v) => update({ priority: v })} size={20} />
            </span>
          </div>
          <div className="row gap-sm">
            <Icon name="link" size={15} className="muted" />
            <input
              className="inline-input"
              value={c.url || ""}
              placeholder="採用ページURLを入力"
              onChange={(e) => update({ url: e.target.value })}
            />
            {/^https?:\/\//.test(c.url || "") && (
              <a href={c.url} target="_blank" rel="noreferrer noopener" className="small">
                開く
              </a>
            )}
          </div>
        </div>
        <div className="company-head-side">
          <div className="ring" style={{ "--p": progress }}>
            <span>{Math.round(progress * 100)}%</span>
          </div>
          <small className="muted">研究の充実度</small>
        </div>
      </div>

      <div className="quick-actions">
        <Button icon="pen" onClick={() => go("es", { companyId: c.id, type: "motivation", new: 1 })}>
          志望動機を作る
        </Button>
        <Button icon="mic" onClick={() => go("interview", { mode: "mock", companyId: c.id })}>
          この企業で模擬面接
        </Button>
        <Button icon="calendar" onClick={() => go("schedule", { new: 1, companyId: c.id })}>
          予定を追加
        </Button>
        <span className="spacer" />
        <Button
          variant="danger-ghost"
          icon="trash"
          onClick={() => {
            if (confirmAction(`「${c.name}」を削除しますか？関連する予定は残ります。`)) {
              companiesApi.remove(c.id);
              go("companies");
            }
          }}
        >
          削除
        </Button>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "note", label: "研究ノート", icon: "book" },
          { id: "ai", label: "AIリサーチ", icon: "sparkles" },
          { id: "related", label: "ES・予定", icon: "calendar" },
        ]}
      />
      {tab === "note" && <ResearchNote c={c} update={update} />}
      {tab === "ai" && <AiResearch c={c} update={update} />}
      {tab === "related" && <Related c={c} />}
    </div>
  );
}

function ResearchNote({ c, update }) {
  return (
    <div className="grid-2 align-start">
      <div className="stack">
        {RESEARCH_FIELDS.slice(0, 5).map((f) => (
          <Card key={f.key} className="note-card">
            <Field label={f.label} hint={f.hint}>
              <TextArea minRows={2} value={c[f.key] || ""} onChange={(e) => update({ [f.key]: e.target.value })} />
            </Field>
          </Card>
        ))}
      </div>
      <div className="stack">
        {RESEARCH_FIELDS.slice(5).map((f) => (
          <Card key={f.key} className="note-card">
            <Field label={f.label} hint={f.hint}>
              <TextArea minRows={2} value={c[f.key] || ""} onChange={(e) => update({ [f.key]: e.target.value })} />
            </Field>
          </Card>
        ))}
        <Card className="note-card highlight">
          <Field label="なぜこの会社なのか（自分の言葉で）" hint="志望動機の核。研究ノートを読み返して、自分の軸・経験と重なる点を書く">
            <TextArea minRows={3} value={c.whyThisCompany || ""} onChange={(e) => update({ whyThisCompany: e.target.value })} />
          </Field>
        </Card>
        <Card className="note-card">
          <Field label="自由メモ（説明会・OB訪問の記録など）">
            <TextArea minRows={3} value={c.memo || ""} onChange={(e) => update({ memo: e.target.value })} />
          </Field>
        </Card>
      </div>
    </div>
  );
}

// AIの出力を「## 見出し」で区切って研究ノートの項目に対応づける
function parseReport(text) {
  const result = {};
  const sections = text.split(/^##\s+/m).slice(1);
  for (const sec of sections) {
    const [head, ...body] = sec.split("\n");
    const field = RESEARCH_FIELDS.find((f) => head.includes(f.label) || f.label.includes(head.trim()));
    if (field) result[field.key] = body.join("\n").trim();
  }
  return result;
}

const PRESETS = [
  {
    id: "questions",
    label: "面接で聞かれそうな質問",
    icon: "mic",
    prompt: (ctx) =>
      `${ctx}\n\nこの企業の面接で聞かれそうな質問を、一般的な質問と、この企業ならではの質問に分けて10個予想してください。それぞれに「面接官の意図」と「回答のポイント（学生のプロフィールを踏まえて）」を1〜2行で添えてください。Markdownで。`,
  },
  {
    id: "reverse",
    label: "逆質問を考える",
    icon: "chat",
    prompt: (ctx) =>
      `${ctx}\n\nこの企業の面接で使える質の高い逆質問を、一次面接（若手社員向け）・二次面接（管理職向け）・最終面接（役員向け）ごとに3つずつ提案してください。調べれば分かる質問は避け、それぞれ「なぜ好印象か」を一言添えてください。Markdownで。`,
  },
  {
    id: "fit",
    label: "自分との接点を探す",
    icon: "target",
    prompt: (ctx) =>
      `${ctx}\n\n学生のプロフィール・エピソードと、この企業の特徴との接点を分析してください。\n## 自分の軸と合致する点\n## 強みが活かせる場面\n## 志望動機に使える切り口（3案）\n## 懸念・ミスマッチの可能性と確認方法\nの見出しでMarkdownで出力してください。`,
  },
  {
    id: "obvisit",
    label: "OB・OG訪問の質問リスト",
    icon: "user",
    prompt: (ctx) =>
      `${ctx}\n\nこの企業のOB・OG訪問で聞くべき質問を15個、「仕事内容」「キャリア」「社風・働き方」「選考対策」のカテゴリに分けて作成してください。研究ノートの懸念点も確認できるようにしてください。Markdownで。`,
  },
];

function AiResearch({ c, update }) {
  const { settings, updateSettings, profile, episodes } = useStore();
  const ai = useAI();
  const [mode, setMode] = useState(null);
  const [applied, setApplied] = useState("");

  if (!hasApiKey(settings)) return <NeedKey />;

  const research = () => {
    setMode("research");
    setApplied("");
    const headings = RESEARCH_FIELDS.filter((f) => !["concerns"].includes(f.key))
      .map((f) => `## ${f.label}\n（${f.hint}）`)
      .join("\n");
    return ai.run(({ signal, onText }) =>
      streamText({
        settings,
        signal,
        onText,
        webSearch: settings.webSearch,
        effort: "medium",
        system:
          COACH_SYSTEM +
          (settings.webSearch
            ? "Web検索で公式サイト・IR資料・ニュースなど信頼できる情報を確認し、出典のURLをMarkdownリンクで添えてください。検索の前置きや経過報告は書かず、レポート本文だけを出力してください。"
            : "Web検索は使えません。あなたの知識の範囲で書き、不確かな情報や古い可能性のある数字には【要確認】を付けてください。"),
        messages: [
          {
            role: "user",
            content: `就活生向けに「${c.name}」${c.industry ? `（${c.industry}）` : ""}の企業研究レポートを作成してください。${
              c.url ? `採用ページ: ${c.url}\n` : ""
            }\n次の見出しをこの順番・この表記のまま使い、各項目は箇条書き3〜5点で簡潔に。\n${headings}\n## 志望動機に使えそうなポイント\n\n同名の企業が複数ある場合や、企業が特定できない場合は冒頭でその旨を伝えてください。`,
          },
        ],
      })
    );
  };

  const runPreset = (p) => {
    setMode(p.id);
    setApplied("");
    const ctx = `${profileContext(profile, episodes)}\n\n${companyContext(c, RESEARCH_FIELDS)}`;
    return ai.run(({ signal, onText }) =>
      streamText({ settings, signal, onText, effort: "low", system: COACH_SYSTEM, messages: [{ role: "user", content: p.prompt(ctx) }] })
    );
  };

  const apply = (overwrite) => {
    const parsed = parseReport(ai.text);
    const patch = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v) continue;
      if (overwrite || !c[k]?.trim()) patch[k] = v;
      else patch[k] = `${c[k].trim()}\n\n${v}`;
    }
    update({ ...patch, aiReport: ai.text });
    setApplied(`${Object.keys(patch).length}項目を研究ノートに反映しました`);
  };

  const shown = ai.text || (mode === null ? c.aiReport : "");

  return (
    <div className="stack">
      <Card title="AI企業リサーチ" icon="sparkles">
        <p className="muted">
          事業内容・強み・業績・社風・求める人物像などをAIが調べて整理し、ワンクリックで研究ノートに反映できます。
        </p>
        <div className="row gap wrap">
          {ai.loading && mode === "research" ? (
            <Button icon="stop" onClick={ai.stop}>
              停止
            </Button>
          ) : (
            <Button variant="primary" icon="search" onClick={research} disabled={ai.loading}>
              企業研究レポートを作成
            </Button>
          )}
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.webSearch}
              onChange={(e) => updateSettings({ webSearch: e.target.checked })}
            />
            <span>Web検索で最新情報を調べる</span>
          </label>
        </div>
        <div className="preset-grid">
          {PRESETS.map((p) => (
            <button
              type="button"
              key={p.id}
              className={`preset ${mode === p.id ? "active" : ""}`}
              onClick={() => runPreset(p)}
              disabled={ai.loading}
            >
              <Icon name={p.icon} size={18} />
              {p.label}
            </button>
          ))}
        </div>
      </Card>

      {(ai.loading || shown || ai.error) && (
        <Card
          className="ai-output"
          title={mode ? (mode === "research" ? "企業研究レポート" : PRESETS.find((p) => p.id === mode)?.label) : "前回の企業研究レポート"}
          actions={shown && !ai.loading && <CopyButton text={shown} />}
        >
          {ai.loading && !ai.text && <Spinner label={mode === "research" && settings.webSearch ? "Webで調べています…" : undefined} />}
          <ErrorText>{ai.error}</ErrorText>
          {shown && <Markdown text={shown} />}
          {mode === "research" && ai.text && !ai.loading && (
            <div className="apply-bar">
              <span className="muted small">このレポートを研究ノートに反映：</span>
              <Button size="sm" variant="primary" icon="check" onClick={() => apply(false)}>
                追記して反映
              </Button>
              <Button
                size="sm"
                onClick={() => confirmAction("既存のノートを上書きしますか？") && apply(true)}
              >
                上書きして反映
              </Button>
              {applied && <span className="text-good small">{applied}</span>}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function Related({ c }) {
  const { drafts, events, eventsApi } = useStore();
  const { go } = useNav();
  const myDrafts = drafts.filter((d) => d.companyId === c.id);
  const myEvents = events.filter((e) => e.companyId === c.id).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="grid-2 align-start">
      <Card
        title="ES・志望動機"
        icon="pen"
        actions={
          <Button size="sm" icon="plus" onClick={() => go("es", { companyId: c.id, new: 1 })}>
            作成
          </Button>
        }
      >
        {myDrafts.length === 0 ? (
          <p className="muted">まだESがありません。</p>
        ) : (
          <ul className="simple-list">
            {myDrafts.map((d) => (
              <li key={d.id} onClick={() => go("es", { draftId: d.id })} className="clickable">
                <Badge color="#6366f1">{draftTypeOf(d.type).label}</Badge>
                <span className="grow clamp-1">{d.question || d.content.slice(0, 30) || "（未入力）"}</span>
                <span className="muted small">{[...(d.content || "").replace(/\n/g, "")].length}字</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card
        title="選考スケジュール"
        icon="calendar"
        actions={
          <Button size="sm" icon="plus" onClick={() => go("schedule", { new: 1, companyId: c.id })}>
            追加
          </Button>
        }
      >
        {myEvents.length === 0 ? (
          <p className="muted">予定はまだありません。</p>
        ) : (
          <ul className="simple-list">
            {myEvents.map((e) => (
              <li key={e.id} className={e.done ? "done" : ""}>
                <input
                  type="checkbox"
                  checked={e.done}
                  onChange={() => eventsApi.update(e.id, { done: !e.done })}
                  aria-label="完了"
                />
                <Badge color={eventTypeOf(e.type).color}>{eventTypeOf(e.type).label}</Badge>
                <span className="grow">{e.title}</span>
                <span className="muted small">
                  {fmtDate(e.date)} {e.time}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
