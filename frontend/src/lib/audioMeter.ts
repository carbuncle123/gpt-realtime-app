export type SpeechMeter = {
  stop: () => number;
  getDurationSeconds: () => number;
};

type Options = {
  threshold?: number;
  graceMs?: number;
};

export async function createSpeechMeter(
  stream: MediaStream,
  options: Options = {},
): Promise<SpeechMeter> {
  const audioContext = new AudioContext();
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const threshold = options.threshold ?? 0.04;
  const graceMs = options.graceMs ?? 220;
  const data = new Uint8Array(analyser.fftSize);

  let activeStartMs: number | null = null;
  let lastDetectedMs = 0;
  let totalActiveMs = 0;
  let rafId = 0;
  let stopped = false;

  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let sumSquares = 0;

    for (let i = 0; i < data.length; i += 1) {
      const sample = data[i] / 128 - 1;
      sumSquares += sample * sample;
    }

    const rms = Math.sqrt(sumSquares / data.length);
    const now = performance.now();

    if (rms >= threshold) {
      if (activeStartMs === null) {
        activeStartMs = now;
      }
      lastDetectedMs = now;
    } else if (activeStartMs !== null && now - lastDetectedMs > graceMs) {
      totalActiveMs += now - activeStartMs;
      activeStartMs = null;
    }

    if (!stopped) {
      rafId = requestAnimationFrame(tick);
    }
  };

  rafId = requestAnimationFrame(tick);

  return {
    stop: () => {
      if (stopped) {
        return totalActiveMs / 1000;
      }

      stopped = true;
      cancelAnimationFrame(rafId);

      if (activeStartMs !== null) {
        totalActiveMs += performance.now() - activeStartMs;
      }

      source.disconnect();
      analyser.disconnect();
      void audioContext.close();

      return totalActiveMs / 1000;
    },
    getDurationSeconds: () => {
      const currentMs =
        activeStartMs !== null ? totalActiveMs + (performance.now() - activeStartMs) : totalActiveMs;
      return currentMs / 1000;
    },
  };
}
