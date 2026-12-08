import Anthropic from "@anthropic-ai/sdk";

export const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5（高品質・おすすめ）" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5（バランス型）" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5（高速・低コスト）" },
];
export const DEFAULT_MODEL = "claude-opus-5-5";

// 拒否時に別モデルで自動再実行するサーバー側フォールバックが使えるモデル
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export const hasApiKey = (settings) => Boolean(settings?.apiKey?.trim());

function makeClient(settings) {
  // ブラウザから直接呼び出す（キーはこの端末の localStorage にのみ保存）
  return new Anthropic({
    apiKey: settings.apiKey.trim(),
    dangerouslyAllowBrowser: true,
  });
}

function baseParams(settings, { system, effort }) {
  const model = settings.model || DEFAULT_MODEL;
  const params = {
    model,
    system,
    output_config: { effort: effort || settings.effort || "medium" },
  };
  if (FALLBACK_MODELS.has(model)) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  return params;
}

export class AIError extends Error {}

export function friendlyError(err) {
  if (err instanceof AIError) return err.message;
  if (err instanceof Anthropic.APIUserAbortError) return "生成を停止しました。";
  if (err instanceof Anthropic.AuthenticationError)
    return "APIキーが無効です。設定画面でキーを確認してください。";
  if (err instanceof Anthropic.PermissionDeniedError)
    return "このAPIキーでは選択中のモデルを利用できません。設定でモデルを変更してください。";
  if (err instanceof Anthropic.RateLimitError)
    return "リクエストが集中しています。少し時間をおいて再度お試しください。";
  if (err instanceof Anthropic.BadRequestError)
    return `リクエストエラー: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError)
    return "AIサーバーに接続できませんでした。ネットワークを確認してください。";
  if (err instanceof Anthropic.APIError)
    return `AIエラー (${err.status ?? "?"}): ${err.message}`;
  return err?.message || "不明なエラーが発生しました。";
}

function checkStop(message) {
  if (message.stop_reason === "refusal") {
    throw new AIError("この内容には回答できませんでした。表現を変えて再度お試しください。");
  }
}

/**
 * テキストをストリーミング生成する。
 * onText(fullText) が逐次呼ばれ、最終的な全文を返す。
 */
export async function streamText({
  settings,
  system,
  messages,
  onText,
  webSearch = false,
  effort,
  signal,
  maxTokens = 32000,
}) {
  const client = makeClient(settings);
  const params = { ...baseParams(settings, { system, effort }), max_tokens: maxTokens };
  if (webSearch) {
    params.tools = [{ type: "web_search_20260318", name: "web_search", max_uses: 6 }];
  }
  const acc = { text: "" };
  const handleText = (delta) => {
    acc.text += delta;
    onText?.(acc.text);
  };
  let convo = [...messages];
  // pause_turn（長いWeb検索の途中停止）なら続きを要求する
  for (let i = 0; i < 4; i++) {
    const stream = client.beta.messages.stream({ ...params, messages: convo }, { signal });
    stream.on("text", handleText);
    const final = await stream.finalMessage();
    checkStop(final);
    if (final.stop_reason === "pause_turn") {
      convo = [...convo, { role: "assistant", content: final.content }];
      continue;
    }
    break;
  }
  return acc.text;
}

/** JSONスキーマに沿った構造化出力を得る */
export async function generateJSON({ settings, system, prompt, schema, effort, signal }) {
  const client = makeClient(settings);
  const base = baseParams(settings, { system, effort });
  const stream = client.beta.messages.stream(
    {
      ...base,
      max_tokens: 16000,
      output_config: {
        ...base.output_config,
        format: { type: "json_schema", schema },
      },
      messages: [{ role: "user", content: prompt }],
    },
    { signal }
  );
  const final = await stream.finalMessage();
  checkStop(final);
  const text = final.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  try {
    return JSON.parse(text);
  } catch {
    throw new AIError("AIの応答を読み取れませんでした。もう一度お試しください。");
  }
}

// ── プロンプト用のコンテキスト整形 ───────────────────────────
export function profileContext(profile, episodes = []) {
  const p = profile || {};
  const lines = [
    p.university && `所属: ${p.university} ${p.faculty || ""}`,
    p.targetIndustries && `志望業界: ${p.targetIndustries}`,
    p.targetJobs && `志望職種: ${p.targetJobs}`,
    p.axes && `就活の軸:\n${p.axes}`,
    p.strengths && `強み: ${p.strengths}`,
    p.weaknesses && `弱み: ${p.weaknesses}`,
    p.values && `大切にしている価値観: ${p.values}`,
    p.vision && `将来のビジョン: ${p.vision}`,
  ].filter(Boolean);
  const eps = episodes.map(
    (e) =>
      `■ ${e.title}（${e.category}）\n状況: ${e.situation || "-"}\n課題: ${e.task || "-"}\n行動: ${e.action || "-"}\n結果: ${e.result || "-"}\n学び: ${e.learning || "-"}`
  );
  return [
    lines.length ? `【学生のプロフィール】\n${lines.join("\n")}` : "【学生のプロフィール】未入力",
    eps.length ? `【エピソード】\n${eps.join("\n\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function companyContext(company, fields) {
  if (!company) return "";
  const rows = [`企業名: ${company.name}`, company.industry && `業界: ${company.industry}`];
  for (const f of fields) {
    if (company[f.key]) rows.push(`${f.label}: ${company[f.key]}`);
  }
  if (company.memo) rows.push(`メモ: ${company.memo}`);
  return `【企業研究ノート】\n${rows.filter(Boolean).join("\n")}`;
}

export const COACH_SYSTEM =
  "あなたは日本の新卒就職活動に精通したキャリアアドバイザーです。学生の就活を、具体的で実践的なアドバイスで支援します。" +
  "回答は日本語で、学生が自分の言葉として使えるよう、誇張や事実の捏造をせず、与えられた情報に基づいて書いてください。" +
  "情報が足りない部分は推測で埋めず、【要確認】と明示してください。";
