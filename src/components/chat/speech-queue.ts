import { silentWav } from "@/lib/voice/wav";

interface Item {
  /** The reply the words belong to. */
  key: string;
  /** The sentence's place in that reply. */
  index: number;
  text: string;
  cancel: AbortController;
  asked: boolean;
  audio: Blob | null;
  /** Milliseconds the speech took to fetch, once it has arrived. */
  fetchMs: number | null;
}

interface Options {
  /** Fetches the speech for one piece of text. */
  fetchSpeech: (text: string, signal: AbortSignal) => Promise<Blob>;
  onSpeaking: (speaking: boolean) => void;
  /** A piece of the reply `key` could not be fetched or played. */
  onFailed: (key: string, error: unknown) => void;
  /** A piece has started to play; `fetchMs` is how long its speech took to fetch. */
  onPlaying?: (key: string, index: number, fetchMs: number | null, text: string) => void;
}

let shared: HTMLAudioElement | null = null;

/** The one audio element replies are played on. A click has to unlock this same element. */
export function speechAudio() {
  return (shared ??= new Audio());
}

/**
 * Plays pieces of speech one after another. The speech for the next piece
 * is fetched while the current one plays, and never further ahead than that,
 * so little is wasted when the customer interrupts.
 */
export class SpeechQueue {
  private items: Item[] = [];
  private element: HTMLAudioElement | null = null;
  private url: string | null = null;
  private playing: Item | null = null;
  private fetching = false;
  private woken = false;
  private held = false;

  constructor(private readonly options: Options) {}

  add(key: string, index: number, text: string) {
    this.items.push({
      key,
      index,
      text,
      cancel: new AbortController(),
      asked: false,
      audio: null,
      fetchMs: null,
    });
    this.pump();
  }

  /** Drops the sentences of reply `key` from `index` on, playing or waiting. */
  dropFrom(key: string, index: number) {
    this.drop((item) => item.key === key && item.index >= index);
  }

  /** Stops at once and forgets everything waiting. */
  clear() {
    this.drop(() => true);
  }

  /**
   * While held, nothing new starts to play; what is waiting is kept and
   * plays once the hold is lifted.
   */
  hold(on: boolean) {
    this.held = on;
    this.pump();
  }

  /**
   * Call from a click or a key press. Some browsers let a page play sound
   * only once it has done so in answer to the customer; a moment of silence
   * here lets the replies that follow be heard.
   */
  wake() {
    if (this.woken || this.playing) return;
    this.woken = true;
    const element = this.audioElement();
    const url = URL.createObjectURL(
      new Blob([silentWav(0.05)], { type: "audio/wav" }),
    );
    element.src = url;
    element
      .play()
      .catch(() => {
        this.woken = false;
      })
      .finally(() => URL.revokeObjectURL(url));
  }

  private audioElement() {
    return (this.element ??= speechAudio());
  }

  private drop(match: (item: Item) => boolean) {
    if (this.playing && match(this.playing)) this.halt();
    for (const item of this.items) if (match(item)) item.cancel.abort();
    this.items = this.items.filter((item) => !match(item));
    this.pump();
  }

  private pump() {
    const head = this.items[0];
    this.options.onSpeaking(Boolean(head) && (Boolean(this.playing) || !this.held));
    if (!head) return;
    if (!this.playing && !this.held && head.audio) this.play(head);
    if (this.fetching) return;
    // The head first; the one after it only once the head has its speech.
    const next = this.items.slice(0, 2).find((item) => !item.asked);
    if (next && (next === head || head.audio)) void this.ask(next);
  }

  private async ask(item: Item) {
    item.asked = true;
    this.fetching = true;
    const askedAt = performance.now();
    try {
      item.audio = await this.options.fetchSpeech(
        item.text,
        item.cancel.signal,
      );
      item.fetchMs = performance.now() - askedAt;
    } catch (error) {
      this.fetching = false;
      if (item.cancel.signal.aborted) this.pump();
      else this.options.onFailed(item.key, error);
      return;
    }
    this.fetching = false;
    this.pump();
  }

  private play(item: Item) {
    if (!item.audio) return;
    const element = this.audioElement();
    this.playing = item;
    this.url = URL.createObjectURL(item.audio);
    element.onended = () => this.finished(item);
    element.onerror = () => this.failed(item, element.error);
    element.src = this.url;
    element
      .play()
      .then(() => {
        if (this.playing === item)
          this.options.onPlaying?.(item.key, item.index, item.fetchMs, item.text);
      })
      .catch((error) => this.failed(item, error));
  }

  private finished(item: Item) {
    // An "ended" left over from an earlier sound is not this one's.
    if (this.playing !== item || !this.element?.ended) return;
    this.halt();
    this.items = this.items.filter((other) => other !== item);
    this.pump();
  }

  private failed(item: Item, error: unknown) {
    if (this.playing !== item) return;
    this.halt();
    this.options.onFailed(item.key, error);
  }

  private halt() {
    this.playing = null;
    const element = this.element;
    if (element) {
      element.onended = null;
      element.onerror = null;
      element.pause();
      element.removeAttribute("src");
      element.load();
    }
    if (this.url) {
      URL.revokeObjectURL(this.url);
      this.url = null;
    }
  }
}
