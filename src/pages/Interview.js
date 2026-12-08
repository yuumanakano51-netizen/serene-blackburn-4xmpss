import { useEffect, useMemo, useRef, useState } from "react";
import { useStore, companyName } from "../lib/store";
import {
  INTERVIEW_STAGES,
  QUESTION_BANK,
  QUESTION_CATEGORIES,
  RESEARCH_FIELDS,
  SELF_CHECKS,
} from "../lib/data";
import {
  COACH_SYSTEM,
  companyContext,
  friendlyError,
  generateJSON,
  hasApiKey,
  profileContext,
  streamText,
} from "../lib/ai";
import { speak, stopSpeaking, speechOutputSupported, useSpeechInput } from "../lib/speech";
import { fmtDateTime, fmtDuration } from "../lib/date";
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorText,
  Field,
  Icon,
  Input,
  Markdown,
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

export default function Interview() {
  const { params } = useNav();
  const { interviewLogs } = useStore();
  const [tab, setTab] = useState(params.mode === "mock" ? "mock" : params.tab || "qa");
  const [presetQuestion, setPresetQuestion] = useState(null);

  // 同じページ内でURLのパラメータが変わったときもタブを追従させる
  useEffect(() => {
    if (params.mode === "mock") setTab("mock");
    else if (params.tab) setTab(params.tab);
  }, [params.mode, params.tab]);

  return (
    <div className="page">
      <PageHeader
        title="面接練習"
        subtitle="質問バンクで一問一答、AI面接官との模擬面接、フィードバックで回答を磨きましょう。"
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "qa", label: "一問一答", icon: "clock" },
          { id: "mock", label: "AI模擬面接", icon: "chat" },
          { id: "bank", label: "質問バンク", icon: "book", count: QUESTION_BANK.length },
          { id: "history", label: "練習履歴", icon: "history", count: interviewLogs.length || null },
        ]}
      />
      {tab === "qa" && <QuickPractice preset={presetQuestion} clearPreset={() => setPresetQuestion(null)} />}
      {tab === "mock" && <MockInterview initialCompanyId={params.companyId} />}
      {tab === "bank" && (
        <QuestionBank
          onPractice={(q) => {
            setPresetQuestion(q);
            setTab("qa");
          }}
        />
      )}
      {tab === "history" && <History />}
    </div>
  );
}

// ── 共通：回答入力（テキスト＋音声） ─────────────────────────
function AnswerInput({ value, onChange, disabled, placeholder, minRows = 4, onSubmitKey }) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const speech = useSpeechInput((t) => onChange(`${valueRef.current}${t}`));
  useEffect(() => {
    if (disabled && speech.listening) speech.stop();
  }, [disabled, speech]);
  return (
    <div className="answer-input">
      <TextArea
        minRows={minRows}
        value={value + (speech.interim ? speech.interim : "")}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        onKeyDown={(e) => {
          if (onSubmitKey && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            onSubmitKey();
          }
        }}
      />
      {speech.supported && (
        <button
          type="button"
          className={`mic-btn ${speech.listening ? "on" : ""}`}
          onClick={speech.listening ? speech.stop : speech.start}
          disabled={disabled}
          title={speech.listening ? "音声入力を停止" : "音声で回答"}
        >
          <Icon name={speech.listening ? "stop" : "mic"} size={18} />
          {speech.listening ? "聞き取り中…" : "音声入力"}
        </button>
      )}
      {speech.error && <p className="error-text small">{speech.error}</p>}
    </div>
  );
}

function useTimer(running) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return [sec, setSec];
}

// ── 一問一答 ───────────────────────────────────────────────
const FEEDBACK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["scores", "summary", "good", "improve", "modelAnswer", "followUps"],
  properties: {
    scores: {
      type: "object",
      additionalProperties: false,
      required: ["conclusion", "concreteness", "logic", "passion", "conciseness"],
      properties: {
        conclusion: { type: "integer", description: "結論の明確さ 1-5" },
        concreteness: { type: "integer", description: "具体性 1-5" },
        logic: { type: "integer", description: "論理性 1-5" },
        passion: { type: "integer", description: "熱意・人柄の伝わり方 1-5" },
        conciseness: { type: "integer", description: "簡潔さ・時間配分 1-5" },
      },
    },
    summary: { type: "string", description: "総評（2文程度）" },
    good: { type: "array", items: { type: "string" } },
    improve: { type: "array", items: { type: "string" } },
    modelAnswer: {
      type: "string",
      description: "学生のプロフィールと回答内容を活かした改善版の回答例（話し言葉、約1分=300字）",
    },
    followUps: { type: "array", items: { type: "string" }, description: "面接官が次に聞きそうな深掘り質問（3つ）" },
  },
};

const SCORE_LABELS = {
  conclusion: "結論",
  concreteness: "具体性",
  logic: "論理性",
  passion: "熱意",
  conciseness: "簡潔さ",
};

function QuickPractice({ preset, clearPreset }) {
  const { settings, profile, episodes, companies, logsApi } = useStore();
  const [cats, setCats] = useState([]);
  const [companyId, setCompanyId] = useState("");
  const [target, setTarget] = useState(60);
  const [readAloud, setReadAloud] = useState(speechOutputSupported);
  const [custom, setCustom] = useState("");
  const [current, setCurrent] = useState(null);
  const [phase, setPhase] = useState("idle"); // idle | ready | answering | review
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [checks, setChecks] = useState([]);
  const [selfScore, setSelfScore] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [saved, setSaved] = useState(false);
  const [sec, setSec] = useTimer(phase === "answering");
  const ai = useAI();
  const company = companies.find((c) => c.id === companyId);

  const pool = useMemo(
    () => QUESTION_BANK.filter((q) => cats.length === 0 || cats.includes(q.category)),
    [cats]
  );

  const begin = (q) => {
    setCurrent(q);
    setPhase("ready");
    setAnswer("");
    setShowHint(false);
    setChecks([]);
    setSelfScore(0);
    setFeedback(null);
    setSaved(false);
    setSec(0);
    ai.reset();
    if (readAloud) speak(q.q, settings.speechRate);
  };

  useEffect(() => {
    if (preset) {
      begin(preset);
      clearPreset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const nextRandom = () => {
    const candidates = pool.filter((q) => q.q !== current?.q);
    const list = candidates.length ? candidates : pool;
    begin(list[Math.floor(Math.random() * list.length)]);
  };

  const finish = () => {
    setPhase("review");
    stopSpeaking();
  };

  const getFeedback = () =>
    ai.run(async ({ signal }) => {
      const r = await generateJSON({
        settings,
        signal,
        effort: "low",
        system: `${COACH_SYSTEM} あなたは面接官経験の豊富なアドバイザーとして、面接の回答を評価します。`,
        prompt: `${profileContext(profile, episodes)}\n\n${company ? companyContext(company, RESEARCH_FIELDS) : ""}\n\n【質問】${current.q}\n【回答時間】${sec}秒（目標${target}秒）\n【回答（音声入力の場合は誤変換を含む可能性あり）】\n${answer || "（回答なし）"}\n\nこの面接回答を評価してください。`,
        schema: FEEDBACK_SCHEMA,
      });
      setFeedback(r);
      return "";
    });

  const save = () => {
    logsApi.add({
      mode: "qa",
      companyId,
      question: current.q,
      category: current.category,
      answer,
      durationSec: sec,
      selfScore,
      checks,
      feedback,
    });
    setSaved(true);
  };

  if (phase === "idle" || !current) {
    return (
      <div className="grid-2 align-start">
        <Card title="練習の設定" icon="settings">
          <Field label="カテゴリ（未選択ならすべて）">
            <div className="chips">
              {QUESTION_CATEGORIES.map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`chip ${cats.includes(c) ? "active" : ""}`}
                  onClick={() => setCats((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]))}
                >
                  {c}
                </button>
              ))}
            </div>
          </Field>
          <div className="form-grid">
            <Field label="想定企業（任意）">
              <Select
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                options={[{ value: "", label: "指定なし" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]}
              />
            </Field>
            <Field label="目標時間">
              <Select
                value={String(target)}
                onChange={(e) => setTarget(Number(e.target.value))}
                options={[
                  { value: "30", label: "30秒" },
                  { value: "60", label: "1分" },
                  { value: "90", label: "1分30秒" },
                  { value: "120", label: "2分" },
                ]}
              />
            </Field>
          </div>
          {speechOutputSupported && (
            <label className="toggle">
              <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
              <span>質問を音声で読み上げる</span>
            </label>
          )}
          <div className="row gap mt">
            <Button variant="primary" icon="play" onClick={nextRandom} disabled={pool.length === 0}>
              ランダムに出題（{pool.length}問）
            </Button>
          </div>
        </Card>
        <Card title="自分で質問を入力" icon="edit">
          <p className="muted small">ESの設問や、説明会で聞いた質問などを練習できます。</p>
          <Field>
            <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="例：当社の製品で改善すべき点は？" />
          </Field>
          <Button
            icon="play"
            disabled={!custom.trim()}
            onClick={() => begin({ category: "カスタム", q: custom.trim(), intent: "", tips: "" })}
          >
            この質問で練習
          </Button>
        </Card>
      </div>
    );
  }

  const ratio = Math.min(1, sec / target);
  const over = sec > target;

  return (
    <div className="practice">
      <Card className="question-card">
        <div className="row space">
          <Badge color="#6366f1">{current.category}</Badge>
          <div className="row gap-sm">
            {speechOutputSupported && (
              <button type="button" className="icon-btn" onClick={() => speak(current.q, settings.speechRate)} aria-label="読み上げ">
                <Icon name="volume" />
              </button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setPhase("idle")}>
              設定に戻る
            </Button>
          </div>
        </div>
        <h2 className="question-text">{current.q}</h2>
        {current.intent && (
          <>
            <button type="button" className="mini-link" onClick={() => setShowHint((v) => !v)}>
              {showHint ? "ヒントを隠す" : "面接官の意図・回答のコツを見る"}
            </button>
            {showHint && (
              <div className="hint">
                <p>
                  <strong>意図：</strong>
                  {current.intent}
                </p>
                <p>
                  <strong>コツ：</strong>
                  {current.tips}
                </p>
              </div>
            )}
          </>
        )}
      </Card>

      <Card>
        <div className="timer-row">
          <div className={`timer ${over ? "over" : ""}`} style={{ "--p": ratio }}>
            <span>{fmtDuration(sec)}</span>
          </div>
          <div className="grow">
            <p className="muted small">
              目標 {fmtDuration(target)}
              {phase === "ready" && "「回答スタート」を押して、声に出して答えましょう（音声入力で文字起こしもできます）。"}
              {phase === "answering" && (over ? "目標時間を超えました。結論に戻ってまとめましょう。" : "回答中…")}
              {phase === "review" && "おつかれさまでした！振り返りましょう。"}
            </p>
          </div>
          {phase === "ready" && (
            <Button variant="primary" icon="play" onClick={() => setPhase("answering")}>
              回答スタート
            </Button>
          )}
          {phase === "answering" && (
            <Button variant="primary" icon="stop" onClick={finish}>
              回答終了
            </Button>
          )}
        </div>
        <AnswerInput
          value={answer}
          onChange={(v) => {
            setAnswer(v);
            if (phase === "ready") setPhase("answering");
          }}
          disabled={phase === "review" && saved}
          placeholder="回答を入力、または音声入力（任意。声に出すだけの練習でもOK）"
        />
      </Card>

      {phase === "review" && (
        <div className="grid-2 align-start">
          <Card title="セルフチェック" icon="check">
            <ul className="checkbox-list">
              {SELF_CHECKS.map((c) => (
                <li key={c}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checks.includes(c)}
                      onChange={() => setChecks((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]))}
                    />
                    {c}
                  </label>
                </li>
              ))}
            </ul>
            <Field label="自己評価">
              <Stars value={selfScore} onChange={setSelfScore} size={24} />
            </Field>
            <div className="row gap wrap">
              <Button variant={saved ? "default" : "primary"} icon="check" onClick={save} disabled={saved}>
                {saved ? "保存しました" : "記録を保存"}
              </Button>
              <Button icon="refresh" onClick={() => begin(current)}>
                もう一度
              </Button>
              <Button icon="chevronRight" onClick={nextRandom}>
                次の質問
              </Button>
            </div>
          </Card>
          <Card title="AIフィードバック" icon="sparkles">
            {!hasApiKey(settings) ? (
              <NeedKey compact />
            ) : !answer.trim() ? (
              <p className="muted">回答を入力（または音声入力）すると、AIが評価と改善例を出します。</p>
            ) : feedback ? (
              <FeedbackView fb={feedback} />
            ) : ai.loading ? (
              <Spinner label="回答を評価しています…" />
            ) : (
              <Button variant="primary" icon="sparkles" onClick={getFeedback}>
                フィードバックをもらう
              </Button>
            )}
            <ErrorText>{ai.error}</ErrorText>
            {feedback && !saved && <p className="muted small mt">「記録を保存」でフィードバックも履歴に残ります。</p>}
          </Card>
        </div>
      )}
    </div>
  );
}

function ScoreBars({ scores }) {
  return (
    <div className="score-bars">
      {Object.entries(SCORE_LABELS).map(([k, label]) => (
        <div key={k} className="score-bar-row">
          <span>{label}</span>
          <span className="score-track">
            <span style={{ width: `${((scores[k] || 0) / 5) * 100}%` }} />
          </span>
          <strong>{scores[k]}</strong>
        </div>
      ))}
    </div>
  );
}

function FeedbackView({ fb }) {
  return (
    <div className="review">
      <ScoreBars scores={fb.scores} />
      <p>{fb.summary}</p>
      <h4 className="text-good">良い点</h4>
      <ul>
        {fb.good.map((g, i) => (
          <li key={i}>{g}</li>
        ))}
      </ul>
      <h4 className="text-warn">改善点</h4>
      <ul>
        {fb.improve.map((g, i) => (
          <li key={i}>{g}</li>
        ))}
      </ul>
      <h4>回答例</h4>
      <p className="preview-text">{fb.modelAnswer}</p>
      <h4>想定される深掘り質問</h4>
      <ul>
        {fb.followUps.map((g, i) => (
          <li key={i}>{g}</li>
        ))}
      </ul>
    </div>
  );
}

// ── AI模擬面接 ─────────────────────────────────────────────
const END_MARK = "【面接終了】";

const EVAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "passLikelihood", "axes", "summary", "good", "improve", "perQuestion", "nextActions"],
  properties: {
    score: { type: "integer", description: "100点満点" },
    passLikelihood: { type: "string", enum: ["A", "B", "C", "D"], description: "通過可能性 A=高い D=低い" },
    axes: {
      type: "object",
      additionalProperties: false,
      required: ["logic", "concreteness", "motivation", "understanding", "communication"],
      properties: {
        logic: { type: "integer", description: "論理性 1-5" },
        concreteness: { type: "integer", description: "具体性 1-5" },
        motivation: { type: "integer", description: "志望度・熱意 1-5" },
        understanding: { type: "integer", description: "企業・仕事理解 1-5" },
        communication: { type: "integer", description: "対話力・受け答え 1-5" },
      },
    },
    summary: { type: "string" },
    good: { type: "array", items: { type: "string" } },
    improve: { type: "array", items: { type: "string" } },
    perQuestion: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "comment", "betterAnswer"],
        properties: {
          question: { type: "string" },
          comment: { type: "string" },
          betterAnswer: { type: "string", description: "より良い回答の方向性（2〜3文）" },
        },
      },
    },
    nextActions: { type: "array", items: { type: "string" }, description: "次回までにやるべきこと（3つ）" },
  },
};

const AXIS_LABELS = {
  logic: "論理性",
  concreteness: "具体性",
  motivation: "志望度",
  understanding: "企業理解",
  communication: "対話力",
};

function MockInterview({ initialCompanyId }) {
  const { settings, profile, episodes, companies, logsApi } = useStore();
  const [companyId, setCompanyId] = useState(initialCompanyId || "");
  const [stage, setStage] = useState("int1");
  const [count, setCount] = useState(5);
  const [voice, setVoice] = useState(speechOutputSupported);
  const [messages, setMessages] = useState([]); // {role, content, sec?}
  const [phase, setPhase] = useState("setup"); // setup | live | evaluating | done
  const [answer, setAnswer] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState(null);
  const [sec, setSec] = useTimer(phase === "live" && !busy);
  const ctrlRef = useRef(null);
  const bottomRef = useRef(null);
  const company = companies.find((c) => c.id === companyId);
  const stageInfo = INTERVIEW_STAGES.find((s) => s.id === stage);

  useEffect(() => () => ctrlRef.current?.abort(), []);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, streaming]);

  const system = useMemo(
    () =>
      `あなたは${company ? `「${company.name}」` : "日本の企業"}の採用面接官です。新卒採用の${stageInfo.label}を担当しています。この面接で重視する観点：${stageInfo.focus}。

進め方のルール：
- 一度に質問は1つだけ。質問は短く、話し言葉で。
- 最初は簡単な挨拶をしてから、最初の質問をしてください。
- 学生の回答に曖昧な点・気になる点があれば「なぜ？」「具体的には？」と深掘りしてください（深掘りは回答のたびに必要なわけではありません）。
- 面接中は評価やアドバイスをしないでください。相づちは一言で。
- 主な質問を${count}個程度したら、最後に「何か質問はありますか？」と逆質問の機会を与え、学生の逆質問に答えたあと、お礼を述べて締めくくり、最後の行に「${END_MARK}」とだけ書いてください。
- 学生の情報は以下の通りです（面接官が事前にESで読んだ内容として扱ってください）。

${profileContext(profile, episodes)}

${company ? companyContext(company, RESEARCH_FIELDS) : ""}`,
    [company, stageInfo, count, profile, episodes]
  );

  const askInterviewer = async (history) => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setBusy(true);
    setError("");
    setStreaming("");
    try {
      const apiMessages = [
        { role: "user", content: "（面接を開始してください）" },
        ...history.map((m) => ({ role: m.role, content: m.content })),
      ];
      const text = await streamText({
        settings,
        signal: ctrl.signal,
        effort: "low",
        maxTokens: 4000,
        system,
        messages: apiMessages,
        onText: setStreaming,
      });
      const ended = text.includes(END_MARK);
      const clean = text.replace(END_MARK, "").trim();
      setMessages([...history, { role: "assistant", content: clean }]);
      setStreaming("");
      setSec(0);
      if (voice) speak(clean, settings.speechRate);
      if (ended) setPhase("ended");
    } catch (e) {
      if (!ctrl.signal.aborted) setError(friendlyError(e));
      setStreaming("");
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    setMessages([]);
    setEvaluation(null);
    setPhase("live");
    askInterviewer([]);
  };

  const send = () => {
    if (!answer.trim() || busy) return;
    stopSpeaking();
    const next = [...messages, { role: "user", content: answer.trim(), sec }];
    setMessages(next);
    setAnswer("");
    askInterviewer(next);
  };

  const evaluate = async () => {
    stopSpeaking();
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setPhase("evaluating");
    setError("");
    try {
      const transcript = messages
        .map((m) => (m.role === "assistant" ? `面接官: ${m.content}` : `学生: ${m.content}${m.sec ? `（${m.sec}秒）` : ""}`))
        .join("\n\n");
      const r = await generateJSON({
        settings,
        signal: ctrl.signal,
        effort: "medium",
        system: `${COACH_SYSTEM} あなたは経験豊富な面接官として、模擬面接を公正かつ具体的に評価します。`,
        prompt: `【面接の種類】${stageInfo.label}（重視：${stageInfo.focus}）\n${company ? companyContext(company, RESEARCH_FIELDS) : ""}\n\n【面接の記録（学生の回答は音声入力で誤変換を含む可能性あり）】\n${transcript}\n\nこの模擬面接を評価してください。perQuestion は面接官の主な質問ごとに作成してください。`,
        schema: EVAL_SCHEMA,
      });
      setEvaluation(r);
      setPhase("done");
      logsApi.add({
        mode: "mock",
        companyId,
        stage,
        question: `${stageInfo.label}${company ? `（${company.name}）` : ""}`,
        transcript: messages,
        evaluation: r,
      });
    } catch (e) {
      if (!ctrl.signal.aborted) setError(friendlyError(e));
      setPhase("ended");
    }
  };

  if (!hasApiKey(settings)) {
    return (
      <Card>
        <NeedKey />
        <p className="muted mt">
          AI模擬面接では、AIが面接官になって質問し、あなたの回答に応じて深掘りします。終了後に評価レポートが届きます。
        </p>
      </Card>
    );
  }

  if (phase === "setup") {
    return (
      <Card title="模擬面接の設定" icon="settings" className="mock-setup">
        <div className="form-grid">
          <Field label="企業" hint="企業研究ノートの内容を面接官が参照します">
            <Select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              options={[{ value: "", label: "指定なし（一般的な面接）" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]}
            />
          </Field>
          <Field label="面接の段階" hint={stageInfo.focus}>
            <Select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              options={INTERVIEW_STAGES.map((s) => ({ value: s.id, label: s.label }))}
            />
          </Field>
          <Field label="質問数（目安）">
            <Select
              value={String(count)}
              onChange={(e) => setCount(Number(e.target.value))}
              options={[
                { value: "3", label: "3問（約5分）" },
                { value: "5", label: "5問（約10分）" },
                { value: "8", label: "8問（約15分）" },
              ]}
            />
          </Field>
        </div>
        {speechOutputSupported && (
          <label className="toggle">
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} />
            <span>面接官の質問を音声で読み上げる（音声入力と組み合わせると本番さながら）</span>
          </label>
        )}
        <div className="row gap mt">
          <Button variant="primary" icon="play" onClick={start}>
            面接を始める
          </Button>
        </div>
      </Card>
    );
  }

  const done = phase === "done";
  return (
    <div className="mock">
      <Card className="mock-head">
        <div className="row space wrap">
          <div className="row gap-sm wrap">
            <Badge color="#ec4899">{stageInfo.label}</Badge>
            {company && <Badge color="#6366f1">{company.name}</Badge>}
            <span className="muted small">回答 {messages.filter((m) => m.role === "user").length} 回</span>
          </div>
          <div className="row gap-sm">
            {phase !== "done" && phase !== "evaluating" && messages.some((m) => m.role === "user") && (
              <Button size="sm" variant={phase === "ended" ? "primary" : "default"} icon="flag" onClick={evaluate}>
                終了して評価を受ける
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (phase === "done" || confirmAction("面接を中断して設定に戻りますか？")) {
                  ctrlRef.current?.abort();
                  stopSpeaking();
                  setPhase("setup");
                }
              }}
            >
              {done ? "新しい面接" : "中断"}
            </Button>
          </div>
        </div>
      </Card>

      <Card className="chat">
        {messages.map((m, i) => (
          <div key={i} className={`bubble-row ${m.role}`}>
            <div className="avatar">{m.role === "assistant" ? "面" : "私"}</div>
            <div className="bubble">
              {m.content}
              {m.role === "assistant" && speechOutputSupported && (
                <button type="button" className="bubble-speak" onClick={() => speak(m.content, settings.speechRate)} aria-label="読み上げ">
                  <Icon name="volume" size={14} />
                </button>
              )}
              {m.sec ? <span className="bubble-meta">{fmtDuration(m.sec)}</span> : null}
            </div>
          </div>
        ))}
        {streaming && (
          <div className="bubble-row assistant">
            <div className="avatar">面</div>
            <div className="bubble">{streaming.replace(END_MARK, "")}</div>
          </div>
        )}
        {busy && !streaming && (
          <div className="bubble-row assistant">
            <div className="avatar">面</div>
            <div className="bubble typing">
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </Card>
      <ErrorText>{error}</ErrorText>

      {phase === "live" && (
        <Card className="answer-card">
          <div className="row space">
            <strong className="small">あなたの回答</strong>
            <span className={`muted small ${sec > 90 ? "text-warn" : ""}`}>
              <Icon name="clock" size={14} /> {fmtDuration(sec)}
            </span>
          </div>
          <AnswerInput
            value={answer}
            onChange={setAnswer}
            disabled={busy}
            minRows={3}
            placeholder="回答を入力（Ctrl/⌘ + Enter で送信）または音声入力"
            onSubmitKey={send}
          />
          <div className="row gap">
            <Button variant="primary" icon="chevronRight" onClick={send} disabled={busy || !answer.trim()}>
              回答する
            </Button>
            {error && (
              <Button icon="refresh" onClick={() => askInterviewer(messages)}>
                再試行
              </Button>
            )}
          </div>
        </Card>
      )}

      {phase === "ended" && (
        <Card className="center-card">
          <p>面接が終了しました。おつかれさまでした！</p>
          <Button variant="primary" icon="sparkles" onClick={evaluate}>
            評価レポートを見る
          </Button>
        </Card>
      )}
      {phase === "evaluating" && (
        <Card className="center-card">
          <Spinner label="面接全体を振り返って評価しています…" />
        </Card>
      )}
      {done && evaluation && <EvaluationView ev={evaluation} />}
    </div>
  );
}

function EvaluationView({ ev }) {
  return (
    <Card title="評価レポート" icon="chart" className="evaluation">
      <div className="eval-top">
        <div className="score-big">
          {ev.score}
          <small>点</small>
        </div>
        <div className={`grade grade-${ev.passLikelihood}`}>
          <small>通過可能性</small>
          {ev.passLikelihood}
        </div>
        <div className="score-bars grow">
          {Object.entries(AXIS_LABELS).map(([k, label]) => (
            <div key={k} className="score-bar-row">
              <span>{label}</span>
              <span className="score-track">
                <span style={{ width: `${((ev.axes[k] || 0) / 5) * 100}%` }} />
              </span>
              <strong>{ev.axes[k]}</strong>
            </div>
          ))}
        </div>
      </div>
      <p>{ev.summary}</p>
      <div className="grid-2 align-start">
        <div>
          <h4 className="text-good">良かった点</h4>
          <ul>
            {ev.good.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-warn">改善点</h4>
          <ul>
            {ev.improve.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
      </div>
      <h4>質問ごとのフィードバック</h4>
      <div className="stack-sm">
        {ev.perQuestion.map((q, i) => (
          <details key={i} className="qa-detail">
            <summary>
              <span className="q-num">Q{i + 1}</span>
              {q.question}
            </summary>
            <p>{q.comment}</p>
            <p className="better">
              <strong>より良い回答の方向性：</strong>
              {q.betterAnswer}
            </p>
          </details>
        ))}
      </div>
      <h4>次回までにやること</h4>
      <ul className="check-list">
        {ev.nextActions.map((a, i) => (
          <li key={i}>
            <Icon name="target" size={15} />
            {a}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ── 質問バンク ─────────────────────────────────────────────
function QuestionBank({ onPractice }) {
  const { interviewLogs } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const practiced = useMemo(() => {
    const m = {};
    for (const l of interviewLogs) if (l.mode === "qa") m[l.question] = (m[l.question] || 0) + 1;
    return m;
  }, [interviewLogs]);
  const list = QUESTION_BANK.filter(
    (x) => (cat === "all" || x.category === cat) && (!q || `${x.q}${x.intent}${x.tips}`.includes(q))
  );
  const doneCount = QUESTION_BANK.filter((x) => practiced[x.q]).length;

  return (
    <>
      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="質問を検索" />
        </div>
        <span className="muted small">
          練習済み {doneCount} / {QUESTION_BANK.length} 問
        </span>
      </div>
      <div className="chips">
        <button type="button" className={`chip ${cat === "all" ? "active" : ""}`} onClick={() => setCat("all")}>
          すべて
        </button>
        {QUESTION_CATEGORIES.map((c) => (
          <button type="button" key={c} className={`chip ${cat === c ? "active" : ""}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="stack-sm">
        {list.map((x) => (
          <details key={x.q} className="qa-detail">
            <summary>
              <Badge color="#6366f1">{x.category}</Badge>
              <span className="grow">{x.q}</span>
              {practiced[x.q] && <span className="done-mark">練習 {practiced[x.q]}回</span>}
            </summary>
            <p>
              <strong>面接官の意図：</strong>
              {x.intent}
            </p>
            <p>
              <strong>回答のコツ：</strong>
              {x.tips}
            </p>
            <Button size="sm" variant="primary" icon="play" onClick={() => onPractice(x)}>
              この質問で練習
            </Button>
          </details>
        ))}
      </div>
    </>
  );
}

// ── 履歴 ───────────────────────────────────────────────────
function History() {
  const { interviewLogs, logsApi, companies } = useStore();
  const stats = useMemo(() => {
    const days = new Set(interviewLogs.map((l) => (l.createdAt || "").slice(0, 10)));
    let streak = 0;
    const d = new Date();
    for (;;) {
      const key = d.toISOString().slice(0, 10);
      if (days.has(key)) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else break;
    }
    const scored = interviewLogs.filter((l) => l.evaluation?.score);
    return {
      total: interviewLogs.length,
      qa: interviewLogs.filter((l) => l.mode === "qa").length,
      mock: interviewLogs.filter((l) => l.mode === "mock").length,
      avg: scored.length ? Math.round(scored.reduce((s, l) => s + l.evaluation.score, 0) / scored.length) : null,
      streak,
    };
  }, [interviewLogs]);

  if (interviewLogs.length === 0) {
    return <Empty icon="history" title="まだ練習記録がありません">一問一答やAI模擬面接の結果がここに記録されます。</Empty>;
  }

  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat-label">練習回数</span>
          <span className="stat-value">
            {stats.total}
            <small>回</small>
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">一問一答 / 模擬面接</span>
          <span className="stat-value">
            {stats.qa}
            <small> / </small>
            {stats.mock}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">模擬面接の平均点</span>
          <span className="stat-value">
            {stats.avg ?? "-"}
            <small>点</small>
          </span>
        </div>
        <div className="stat stat-accent">
          <span className="stat-label">連続練習日数</span>
          <span className="stat-value">
            {stats.streak}
            <small>日</small>
          </span>
        </div>
      </div>
      <div className="stack-sm">
        {interviewLogs.map((l) => (
          <details key={l.id} className="qa-detail">
            <summary>
              <Badge color={l.mode === "mock" ? "#ec4899" : "#6366f1"}>{l.mode === "mock" ? "模擬面接" : "一問一答"}</Badge>
              <span className="grow">{l.question}</span>
              {l.mode === "mock" && l.evaluation && <strong>{l.evaluation.score}点</strong>}
              {l.mode === "qa" && l.selfScore > 0 && <Stars value={l.selfScore} size={12} />}
              <span className="muted small nowrap">{fmtDateTime(l.createdAt)}</span>
            </summary>
            {l.companyId && <p className="muted small">企業：{companyName(companies, l.companyId)}</p>}
            {l.mode === "qa" && (
              <>
                <p className="muted small">回答時間 {fmtDuration(l.durationSec || 0)}</p>
                {l.answer && <p className="preview-text">{l.answer}</p>}
                {l.checks?.length > 0 && <p className="small">✓ {l.checks.join(" / ")}</p>}
                {l.feedback && <FeedbackView fb={l.feedback} />}
              </>
            )}
            {l.mode === "mock" && (
              <>
                {l.evaluation && <Markdown text={`**総評**：${l.evaluation.summary}`} />}
                <div className="transcript">
                  {(l.transcript || []).map((m, i) => (
                    <p key={i}>
                      <strong>{m.role === "assistant" ? "面接官" : "あなた"}：</strong>
                      {m.content}
                    </p>
                  ))}
                </div>
                {l.evaluation && <EvaluationView ev={l.evaluation} />}
              </>
            )}
            <Button
              size="sm"
              variant="danger-ghost"
              icon="trash"
              onClick={() => confirmAction("この記録を削除しますか？") && logsApi.remove(l.id)}
            >
              削除
            </Button>
          </details>
        ))}
      </div>
    </>
  );
}
