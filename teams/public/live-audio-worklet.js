/* Capture mono PCM at 16kHz; output silence to avoid microphone feedback. */
class CompassLiveCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.chunk = new Float32Array(320);
    this.index = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this.sum += input[i];
      this.count++;
      this.phase += 16000;
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.chunk[this.index++] = this.sum / this.count;
        this.sum = 0;
        this.count = 0;
        if (this.index === this.chunk.length) {
          this.port.postMessage(this.chunk, [this.chunk.buffer]);
          this.chunk = new Float32Array(320);
          this.index = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("compass-live-capture", CompassLiveCapture);
