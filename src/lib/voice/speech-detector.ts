// Voice activity detection for the spoken conversation.
//
// The chat talks to a small interface, not to the detector library, so the
// tests can put a stand-in in its place: a headless browser has no voice to
// hear. The real detector is Silero VAD (v5) run in the browser by
// @ricky0123/vad-web on onnxruntime-web. Its model, audio worklet and
// WebAssembly files are served by this app from /vad/ (copied there by
// scripts/copy-vad-assets.mjs), so nothing is fetched from another site.

/** What the detector reports. */
export interface SpeechEvents {
  /** Someone has started speaking (past the shortest length counted as speech). */
  onSpeechStart: () => void;
  /** They have stopped: the utterance, 16 kHz mono, samples between -1 and 1. */
  onSpeechEnd: (audio: Float32Array) => void;
}

/** A detector that is listening. `close` lets the microphone go and frees the model. */
export interface SpeechDetector {
  close: () => Promise<void>;
  /**
   * While a reply is playing, ask for stronger evidence before calling
   * something speech (see STRICT below), so that Izwi's own voice coming back
   * through the microphone is less likely to be taken for the customer's.
   */
  setStrict?: (strict: boolean) => void;
}

/** Opens the microphone and starts listening. Rejects as getUserMedia does. */
export type SpeechDetectorFactory = (events: SpeechEvents) => Promise<SpeechDetector>;

/** The sample rate of the audio handed to `onSpeechEnd`. */
export const DETECTOR_SAMPLE_RATE = 16000;

/**
 * How long a pause the detector waits for before it says the speech has
 * ended. The time to first audio is counted from that moment, so it does
 * not include this wait.
 */
export const END_OF_SPEECH_PAUSE_MS = 700;

/** What counts as speech normally, and while a reply is playing. */
const NORMAL = { positiveSpeechThreshold: 0.5, negativeSpeechThreshold: 0.35, minSpeechMs: 300 };
const STRICT = { positiveSpeechThreshold: 0.8, negativeSpeechThreshold: 0.6, minSpeechMs: 600 };

/** Where the detector's files are served from, on this app's own origin. */
const ASSETS = "/vad/";

const microphoneConstraints: MediaStreamConstraints = {
  audio: {
    channelCount: 1,
    // Keeps the reply being read aloud from being heard as the customer.
    echoCancellation: true,
    autoGainControl: true,
    noiseSuppression: true,
  },
};

/** Silero VAD on the microphone. The library is loaded only when this is first called. */
const micDetector: SpeechDetectorFactory = async (events) => {
  const { MicVAD } = await import("@ricky0123/vad-web");
  let stream: MediaStream | null = null;
  const open = async () => (stream = await navigator.mediaDevices.getUserMedia(microphoneConstraints));
  // Our own, so that it can be closed whatever state the detector is left in.
  const audioContext = new AudioContext();
  const vad = await MicVAD.new({
    audioContext,
    model: "v5",
    baseAssetPath: ASSETS,
    onnxWASMBasePath: ASSETS,
    startOnLoad: false,
    // Silero's own suggested thresholds; the library's defaults are lower.
    ...NORMAL,
    redemptionMs: END_OF_SPEECH_PAUSE_MS,
    getStream: open,
    resumeStream: open,
    pauseStream: async (s) => s.getTracks().forEach((track) => track.stop()),
    ortConfig: (ort) => {
      ort.env.logLevel = "error";
      // The page is not cross-origin isolated, so threads are not available.
      ort.env.wasm.numThreads = 1;
    },
    // A real start, not a short noise: used for barge-in.
    onSpeechRealStart: () => events.onSpeechStart(),
    onSpeechEnd: (audio) => events.onSpeechEnd(audio),
  }).catch(async (error: unknown) => {
    await audioContext.close();
    throw error;
  });
  const release = () => {
    const s = stream as MediaStream | null;
    s?.getTracks().forEach((track) => track.stop());
  };
  const destroy = async () => {
    release();
    try {
      await vad.destroy();
    } catch {
      // Not fully started: the library's destroy() gives up before it frees
      // the model (0.0.31, pinned), so the model is freed here.
      const { model } = vad as unknown as { model: { release: () => Promise<void> } };
      await model.release().catch(() => {});
    }
    if (audioContext.state !== "closed") await audioContext.close();
  };
  try {
    await vad.start();
  } catch (error) {
    await destroy();
    throw error;
  }
  return {
    close: destroy,
    setStrict: (strict) => vad.setOptions(strict ? STRICT : NORMAL),
  };
};

declare global {
  interface Window {
    /** A stand-in detector, read only in a build with the mock API (tests). */
    __cgSpeechDetector?: SpeechDetectorFactory;
  }
}

/** The detector to use: the real one, or the tests' stand-in in a mock build. */
export function speechDetector(): SpeechDetectorFactory {
  if (process.env.NEXT_PUBLIC_USE_MOCKS === "1" && typeof window !== "undefined") {
    const fake = window.__cgSpeechDetector;
    if (fake) return fake;
  }
  return micDetector;
}

/** True when this browser can run the detector. */
export function canDetectSpeech() {
  return (
    typeof window !== "undefined" &&
    typeof window.AudioContext !== "undefined" &&
    typeof window.WebAssembly !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}
