// =============================================================================
// Name:             recorder.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The demo recorder: records the 3D view (no permission
//                   needed) or the whole tab (the browser asks first) to a
//                   video file, using the best format the browser supports
//                   (WebM with VP9 or VP8, or MP4 on Safari). Everything
//                   stays on the device.
// Requirements:     A browser with MediaRecorder; canvas.captureStream for
//                   the 3D view; getDisplayMedia for the whole tab
// Associated Files: DemoView.tsx, ../../components/download.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** Formats to try, best first. */
export const MIME_PREFERENCES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'] as const;

/** The first format the browser can record, or null when it can't record. */
export function chooseMimeType(isSupported: (type: string) => boolean): string | null {
  return MIME_PREFERENCES.find((type) => {
    try {
      return isSupported(type);
    } catch {
      return false;
    }
  }) ?? null;
}

/** File extension for a recording format. */
export function extensionFor(mime: string): 'webm' | 'mp4' {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm';
}

/** A short label for the format, for example "WebM (VP9)". */
export function formatLabel(mime: string): string {
  const codec = /codecs=([a-z0-9]+)/i.exec(mime)?.[1]?.toUpperCase();
  const container = extensionFor(mime) === 'mp4' ? 'MP4' : 'WebM';
  return codec ? `${container} (${codec === 'AVC1' ? 'H.264' : codec})` : container;
}

/** The recording format this browser supports, or null. */
export function supportedMime(): string | null {
  return typeof MediaRecorder === 'undefined' ? null : chooseMimeType((type) => MediaRecorder.isTypeSupported(type));
}

/** A recording in progress. */
export interface Recording {
  readonly mime: string;
  /** Stops and resolves with the video. */
  stop(): Promise<Blob>;
}

/** Records a stream. Stopping also ends the stream's tracks. */
export function startRecording(stream: MediaStream, mime: string): Recording {
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  });
  recorder.start(1000);
  let stopped: Promise<Blob> | null = null;
  return {
    mime,
    stop: () => {
      stopped ??= new Promise<Blob>((resolve, reject) => {
        recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: mime })), { once: true });
        recorder.addEventListener('error', () => reject(new Error('the recorder stopped with an error')), { once: true });
        if (recorder.state === 'inactive') {
          resolve(new Blob(chunks, { type: mime }));
        } else {
          recorder.stop();
        }
        for (const track of stream.getTracks()) {
          track.stop();
        }
      });
      return stopped;
    },
  };
}

/** A live stream of a canvas, or null where the browser can't capture one. */
export function canvasStream(canvas: HTMLCanvasElement, fps = 60): MediaStream | null {
  return typeof canvas.captureStream === 'function' ? canvas.captureStream(fps) : null;
}

/** Asks to capture this tab (the browser shows its own prompt). */
export function tabStream(): Promise<MediaStream> {
  const options: DisplayMediaStreamOptions & { preferCurrentTab?: boolean; selfBrowserSurface?: string } = {
    video: { frameRate: 60, displaySurface: 'browser' },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  };
  return navigator.mediaDevices.getDisplayMedia(options);
}

/** File name for a demo recording, for example chromatarium-demo-seed-1.webm. */
export function recordingName(seed: number, mime: string): string {
  return `chromatarium-demo-seed-${String(seed)}.${extensionFor(mime)}`;
}
