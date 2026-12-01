export type BrowserPhase = "idle" | "permission" | "starting" | "recording" | "transcribing";
type Result = { text: string; cancelled?: boolean };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
export type RecognitionConstructor = new () => Recognition;
let current: {stop(): void; cancel(): void} | undefined;

export function browserRecognition(): RecognitionConstructor | undefined {
  if (typeof window === "undefined") return;
  const scope = window as unknown as {SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor};
  return scope.SpeechRecognition || scope.webkitSpeechRecognition;
}
export function listenInBrowser(onPhase: (phase: BrowserPhase) => void, Constructor = browserRecognition()): Promise<Result> {
  if (!Constructor) return Promise.reject(new Error("This browser does not offer speech recognition. Open Milo in Chrome or use the Android app for offline voice. You can also type below."));
  if (current) return Promise.reject(new Error("Voice is already running."));
  return new Promise((resolve, reject) => {
    const recognition = new Constructor();
    let text = "", settled = false, timeout: ReturnType<typeof setTimeout>;
    const finish = (result?: Result, error?: Error) => {
      if (settled) return;
      settled = true; clearTimeout(timeout); current = undefined;
      recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
      try { recognition.abort(); } catch { /* Already stopped. */ }
      onPhase("idle");
      if (error) reject(error); else resolve(result || {text});
    };
    const stop = () => {
      if (settled) return;
      onPhase("transcribing"); clearTimeout(timeout);
      timeout = setTimeout(() => finish(undefined, new Error("Speech recognition timed out. Check your connection and try again, or use the Android app for offline voice.")), 15000);
      try { recognition.stop(); } catch { finish(undefined, new Error("The microphone stopped. Please try again.")); }
    };
    current = {stop, cancel: () => finish({text: "", cancelled: true})};
    recognition.lang = "en-US"; recognition.continuous = false; recognition.interimResults = false;
    recognition.onstart = () => {onPhase("recording"); clearTimeout(timeout); timeout = setTimeout(stop, 30000);};
    recognition.onresult = event => {text = Array.from(event.results).map(result => result[0]?.transcript || "").join(" ").trim();};
    recognition.onerror = event => {
      const errors: Record<string, string> = {
        "not-allowed": "Microphone access is blocked. Allow the microphone for this site in your browser settings, then try again.",
        "service-not-allowed": "Speech recognition is disabled in this browser. Use Chrome or the Milo Android app, or type your command.",
        "audio-capture": "No microphone is available. Close other recording apps and check microphone permissions.",
        network: "Browser speech needs a working internet connection. Retry online or use the Milo Android app for offline voice.",
        "no-speech": "No clear speech was heard. Move closer to the microphone and try again.",
      };
      finish(undefined, new Error(errors[event.error] || "Speech recognition stopped. Try again or type your command."));
    };
    recognition.onend = () => text ? finish({text}) : finish(undefined, new Error("No clear speech was heard. Try again or type your command."));
    onPhase("permission");
    timeout = setTimeout(() => finish(undefined, new Error("Microphone did not start. Check this site's microphone permission and try again.")), 30000);
    try { recognition.start(); } catch { finish(undefined, new Error("Could not start speech recognition. Check microphone permission and try again.")); }
  });
}
export function stopBrowserSpeech() { current?.stop(); }
export function cancelBrowserSpeech() { current?.cancel(); }
