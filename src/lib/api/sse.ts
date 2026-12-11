export interface ServerSentEvent {
  event: string;
  data: string;
}

/**
 * Splits a text/event-stream body into events. EventSource cannot send a
 * POST body, so the chat reads the stream from fetch and parses it here.
 * Follows the WHATWG rules that matter for this API: events end at a blank
 * line, several data lines are joined with "\n", comments start with ":".
 */
export async function* readEvents(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<ServerSentEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "message";
  let data: string[] = [];

  const flush = (): ServerSentEvent | null => {
    if (data.length === 0) {
      event = "message";
      return null;
    }
    const out = { event, data: data.join("\n") };
    event = "message";
    data = [];
    return out;
  };

  try {
    while (true) {
      if (signal?.aborted) return;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newline: number;
      while ((newline = buffer.search(/\r\n|\r|\n/)) !== -1) {
        const line = buffer.slice(0, newline);
        const width =
          buffer[newline] === "\r" && buffer[newline + 1] === "\n" ? 2 : 1;
        // A lone "\r" at the very end may be the first half of "\r\n".
        if (buffer[newline] === "\r" && newline + 1 === buffer.length) break;
        buffer = buffer.slice(newline + width);

        if (line === "") {
          const out = flush();
          if (out) yield out;
          continue;
        }
        if (line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        let value = colon === -1 ? "" : line.slice(colon + 1);
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
      }
    }
    buffer += decoder.decode();
    if (buffer) {
      for (const line of buffer.split(/\r\n|\r|\n/)) {
        if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
        else if (line.startsWith("event:")) event = line.slice(6).trimStart();
      }
    }
    const last = flush();
    if (last) yield last;
  } finally {
    reader.releaseLock();
  }
}
