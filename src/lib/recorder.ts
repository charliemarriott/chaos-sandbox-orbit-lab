export function captureScreenshot(canvas: HTMLCanvasElement): void {
  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `orbit-chaos-lab-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // Ignore tainted canvas errors if any
  }
}

export class CanvasRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  public isRecording = false;

  public start(canvas: HTMLCanvasElement, onStop?: () => void): boolean {
    if (this.isRecording) return false;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      return false;
    }

    try {
      const stream = canvas.captureStream(30);
      const mimeTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const supported = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m));
      this.recorder = supported
        ? new MediaRecorder(stream, { mimeType: supported })
        : new MediaRecorder(stream);

      this.chunks = [];
      this.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.chunks.push(e.data);
        }
      };

      this.recorder.onstop = () => {
        this.isRecording = false;
        if (this.chunks.length > 0) {
          const blob = new Blob(this.chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `orbit-chaos-recording-${Date.now()}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
        onStop?.();
      };

      this.recorder.start(250);
      this.isRecording = true;
      return true;
    } catch {
      this.isRecording = false;
      return false;
    }
  }

  public stop(): void {
    if (this.recorder && this.isRecording) {
      this.recorder.stop();
    }
  }
}
