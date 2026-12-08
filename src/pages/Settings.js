import { useRef, useState } from "react";
import { useStore } from "../lib/store";
import { MODELS, friendlyError, hasApiKey, streamText } from "../lib/ai";
import { buildSampleData } from "../lib/data";
import { clearAll, downloadFile, exportAll, importAll } from "../lib/storage";
import { speak, speechInputSupported, speechOutputSupported } from "../lib/speech";
import { todayStr } from "../lib/date";
import { Button, Card, Field, Input, PageHeader, Select, confirmAction } from "../components/ui";

export default function Settings() {
  const { settings, updateSettings, replaceAll } = useStore();
  const [show, setShow] = useState(false);
  const [test, setTest] = useState({ state: "", msg: "" });
  const fileRef = useRef(null);
  const [msg, setMsg] = useState("");

  const testKey = async () => {
    setTest({ state: "loading", msg: "接続を確認しています…" });
    try {
      const out = await streamText({
        settings,
        effort: "low",
        maxTokens: 200,
        system: "短く答えてください。",
        messages: [{ role: "user", content: "「接続OK」とだけ返してください。" }],
      });
      setTest({ state: "ok", msg: `接続できました：${out.trim().slice(0, 30)}` });
    } catch (e) {
      setTest({ state: "error", msg: friendlyError(e) });
    }
  };

  const onImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      importAll(JSON.parse(await file.text()));
      setMsg("バックアップを読み込みました。ページを再読み込みします…");
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      setMsg(`読み込みに失敗しました：${err.message}`);
    }
    e.target.value = "";
  };

  return (
    <div className="page">
      <PageHeader title="設定" />
      <div className="grid-2 align-start">
        <Card title="AI（Claude）の設定" icon="sparkles">
          <p className="muted small">
            企業リサーチ、志望動機の文章化・添削、AI模擬面接などに Anthropic の Claude API を使います。
            APIキーは <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer noopener">Claude Console</a> で発行できます（API利用料は従量課金）。
          </p>
          <Field label="APIキー" hint="キーはこのブラウザの中（localStorage）にだけ保存され、Anthropic のAPI以外には送信されません。共用PCでは入力しないでください。">
            <div className="row gap-sm">
              <Input
                type={show ? "text" : "password"}
                value={settings.apiKey}
                onChange={(e) => {
                  updateSettings({ apiKey: e.target.value });
                  setTest({ state: "", msg: "" });
                }}
                placeholder="sk-ant-..."
                autoComplete="off"
                spellCheck={false}
              />
              <Button size="sm" variant="ghost" onClick={() => setShow((v) => !v)}>
                {show ? "隠す" : "表示"}
              </Button>
            </div>
          </Field>
          <div className="row gap wrap">
            <Button icon="check" disabled={!hasApiKey(settings) || test.state === "loading"} onClick={testKey}>
              接続テスト
            </Button>
            {hasApiKey(settings) && (
              <Button variant="danger-ghost" onClick={() => updateSettings({ apiKey: "" })}>
                キーを削除
              </Button>
            )}
          </div>
          {test.msg && <p className={`small ${test.state === "error" ? "error-text" : test.state === "ok" ? "text-good" : "muted"}`}>{test.msg}</p>}
          <Field label="モデル">
            <Select
              value={settings.model}
              onChange={(e) => updateSettings({ model: e.target.value })}
              options={MODELS.map((m) => ({ value: m.id, label: m.label }))}
            />
          </Field>
          <Field label="考える深さ（effort）" hint="高いほど丁寧ですが、時間と料金がかかります。各機能に合わせて自動調整される場面もあります。">
            <Select
              value={settings.effort}
              onChange={(e) => updateSettings({ effort: e.target.value })}
              options={[
                { value: "low", label: "低（速い）" },
                { value: "medium", label: "中（おすすめ）" },
                { value: "high", label: "高（じっくり）" },
              ]}
            />
          </Field>
          <label className="toggle">
            <input type="checkbox" checked={settings.webSearch} onChange={(e) => updateSettings({ webSearch: e.target.checked })} />
            <span>企業リサーチでWeb検索を使う（最新情報・出典付き。検索ごとに追加料金）</span>
          </label>
        </Card>

        <div className="stack">
          <Card title="音声" icon="volume">
            <p className="small">
              音声入力：{speechInputSupported ? "✅ 利用できます" : "⚠️ このブラウザは非対応（Chrome / Edge / Safari 推奨）"}
              <br />
              読み上げ：{speechOutputSupported ? "✅ 利用できます" : "⚠️ このブラウザは非対応"}
            </p>
            {speechOutputSupported && (
              <Field label={`読み上げ速度：${settings.speechRate.toFixed(2)}倍`}>
                <div className="row gap">
                  <input
                    type="range"
                    className="range"
                    min={0.7}
                    max={1.5}
                    step={0.05}
                    value={settings.speechRate}
                    onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
                  />
                  <Button size="sm" icon="volume" onClick={() => speak("自己紹介を1分程度でお願いします。", settings.speechRate)}>
                    試聴
                  </Button>
                </div>
              </Field>
            )}
          </Card>

          <Card title="データ管理" icon="download">
            <p className="muted small">
              データはすべてこのブラウザ内に保存されています。機種変更やブラウザのデータ削除に備えて、定期的にバックアップしましょう（APIキーはバックアップに含まれません）。
            </p>
            <div className="row gap wrap">
              <Button
                icon="download"
                onClick={() => downloadFile(`shukatsu-backup-${todayStr()}.json`, JSON.stringify(exportAll(), null, 2))}
              >
                バックアップを保存
              </Button>
              <Button icon="upload" onClick={() => fileRef.current?.click()}>
                バックアップから復元
              </Button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
            </div>
            {msg && <p className="small muted">{msg}</p>}
            <hr />
            <div className="row gap wrap">
              <Button
                icon="sparkles"
                onClick={() => {
                  if (confirmAction("現在のデータをサンプルデータで置き換えますか？（APIキーと設定は残ります）")) {
                    replaceAll(buildSampleData());
                    setMsg("サンプルデータを読み込みました。");
                  }
                }}
              >
                サンプルデータを読み込む
              </Button>
              <Button
                variant="danger-ghost"
                icon="trash"
                onClick={() => {
                  if (confirmAction("すべてのデータ（APIキーを含む）を削除します。元に戻せません。よろしいですか？")) {
                    clearAll();
                    window.location.hash = "";
                    window.location.reload();
                  }
                }}
              >
                すべてのデータを削除
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
