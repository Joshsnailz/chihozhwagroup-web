/** A WAV file holding `samples` 16-bit mono PCM samples, the samples left at zero. */
function wavFile(samples: number, sampleRate: number) {
  const dataBytes = samples * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // size of the format block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes a second
  view.setUint16(32, 2, true); // bytes a sample
  view.setUint16(34, 16, true); // bits a sample
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  return { bytes, view };
}

/** A WAV file of silence: 16-bit mono PCM. */
export function silentWav(seconds: number, sampleRate = 8000): Uint8Array<ArrayBuffer> {
  return wavFile(Math.max(1, Math.round(seconds * sampleRate)), sampleRate).bytes;
}

/**
 * A WAV file of `audio` (samples between -1 and 1, as the voice activity
 * detector gives them) as 16-bit mono PCM.
 */
export function encodeWav(audio: Float32Array, sampleRate = 16000): Uint8Array<ArrayBuffer> {
  const { bytes, view } = wavFile(Math.max(1, audio.length), sampleRate);
  for (let i = 0; i < audio.length; i++) {
    const sample = Math.max(-1, Math.min(1, audio[i] || 0));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return bytes;
}
