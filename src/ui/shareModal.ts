import {
  deleteLocalBuild,
  encodeSnapshotToHash,
  listLocalBuilds,
  saveLocalBuild,
  type SavedSandboxRecord,
} from '../lib/storage';
import {
  isSupabaseConfigured,
  listRecentSandboxes,
  saveSandboxToSupabase,
} from '../lib/supabase';
import type { SandboxSnapshot } from '../sim/types';

export interface ShareModalCallbacks {
  getSnapshot: () => SandboxSnapshot;
  onLoadSnapshot: (snapshot: SandboxSnapshot) => void;
  onEasterEgg?: (title: string) => void;
}

export class ShareModal {
  private root: HTMLElement;
  private callbacks: ShareModalCallbacks;
  private isOpen = false;
  private activeTab: 'save' | 'browse' | 'transfer' = 'save';
  private statusMsg = '';
  private shareUrl = '';
  private saving = false;
  private loadingList = false;
  private remoteBuilds: SavedSandboxRecord[] = [];

  constructor(root: HTMLElement, callbacks: ShareModalCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
  }

  public open(): void {
    this.isOpen = true;
    this.statusMsg = '';
    this.shareUrl = '';
    this.render();
    if (this.activeTab === 'browse' && isSupabaseConfigured) {
      void this.fetchRemoteBuilds();
    }
  }

  public close(): void {
    this.isOpen = false;
    this.root.innerHTML = '';
  }

  private async fetchRemoteBuilds(): Promise<void> {
    this.loadingList = true;
    this.render();
    this.remoteBuilds = await listRecentSandboxes(20);
    this.loadingList = false;
    this.render();
  }

  private async handleSave(title: string): Promise<void> {
    const trimmed = title.trim() || 'Untitled Sandbox';
    if (trimmed === '42' || trimmed.toLowerCase() === 'nyan') {
      this.callbacks.onEasterEgg?.(trimmed);
    }

    const snapshot = this.callbacks.getSnapshot();
    snapshot.title = trimmed;

    this.saving = true;
    this.statusMsg = '';
    this.render();

    saveLocalBuild(snapshot.title, snapshot);

    if (isSupabaseConfigured) {
      const res = await saveSandboxToSupabase(snapshot.title, snapshot);
      if ('id' in res) {
        this.shareUrl = `${window.location.origin}/?s=${encodeURIComponent(res.id)}`;
        this.statusMsg = 'Saved to cloud! Share link is ready.';
      } else {
        const hash = encodeSnapshotToHash(snapshot);
        this.shareUrl = `${window.location.origin}/${hash}`;
        this.statusMsg = `Cloud unavailable (${res.error}); generated URL link & saved locally.`;
      }
    } else {
      const hash = encodeSnapshotToHash(snapshot);
      this.shareUrl = `${window.location.origin}/${hash}`;
      this.statusMsg = 'Saved locally & encoded into shareable URL.';
    }

    this.saving = false;
    this.render();
  }

  private renderBuildList(items: SavedSandboxRecord[], isLocal: boolean): string {
    if (items.length === 0) {
      return `<p class="py-6 text-center text-xs text-slate-400">No saved builds yet.</p>`;
    }

    return items
      .map(
        (item) => `
        <div class="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <div class="min-w-0">
            <div class="truncate text-xs font-semibold text-slate-100">${escapeHtml(item.title)}</div>
            <div class="text-[11px] text-slate-400">
              ${item.mode === 'nbody' ? 'Orbit Lab' : 'Pendulum'} • ${new Date(item.created_at).toLocaleDateString()}
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-load-id="${escapeHtml(item.id)}"
              data-source="${isLocal ? 'local' : 'remote'}"
              class="min-h-[36px] rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 transition"
            >
              Load
            </button>
            ${
              isLocal
                ? `
              <button
                type="button"
                data-delete-id="${escapeHtml(item.id)}"
                class="min-h-[36px] rounded-lg border border-white/10 px-2.5 text-xs text-slate-400 hover:text-rose-300 hover:border-rose-400/40 transition"
              >
                ✕
              </button>
            `
                : ''
            }
          </div>
        </div>
      `
      )
      .join('');
  }

  private render(): void {
    if (!this.isOpen) {
      this.root.innerHTML = '';
      return;
    }

    const localBuilds = listLocalBuilds();
    const builds = isSupabaseConfigured ? this.remoteBuilds : localBuilds;
    const exportCode = JSON.stringify(this.callbacks.getSnapshot());

    this.root.innerHTML = `
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
        <div class="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950/95 p-4 shadow-2xl">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-sm font-semibold text-slate-100">Save, Share &amp; Export</h2>
            <button
              type="button"
              data-modal="close"
              class="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:bg-white/10 hover:text-slate-100 transition"
            >
              ✕
            </button>
          </div>

          <div class="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-900 p-1 border border-white/10 text-xs">
            <button type="button" data-tab="save" class="min-h-[36px] rounded-lg font-medium ${this.activeTab === 'save' ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/35' : 'text-slate-400'}">Save &amp; Share</button>
            <button type="button" data-tab="browse" class="min-h-[36px] rounded-lg font-medium ${this.activeTab === 'browse' ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35' : 'text-slate-400'}">${isSupabaseConfigured ? 'Community' : 'Saved'}</button>
            <button type="button" data-tab="transfer" class="min-h-[36px] rounded-lg font-medium ${this.activeTab === 'transfer' ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35' : 'text-slate-400'}">Code / File</button>
          </div>

          ${
            this.activeTab === 'save'
              ? `
            <form data-form="save" class="space-y-3 text-xs">
              <div>
                <label class="mb-1 block text-slate-300">Build Title</label>
                <input
                  type="text"
                  name="title"
                  maxlength="60"
                  placeholder="e.g. Trojan Slingshot Orbit"
                  class="min-h-[42px] w-full rounded-xl border border-white/15 bg-slate-900 px-3 text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>

              <button
                type="submit"
                ${this.saving ? 'disabled' : ''}
                class="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 font-semibold text-white hover:opacity-95 disabled:opacity-50 transition"
              >
                ${this.saving ? 'Saving...' : 'Save &amp; Create Share Link'}
              </button>

              ${
                this.shareUrl
                  ? `
                <div class="space-y-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3">
                  <p class="text-[11px] text-cyan-200">${escapeHtml(this.statusMsg)}</p>
                  <div class="flex gap-1.5">
                    <input type="text" readonly value="${escapeHtml(this.shareUrl)}" class="min-h-[38px] flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 font-mono text-[11px] text-slate-200 outline-none" />
                    <button type="button" data-action="copy-link" class="min-h-[38px] rounded-lg bg-cyan-500 px-3 font-semibold text-slate-950">Copy</button>
                  </div>
                </div>
              `
                  : ''
              }
            </form>
          `
              : this.activeTab === 'browse'
                ? `
            <div class="space-y-2 max-h-[50dvh] overflow-y-auto lab-scroll">
              ${
                this.loadingList
                  ? '<p class="py-6 text-center text-xs text-slate-400">Loading builds...</p>'
                  : this.renderBuildList(builds, !isSupabaseConfigured)
              }
            </div>
          `
                : `
            <div class="space-y-3 text-xs">
              <div>
                <div class="mb-1 flex justify-between text-slate-300">
                  <span>Export JSON Code</span>
                  <button type="button" data-export-file class="text-cyan-300 hover:underline">Download .json file</button>
                </div>
                <textarea readonly rows="3" class="w-full rounded-xl border border-white/15 bg-slate-900 p-2 font-mono text-[10px] text-slate-300 outline-none">${escapeHtml(exportCode)}</textarea>
                <button type="button" data-copy-code class="mt-1.5 min-h-[36px] w-full rounded-lg border border-white/15 bg-white/10 font-medium text-white">Copy JSON Code</button>
              </div>
              <div class="border-t border-white/10 pt-3">
                <div class="mb-1 flex justify-between text-slate-300">
                  <span>Import JSON Code or File</span>
                  <label class="cursor-pointer text-emerald-300 hover:underline">
                    Upload .json
                    <input type="file" accept=".json,application/json" data-import-file class="hidden" />
                  </label>
                </div>
                <textarea data-import-text rows="3" placeholder="Paste exported JSON here..." class="w-full rounded-xl border border-white/15 bg-slate-900 p-2 font-mono text-[10px] text-slate-200 outline-none"></textarea>
                <button type="button" data-import-btn class="mt-1.5 min-h-[38px] w-full rounded-lg bg-emerald-500/25 border border-emerald-400/40 font-semibold text-emerald-200">Load Imported Build</button>
              </div>
            </div>
          `
          }
        </div>
      </div>
    `;

    this.bindEvents(exportCode);
  }

  private bindEvents(exportCode: string): void {
    this.root.querySelector('[data-modal="close"]')?.addEventListener('click', () => this.close());

    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'save' | 'browse' | 'transfer';
        this.activeTab = tab;
        if (tab === 'browse' && isSupabaseConfigured) {
          void this.fetchRemoteBuilds();
        } else {
          this.render();
        }
      });
    });

    const form = this.root.querySelector<HTMLFormElement>('[data-form="save"]');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = form.querySelector<HTMLInputElement>('input[name="title"]');
      void this.handleSave(input?.value ?? '');
    });

    this.root.querySelector('[data-action="copy-link"]')?.addEventListener('click', () => {
      if (!this.shareUrl) return;
      void navigator.clipboard?.writeText(this.shareUrl);
      const btn = this.root.querySelector('[data-action="copy-link"]');
      if (btn) btn.textContent = 'Copied!';
    });

    this.root.querySelector('[data-copy-code]')?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(exportCode);
      const btn = this.root.querySelector('[data-copy-code]');
      if (btn) btn.textContent = 'Copied!';
    });

    this.root.querySelector('[data-export-file]')?.addEventListener('click', () => {
      const blob = new Blob([exportCode], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbit-chaos-build-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    });

    this.root.querySelector('[data-import-btn]')?.addEventListener('click', () => {
      const txt = this.root.querySelector<HTMLTextAreaElement>('[data-import-text]')?.value ?? '';
      try {
        const snap = JSON.parse(txt) as SandboxSnapshot;
        if (snap && snap.version === 1 && snap.config) {
          this.callbacks.onLoadSnapshot(snap);
          this.close();
        }
      } catch {
        // ignore invalid json
      }
    });

    this.root.querySelector<HTMLInputElement>('[data-import-file]')?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      void file.text().then((txt) => {
        try {
          const snap = JSON.parse(txt) as SandboxSnapshot;
          if (snap && snap.version === 1 && snap.config) {
            this.callbacks.onLoadSnapshot(snap);
            this.close();
          }
        } catch {
          // ignore invalid json
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-load-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.loadId;
        const source = btn.dataset.source;
        const list = source === 'remote' ? this.remoteBuilds : listLocalBuilds();
        const found = list.find((item) => String(item.id) === id);
        if (found) {
          this.callbacks.onLoadSnapshot(found.snapshot);
          this.close();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deleteId;
        if (id) {
          deleteLocalBuild(id);
          this.render();
        }
      });
    });
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
