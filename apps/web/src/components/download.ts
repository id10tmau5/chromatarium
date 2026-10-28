// =============================================================================
// Name:             download.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Saves generated text (exports, settings files) as a
//                   download, entirely in the browser. Nothing is uploaded.
// Requirements:     A browser with Blob and URL.createObjectURL
// Associated Files: OutputPanel.tsx, ../tools/settings/SettingsEditor.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** MIME types for the formats the app writes. */
const TYPES: Readonly<Record<string, string>> = {
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  json: 'application/json;charset=utf-8',
};

/** Keeps a file name to safe characters (no paths, no control characters). */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(0, 80);
  return cleaned || 'chromatarium';
}

/** Offers `text` as a file named `fileName`. Returns false if the browser refused. */
export function downloadText(fileName: string, text: string): boolean {
  try {
    const extension = fileName.split('.').pop() ?? 'txt';
    const blob = new Blob([text], { type: TYPES[extension] ?? 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeFileName(fileName);
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
    // Give the browser a moment to start the download before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}
