// 글 저장 모으기 — 고칠 때마다 보내지 않고 잠깐 모아 차례로 저장한다. 다른 사람이 먼저 고쳤으면(409) 멈춘다
import type { Post } from '../../../shared/post';
import { isConflict } from './postApi';

export type SaveState = { state: 'saved' | 'waiting' | 'saving' } | { state: 'conflict' | 'error'; message: string };
type Put = (p: Post, base: string) => Promise<Post>;

export class Saver {
  private pending: Post | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private blocked = false;
  private failed = false;
  readonly id: string;
  private base: string;
  private put: Put;
  private on: (s: SaveState) => void;
  private delay: number;

  constructor(id: string, base: string, put: Put, on: (s: SaveState) => void, delay = 800) {
    this.id = id;
    this.base = base;
    this.put = put;
    this.on = on;
    this.delay = delay;
  }

  /** 아직 서버에 없는 고침이 있는지 */
  get dirty() {
    return !!this.pending || !!this.running;
  }
  /** 서버에서 확인한 마지막 시각 */
  get updatedAt() {
    return this.base;
  }
  /** 저장이 아닌 요청(승인)으로 서버 글이 바뀌었을 때 */
  rebase(updatedAt: string) {
    this.base = updatedAt;
  }
  change(p: Post) {
    this.pending = p;
    if (this.blocked) return;
    this.on({ state: 'waiting' });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
  }
  /** 남은 것을 모두 저장한다. 다 저장됐으면 true */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    while (this.running) await this.running;
    if (this.blocked) return false;
    if (!this.pending) return true;
    this.running = this.send().finally(() => (this.running = null));
    await this.running;
    return this.failed ? false : this.flush();
  }
  private async send() {
    const p = this.pending!;
    this.pending = null;
    this.failed = false;
    this.on({ state: 'saving' });
    try {
      this.base = (await this.put(p, this.base)).updatedAt;
      this.on({ state: this.pending ? 'waiting' : 'saved' });
    } catch (e) {
      this.pending ??= p; // 그 사이 더 고쳤으면 그것이 최신
      this.failed = true;
      this.blocked = isConflict(e);
      this.on({ state: this.blocked ? 'conflict' : 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }
}
