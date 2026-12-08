import { useEffect, useMemo, useRef, useState } from "react";
import { useStore, companyName } from "../lib/store";
import { CHAR_LIMITS, DRAFT_TYPES, RESEARCH_FIELDS, draftTypeOf } from "../lib/data";
import {
  COACH_SYSTEM,
  companyContext,
  generateJSON,
  hasApiKey,
  profileContext,
  streamText,
} from "../lib/ai";
import { fmtDateTime } from "../lib/date";
import { uid } from "../lib/storage";
import {
  Badge,
  Button,
  Card,
  CharCount,
  CopyButton,
  Empty,
  ErrorText,
  Field,
  Icon,
  Input,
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

const countChars = (t = "") => [...t.replace(/\n/g, "")].length;

// タイプ別の「材料」項目
const MATERIALS = {
  motivation: [
    { key: "conclusion", label: "結論：この会社で実現したいこと", hint: "例：中小企業の業務をITで効率化し、地域経済を支えたい" },
    { key: "trigger", label: "きっかけ・原体験", hint: "そう思うようになった具体的な経験", episode: true },
    { key: "industry", label: "なぜこの業界か", hint: "業界を選んだ理由（就活の軸とつなげる）" },
    { key: "company", label: "なぜこの会社か", hint: "競合ではなくこの会社である理由（企業研究から）", fromCompany: true },
    { key: "future", label: "入社後にやりたいこと・活かせる強み", hint: "具体的な仕事・部署と、自分の強みの活かし方" },
  ],
  selfpr: [
    { key: "strength", label: "強み（結論）", hint: "一言で。例：周囲を巻き込み、目標を達成する力", fromProfile: "strengths" },
    { key: "episode", label: "強みを発揮したエピソード", hint: "状況・課題・行動・結果", episode: true },
    { key: "point", label: "工夫した点・自分ならではの行動", hint: "数字や具体的な行動" },
    { key: "future", label: "入社後の活かし方", hint: "志望企業の仕事でどう活かすか" },
  ],
  gakuchika: [
    { key: "what", label: "取り組んだこと（結論）", hint: "例：サークルの新歓改革に取り組み、入会者を1.6倍にした" },
    { key: "episode", label: "状況・課題", hint: "なぜ取り組んだか、何が問題だったか", episode: true },
    { key: "action", label: "行動・工夫", hint: "自分の考えと行動（最重要）" },
    { key: "result", label: "結果と学び", hint: "数字で示す成果と、仕事に活かせる学び" },
  ],
  other: [{ key: "notes", label: "書きたいこと・材料メモ", hint: "箇条書きでOK", episode: true }],
};

const GUIDES = {
  motivation: {
    flow: ["結論（志望理由を一言で）", "きっかけ・原体験", "なぜこの業界か", "なぜこの会社か（他社との違い）", "入社後の貢献・ビジョン"],
    tips: [
      "冒頭で「貴社を志望する理由は〜です」と結論を言い切る",
      "「理念に共感」だけでは弱い。共感した理由を自分の経験で裏付ける",
      "他社でも言える内容になっていないか、社名を入れ替えてチェック",
      "入社後にやりたいことは、具体的な事業名・職種名で",
    ],
  },
  selfpr: {
    flow: ["強み（結論）", "根拠となるエピソード", "工夫・行動の具体", "成果（数字）", "入社後の活かし方"],
    tips: [
      "強みは1つに絞る。複数並べると印象が薄くなる",
      "「コミュニケーション能力」など抽象語は、具体的な行動で言い換える",
      "企業の求める人物像と重なる強みを選ぶ",
    ],
  },
  gakuchika: {
    flow: ["取り組んだこと（結論）", "動機・状況", "課題", "行動・工夫（最重要）", "結果と学び"],
    tips: [
      "評価されるのは成果の大きさより「考え方と行動のプロセス」",
      "チームの話でも「自分が」何をしたかを明確に",
      "学びは入社後に再現できる形で述べる",
    ],
  },
  other: {
    flow: ["結論", "理由", "具体例", "まとめ"],
    tips: ["設問の意図（何を知りたいのか）を最初に考える", "PREP法（結論→理由→具体例→結論）が基本"],
  },
};

export default function EsWriter() {
  const { drafts, draftsApi, companies } = useStore();
  const { params, go } = useNav();
  const [filter, setFilter] = useState("all");
  const creating = useRef(false);

  // ?new=1 で新規作成して開く
  useEffect(() => {
    if (params.new && !creating.current) {
      creating.current = true;
      const c = companies.find((x) => x.id === params.companyId);
      const type = params.type || "motivation";
      const d = draftsApi.add({
        companyId: c?.id || "",
        type,
        question: type === "motivation" ? `${c ? c.name : "当社"}を志望する理由を教えてください。` : "",
        charLimit: 400,
        content: "",
        materials: {},
        versions: [],
      });
      go("es", { draftId: d.id }, { replace: true });
    }
    if (!params.new) creating.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.new]);

  const selected = drafts.find((d) => d.id === params.draftId);
  const list = drafts.filter((d) => filter === "all" || d.type === filter);

  if (selected) return <DraftEditor key={selected.id} draft={selected} />;

  return (
    <div className="page">
      <PageHeader
        title="ES・志望動機"
        subtitle="自己分析と企業研究を材料に、志望動機・自己PR・ガクチカを組み立て、AIで添削。"
        actions={
          <Button variant="primary" icon="plus" onClick={() => go("es", { new: 1, type: filter === "all" ? "motivation" : filter })}>
            新規作成
          </Button>
        }
      />
      <div className="chips">
        <button type="button" className={`chip ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
          すべて <span>{drafts.length}</span>
        </button>
        {DRAFT_TYPES.map((t) => (
          <button
            type="button"
            key={t.id}
            className={`chip ${filter === t.id ? "active" : ""}`}
            onClick={() => setFilter(t.id)}
          >
            {t.label} <span>{drafts.filter((d) => d.type === t.id).length}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty icon="pen" title="ESはまだありません">
          <span>
            「新規作成」から始めましょう。企業ページの「志望動機を作る」からも作成できます。
          </span>
          <div className="row gap center" style={{ marginTop: 12 }}>
            {DRAFT_TYPES.slice(0, 3).map((t) => (
              <Button key={t.id} icon="plus" onClick={() => go("es", { new: 1, type: t.id })}>
                {t.label}
              </Button>
            ))}
          </div>
        </Empty>
      ) : (
        <div className="card-grid">
          {list.map((d) => {
            const n = countChars(d.content);
            return (
              <Card key={d.id} className="clickable draft-card" onClick={() => go("es", { draftId: d.id })}>
                <div className="row space">
                  <Badge color="#6366f1">{draftTypeOf(d.type).label}</Badge>
                  <span className="muted small">{fmtDateTime(d.updatedAt)}</span>
                </div>
                <h3 className="clamp-1">{companyName(companies, d.companyId) || "企業未設定"}</h3>
                <p className="muted small clamp-1">{d.question || "設問未入力"}</p>
                <p className="clamp-3 small">{d.content || "（本文未入力）"}</p>
                <div className="progress-line">
                  <span
                    style={{
                      width: `${Math.min(100, (n / (d.charLimit || 400)) * 100)}%`,
                      background: n > (d.charLimit || 400) ? "var(--danger)" : undefined,
                    }}
                  />
                </div>
                <span className="muted small">
                  {n} / {d.charLimit || "-"}字
                </span>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DraftEditor({ draft }) {
  const { draftsApi, companies } = useStore();
  const { go } = useNav();
  const [panel, setPanel] = useState("build");
  const update = (patch) => draftsApi.update(draft.id, patch);
  const company = companies.find((c) => c.id === draft.companyId);
  const limit = draft.charLimit || 0;
  const n = countChars(draft.content);

  const saveVersion = (label = "手動保存") => {
    if (!draft.content.trim()) return;
    const versions = [{ id: uid(), at: new Date().toISOString(), label, content: draft.content }, ...(draft.versions || [])].slice(0, 20);
    update({ versions });
  };

  return (
    <div className="page">
      <button type="button" className="back-link" onClick={() => go("es")}>
        <Icon name="chevronLeft" size={16} /> ES一覧
      </button>
      <div className="es-layout">
        <div className="stack">
          <Card>
            <div className="form-grid three">
              <Field label="企業">
                <Select
                  value={draft.companyId || ""}
                  onChange={(e) => update({ companyId: e.target.value })}
                  options={[{ value: "", label: "（企業を選択）" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]}
                />
              </Field>
              <Field label="種類">
                <Select
                  value={draft.type}
                  onChange={(e) => update({ type: e.target.value })}
                  options={DRAFT_TYPES.map((t) => ({ value: t.id, label: t.label }))}
                />
              </Field>
              <Field label="文字数制限">
                <Select
                  value={String(limit)}
                  onChange={(e) => update({ charLimit: Number(e.target.value) })}
                  options={[{ value: "0", label: "制限なし" }, ...CHAR_LIMITS.map((c) => ({ value: String(c), label: `${c}字` }))]}
                />
              </Field>
            </div>
            <Field label="設問">
              <Input
                value={draft.question || ""}
                onChange={(e) => update({ question: e.target.value })}
                placeholder="例：当社を志望する理由を400字以内で教えてください。"
              />
            </Field>
          </Card>

          <Card className="editor-card">
            <div className="row space">
              <strong>本文</strong>
              <CharCount text={draft.content} limit={limit} />
            </div>
            <TextArea
              className="input textarea editor"
              minRows={10}
              value={draft.content}
              onChange={(e) => update({ content: e.target.value })}
              placeholder="右の「材料から組み立て」を使うか、ここに直接書き始めましょう。"
            />
            {limit > 0 && (
              <div className="limit-bar">
                <span
                  className={n > limit ? "over" : n >= limit * 0.9 ? "good" : ""}
                  style={{ width: `${Math.min(100, (n / limit) * 100)}%` }}
                />
                <i style={{ left: "90%" }} title="90%" />
              </div>
            )}
            <div className="row gap wrap">
              <CopyButton text={draft.content} size={undefined} label="本文をコピー" />
              <Button icon="history" onClick={() => saveVersion()}>
                バージョン保存
              </Button>
              <span className="spacer" />
              <Button
                variant="danger-ghost"
                icon="trash"
                onClick={() => {
                  if (confirmAction("このESを削除しますか？")) {
                    draftsApi.remove(draft.id);
                    go("es");
                  }
                }}
              >
                削除
              </Button>
            </div>
            {limit > 0 && n > 0 && (
              <p className="muted small">
                {n > limit
                  ? `${n - limit}字オーバーしています。`
                  : n < limit * 0.8
                  ? `あと${Math.ceil(limit * 0.9) - n}字ほど書くと、指定文字数の9割に届きます（9割以上が目安）。`
                  : "文字数はちょうど良い範囲です。"}
              </p>
            )}
          </Card>

          {(draft.versions || []).length > 0 && (
            <Card title="バージョン履歴" icon="history">
              <ul className="simple-list">
                {draft.versions.map((v) => (
                  <li key={v.id}>
                    <span className="muted small nowrap">{fmtDateTime(v.at)}</span>
                    <Badge>{v.label}</Badge>
                    <span className="grow clamp-1 small">{v.content}</span>
                    <span className="muted small">{countChars(v.content)}字</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        saveVersion("復元前の自動保存");
                        update({ content: v.content });
                      }}
                    >
                      復元
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="stack es-side">
          <Tabs
            value={panel}
            onChange={setPanel}
            tabs={[
              { id: "build", label: "材料から組み立て", icon: "edit" },
              { id: "review", label: "AI添削", icon: "sparkles" },
              { id: "guide", label: "構成ガイド", icon: "bulb" },
            ]}
          />
          {panel === "build" && (
            <Builder draft={draft} company={company} update={update} saveVersion={saveVersion} />
          )}
          {panel === "review" && <Review draft={draft} company={company} update={update} saveVersion={saveVersion} />}
          {panel === "guide" && <Guide type={draft.type} company={company} />}
        </div>
      </div>
    </div>
  );
}

function Builder({ draft, company, update, saveVersion }) {
  const { episodes, profile, settings } = useStore();
  const ai = useAI();
  const fields = MATERIALS[draft.type] || MATERIALS.other;
  const m = draft.materials || {};
  const setM = (k, v) => update({ materials: { ...m, [k]: v } });

  const fromEpisode = (k, id) => {
    const ep = episodes.find((e) => e.id === id);
    if (!ep) return;
    setM(
      k,
      [ep.situation, ep.task, ep.action, ep.result, ep.learning].filter(Boolean).join(" ")
    );
  };

  const fillFromCompany = (k) => {
    if (!company) return;
    const parts = [company.whyThisCompany, company.strengths, company.culture].filter((x) => x?.trim());
    setM(k, parts.join(" / "));
  };

  // AIなしで材料を骨組みとして並べる
  const composeTemplate = () => {
    const v = (k) => (m[k] || "").trim();
    let text = "";
    if (draft.type === "motivation") {
      text = [
        v("conclusion") && `私が貴社を志望する理由は、${v("conclusion").replace(/。$/, "")}ためです。`,
        v("trigger") && `そう考えるようになったきっかけは、${v("trigger").replace(/。$/, "")}という経験です。`,
        v("industry") && v("industry").replace(/([^。])$/, "$1。"),
        v("company") && `中でも貴社を志望するのは、${v("company").replace(/。$/, "")}からです。`,
        v("future") && `入社後は、${v("future").replace(/。$/, "")}。`,
      ];
    } else if (draft.type === "selfpr") {
      text = [
        v("strength") && `私の強みは${v("strength").replace(/。$/, "")}です。`,
        v("episode") && v("episode").replace(/([^。])$/, "$1。"),
        v("point") && v("point").replace(/([^。])$/, "$1。"),
        v("future") && `この強みを活かし、貴社では${v("future").replace(/。$/, "")}。`,
      ];
    } else if (draft.type === "gakuchika") {
      text = [
        v("what") && `私が学生時代に力を入れたことは、${v("what").replace(/。$/, "")}ことです。`,
        v("episode") && v("episode").replace(/([^。])$/, "$1。"),
        v("action") && v("action").replace(/([^。])$/, "$1。"),
        v("result") && v("result").replace(/([^。])$/, "$1。"),
      ];
    } else {
      text = [v("notes")];
    }
    const out = text.filter(Boolean).join("");
    if (!out) return;
    if (draft.content.trim()) saveVersion("組み立て前の自動保存");
    update({ content: out });
  };

  const generate = () =>
    ai.run(({ signal, onText }) =>
      streamText({
        settings,
        signal,
        onText,
        effort: "medium",
        system:
          COACH_SYSTEM +
          "出力はESの本文のみとし、前置き・見出し・注釈・文字数表記は書かないでください。だ・である調ではなく、です・ます調で書いてください。",
        messages: [
          {
            role: "user",
            content: `${profileContext(profile, episodes)}\n\n${company ? companyContext(company, RESEARCH_FIELDS) : ""}\n\n【ESの種類】${draftTypeOf(draft.type).label}\n【設問】${draft.question || "（なし）"}\n【文字数】${
              draft.charLimit ? `${draft.charLimit}字以内（${Math.floor(draft.charLimit * 0.9)}字以上）` : "300〜400字程度"
            }\n【学生が用意した材料】\n${fields
              .map((f) => `${f.label}: ${m[f.key] || "（未入力）"}`)
              .join("\n")}\n\n材料を最優先で使い、結論から始まる説得力のあるESを1つ作成してください。材料にない事実は追加しないでください。`,
          },
        ],
      })
    );

  return (
    <Card>
      <p className="muted small">
        各項目を短いメモで埋めて「骨組みを作成」（AI不要）または「AIで文章化」を押すと、本文に反映されます。
      </p>
      {fields.map((f) => (
        <Field
          key={f.key}
          label={f.label}
          hint={f.hint}
          counter={
            <span className="field-tools">
              {f.episode && episodes.length > 0 && (
                <select className="mini-select" value="" onChange={(e) => fromEpisode(f.key, e.target.value)}>
                  <option value="">エピソードから引用</option>
                  {episodes.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.title}
                    </option>
                  ))}
                </select>
              )}
              {f.fromCompany && company && (
                <button type="button" className="mini-link" onClick={() => fillFromCompany(f.key)}>
                  研究ノートから引用
                </button>
              )}
              {f.fromProfile && profile[f.fromProfile] && (
                <button type="button" className="mini-link" onClick={() => setM(f.key, profile[f.fromProfile])}>
                  自己分析から引用
                </button>
              )}
            </span>
          }
        >
          <TextArea minRows={2} value={m[f.key] || ""} onChange={(e) => setM(f.key, e.target.value)} />
        </Field>
      ))}
      <div className="row gap wrap">
        <Button icon="edit" onClick={composeTemplate}>
          骨組みを作成
        </Button>
        {hasApiKey(settings) &&
          (ai.loading ? (
            <Button icon="stop" onClick={ai.stop}>
              停止
            </Button>
          ) : (
            <Button variant="primary" icon="sparkles" onClick={generate}>
              AIで文章化
            </Button>
          ))}
      </div>
      {!hasApiKey(settings) && <NeedKey compact />}
      {ai.loading && !ai.text && <Spinner />}
      <ErrorText>{ai.error}</ErrorText>
      {ai.text && (
        <div className="ai-preview">
          <div className="row space">
            <strong className="small">AIの提案</strong>
            <CharCount text={ai.text} limit={draft.charLimit} />
          </div>
          <p className="preview-text">{ai.text}</p>
          {!ai.loading && (
            <div className="row gap">
              <Button
                size="sm"
                variant="primary"
                icon="check"
                onClick={() => {
                  if (draft.content.trim()) saveVersion("AI採用前の自動保存");
                  update({ content: ai.text.trim() });
                  ai.reset();
                }}
              >
                本文に採用
              </Button>
              <Button size="sm" icon="refresh" onClick={generate}>
                別案
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "summary", "good", "improve", "revised"],
  properties: {
    score: { type: "integer", description: "100点満点の評価" },
    summary: { type: "string", description: "総評（2文程度）" },
    good: { type: "array", items: { type: "string" }, description: "良い点（2〜3個）" },
    improve: {
      type: "array",
      items: { type: "string" },
      description: "具体的な改善点（3〜5個）。どの部分をどう直すか",
    },
    revised: { type: "string", description: "改善点を反映した改善版の本文（文字数制限を厳守）" },
  },
};

const REWRITES = [
  { id: "fit", label: "文字数に収める", inst: "文字数制限の90〜100%に収まるよう調整" },
  { id: "concrete", label: "具体性を上げる", inst: "抽象的な表現を具体的な行動・数字に置き換え（事実は捏造しない）" },
  { id: "conclusion", label: "結論ファーストに", inst: "冒頭で結論を明確に述べる構成に組み替え" },
  { id: "natural", label: "自然な言葉に", inst: "硬すぎる表現や定型句を減らし、学生らしい自然な言葉に" },
];

function Review({ draft, company, update, saveVersion }) {
  const { settings, profile, episodes } = useStore();
  const [result, setResult] = useState(draft.lastReview || null);
  const ai = useAI();
  const rewriteAi = useAI();

  const context = useMemo(
    () =>
      `${company ? companyContext(company, RESEARCH_FIELDS) : ""}\n\n【種類】${draftTypeOf(draft.type).label}\n【設問】${
        draft.question || "（なし）"
      }\n【文字数制限】${draft.charLimit ? `${draft.charLimit}字` : "なし"}\n【現在の文字数】${countChars(draft.content)}字\n【本文】\n${draft.content}`,
    [company, draft]
  );

  if (!hasApiKey(settings)) return <Card><NeedKey /></Card>;
  if (!draft.content.trim()) return <Card><p className="muted">本文を書くと、AIが添削できます。</p></Card>;

  const review = () =>
    ai.run(async ({ signal }) => {
      const r = await generateJSON({
        settings,
        signal,
        effort: "medium",
        system: `${COACH_SYSTEM} 人事担当者の視点で、ESを厳しくも建設的に評価してください。`,
        prompt: `${profileContext(profile, episodes)}\n\n${context}\n\nこのESを添削してください。評価基準：設問への回答になっているか / 結論が明確か / 具体性・独自性 / 企業との接続 / 論理性 / 文字数。`,
        schema: REVIEW_SCHEMA,
      });
      setResult(r);
      update({ lastReview: r });
      return "";
    });

  const rewrite = (r) =>
    rewriteAi.run(({ signal, onText }) =>
      streamText({
        settings,
        signal,
        onText,
        effort: "low",
        system: `${COACH_SYSTEM} 出力は書き直した本文のみ。前置きや説明は書かないでください。`,
        messages: [{ role: "user", content: `${context}\n\n次の方針で本文を書き直してください：${r.inst}。文字数制限がある場合は厳守。` }],
      })
    );

  const adopt = (text) => {
    saveVersion("添削前の自動保存");
    update({ content: text.trim() });
  };

  return (
    <Card>
      <div className="row gap wrap">
        {ai.loading ? (
          <Spinner label="人事目線で読んでいます…" />
        ) : (
          <Button variant="primary" icon="sparkles" onClick={review}>
            {result ? "もう一度添削する" : "添削する"}
          </Button>
        )}
      </div>
      <ErrorText>{ai.error}</ErrorText>
      {result && !ai.loading && (
        <div className="review">
          <div className="score-row">
            <div className="score-big">
              {result.score}
              <small>点</small>
            </div>
            <p>{result.summary}</p>
          </div>
          <h4 className="text-good">良い点</h4>
          <ul>
            {result.good.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
          <h4 className="text-warn">改善点</h4>
          <ul>
            {result.improve.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
          <div className="ai-preview">
            <div className="row space">
              <strong className="small">改善版</strong>
              <CharCount text={result.revised} limit={draft.charLimit} />
            </div>
            <p className="preview-text">{result.revised}</p>
            <div className="row gap">
              <Button size="sm" variant="primary" icon="check" onClick={() => adopt(result.revised)}>
                改善版を採用
              </Button>
              <CopyButton text={result.revised} />
            </div>
          </div>
        </div>
      )}

      <h4 className="mt">ワンクリック書き直し</h4>
      <div className="preset-grid">
        {REWRITES.map((r) => (
          <button type="button" key={r.id} className="preset" disabled={rewriteAi.loading} onClick={() => rewrite(r)}>
            {r.label}
          </button>
        ))}
      </div>
      {rewriteAi.loading && !rewriteAi.text && <Spinner />}
      <ErrorText>{rewriteAi.error}</ErrorText>
      {rewriteAi.text && (
        <div className="ai-preview">
          <div className="row space">
            <strong className="small">書き直し案</strong>
            <CharCount text={rewriteAi.text} limit={draft.charLimit} />
          </div>
          <p className="preview-text">{rewriteAi.text}</p>
          {!rewriteAi.loading && (
            <Button
              size="sm"
              variant="primary"
              icon="check"
              onClick={() => {
                adopt(rewriteAi.text);
                rewriteAi.reset();
              }}
            >
              本文に採用
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function Guide({ type, company }) {
  const g = GUIDES[type] || GUIDES.other;
  return (
    <Card>
      <h4>おすすめの構成</h4>
      <ol className="flow">
        {g.flow.map((f, i) => (
          <li key={i}>
            <span>{i + 1}</span>
            {f}
          </li>
        ))}
      </ol>
      <h4>チェックポイント</h4>
      <ul className="check-list">
        {g.tips.map((t, i) => (
          <li key={i}>
            <Icon name="check" size={15} />
            {t}
          </li>
        ))}
      </ul>
      {company?.idealCandidate && (
        <div className="notice notice-compact">
          <Icon name="target" />
          <div>
            <strong>{company.name}の求める人物像</strong>
            <p className="small">{company.idealCandidate}</p>
          </div>
        </div>
      )}
    </Card>
  );
}
