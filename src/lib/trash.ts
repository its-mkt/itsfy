// 휴지통 30일 자동 영구 삭제 (2026-12-30 사용자) — 이미지 서버에 올린 이미지도 함께 지운다.
// 되돌릴 수 없는 삭제라 조금이라도 확인이 안 되면 지우지 않고 남겨 두었다가 다음에 열 때 다시 한다. 판단만 하는 부분은 tests/trash.test.ts
import { imageBaseUrl } from '../../shared/types';
import { uploadDelete, uploadTargetFor } from './api';
import { planDelete } from './imageDelete';
import { expiredTrash, fullJob, jobsInFolder, purgeTrashed, stillExpired, type Job } from './jobs';
import { daysLeft } from './trashDays';

/** 한 번에 보낼 수 있는 파일 수 (core/upload.ts deleteFiles 상한) */
const CHUNK = 300;

/** 바깥 동작 (테스트에서 가짜로 바꿔 끼운다) */
export interface TrashDeps {
  expired: () => Promise<Job[]>;
  full: (j: Job) => Promise<Job>;
  /** 같은 폴더를 쓰는 다른 작업 — 아직 복원할 수 있는 휴지통 작업 포함 */
  others: (slug: string, exceptId: string) => Promise<{ jobs: Job[]; scope: 'account' | 'browser' }>;
  stillExpired: (id: string) => Promise<boolean>;
  del: typeof uploadDelete;
  purge: (id: string) => Promise<void>;
}
const DEPS: TrashDeps = { expired: expiredTrash, full: fullJob, others: (s, id) => jobsInFolder(s, id, true), stillExpired, del: uploadDelete, purge: purgeTrashed };

/** 작업이 올린 이미지를 지운다. 하나라도 남으면 던진다 (작업 기록을 남겨 다음에 다시 지우게) */
async function deleteImages(j: Job, deps: TrashDeps) {
  if (!j.uploadedAt) return; // 올린 적 없음 — 같은 폴더에 다른 방법으로 올린 파일을 건드리지 않는다
  if (!j.meta || !j.html) throw new Error('저장된 HTML 이 없어 올린 이미지를 알 수 없습니다');
  const base = imageBaseUrl(j.meta);
  if (j.baseUrl && j.baseUrl.replace(/\/+$/, '') !== base) throw new Error('예전 주소 규칙으로 올린 이미지입니다');
  const { jobs, scope } = await deps.others(j.meta.slug, j.id);
  if (scope !== 'account') throw new Error('계정의 작업을 확인할 수 없습니다');
  // 다른 작업이 쓰는 파일은 남긴다. 휴지통에 있어도 아직 30일이 안 됐으면 복원할 수 있으므로 쓰는 것으로 본다
  const { del } = planDelete(j.html, base, jobs.map((o) => ({ name: o.id, html: o.html })));
  if (!(await deps.stillExpired(j.id))) throw new Error('그 사이 복원한 작업입니다');
  for (let at = 0; at < del.length; at += CHUNK) {
    let files = del.slice(at, at + CHUNK);
    while (files.length) {
      const out = await deps.del(uploadTargetFor(j.meta), files);
      if (out.failed.length) throw new Error(`이미지 ${out.failed.length}장을 지우지 못했습니다 (${out.failed[0].error})`);
      if (out.left.length >= files.length) throw new Error('이미지를 서버 시간 안에 지우지 못했습니다');
      files = out.left;
    }
  }
}

/** 30일 지난 휴지통 작업을 이미지와 함께 영구 삭제. canImages = 이미지 서버 연결 있음 (없으면 올린 작업은 남겨 둔다). 지운 개수를 돌려준다 */
export async function purgeExpired(canImages: boolean, deps: TrashDeps = DEPS): Promise<number> {
  let n = 0;
  for (const lite of await deps.expired()) {
    if (daysLeft(lite.deletedAt) > 0) continue;
    try {
      const j = await deps.full(lite);
      if (j.uploadedAt && !canImages) continue;
      await deleteImages(j, deps);
      await deps.purge(j.id);
      n++;
    } catch (e) {
      console.warn(`[trash] 자동 삭제를 미룸 — ${lite.settings?.productName || lite.fileName}`, e);
    }
  }
  return n;
}
