import { useCallback, useEffect, useRef, useState } from "react";

const Recognition =
  typeof window !== "undefined" &&
  (window.SpeechRecognition || window.webkitSpeechRecognition);

export const speechInputSupported = Boolean(Recognition);
export const speechOutputSupported =
  typeof window !== "undefined" && "speechSynthesis" in window;

/** 質問文を読み上げる（面接官の声） */
export function speak(text, rate = 1.05) {
  if (!speechOutputSupported || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  u.rate = rate;
  const ja = window.speechSynthesis.getVoices().find((v) => v.lang?.startsWith("ja"));
  if (ja) u.voice = ja;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (speechOutputSupported) window.speechSynthesis.cancel();
}

/**
 * 音声入力フック。確定したテキストは onFinal で受け取り、
 * 認識途中のテキストは interim で表示できる。
 */
export function useSpeechInput(onFinal) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recRef = useRef(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    if (!Recognition) {
      setError("このブラウザは音声入力に対応していません（Chrome / Edge / Safari 推奨）");
      return;
    }
    setError("");
    const rec = new Recognition();
    rec.lang = "ja-JP";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let tmp = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) onFinalRef.current?.(r[0].transcript);
        else tmp += r[0].transcript;
      }
      setInterim(tmp);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") setError("マイクの使用が許可されていません。");
      else if (e.error !== "no-speech" && e.error !== "aborted") setError(`音声入力エラー: ${e.error}`);
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { listening, interim, error, start, stop, supported: speechInputSupported };
}
