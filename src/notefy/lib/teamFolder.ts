// 워드 파일을 팀 폴더에 저장 — OneDrive 로 동기화한 SharePoint 폴더를 이용자가 한 번 고르고, 버튼을 누를 때만 그 폴더에 쓴다.
// SharePoint 에 올리는 일은 OneDrive 가 한다 (올라갔는지는 여기서 알 수 없다). 폴더 주소는 코드에 적지 않는다 — 공개 저장소
import { allowDir, loadDir, pickDir, saveDir } from '../../lib/sharedFolder';

/** 회의 보고서는 회의마다 폴더가 달라 종류별로 따로 기억한다 */
const keyOf = (place: string) => `notefy-team${place && `-${place}`}`;
export const teamFolderName = async (place = '') => (await loadDir(keyOf(place)))?.name ?? null;

/** 새 폴더 고르기. 버튼을 누른 직후에만 된다 */
export async function pickTeamFolder(place = ''): Promise<FileSystemDirectoryHandle> {
  const h = await pickDir(keyOf(place));
  await saveDir(keyOf(place), h);
  return h;
}

const missing = (e: unknown) => (e as Error).name === 'NotFoundError';
/** 덮어쓰지 않게 — 같은 이름이 있으면 「이름 (2).docx」 */
async function freeName(dir: FileSystemDirectoryHandle, base: string, ext: string): Promise<string> {
  for (let n = 1; n < 100; n++) {
    const name = `${base}${n > 1 ? ` (${n})` : ''}.${ext}`;
    try {
      await dir.getFileHandle(name);
    } catch (e) {
      if (missing(e)) return name;
      if ((e as Error).name !== 'TypeMismatchError') throw e; // 같은 이름의 폴더가 있으면 다음 번호로
    }
  }
  throw new Error('같은 이름의 파일이 너무 많습니다. 문서 제목을 바꾸세요.');
}

export async function writeNew(dir: FileSystemDirectoryHandle, base: string, blob: Blob, ext = 'docx'): Promise<string> {
  const name = await freeName(dir, base, ext);
  const file = await dir.getFileHandle(name, { create: true });
  try {
    const w = await file.createWritable();
    await w.write(blob);
    await w.close();
  } catch (e) {
    await dir.removeEntry(name).catch(() => {}); // 방금 만든 빈 파일이 팀 폴더에 남지 않게
    throw e;
  }
  return name;
}

/** 버튼을 누른 직후에 부른다. 기억한 폴더가 없으면 고르기 창을 띄운다 */
export async function saveToTeam(base: string, make: () => Promise<Blob>, place = '', ext = 'docx'): Promise<{ name: string; folder: string }> {
  const known = await loadDir(keyOf(place));
  if (known) await allowDir(known, '팀 폴더 수정을 허용하지 않아 저장하지 않았습니다. 다시 누르고 「허용」을 고르세요.');
  const dir = known ?? (await pickTeamFolder(place));
  try {
    return { name: await writeNew(dir, base, await make(), ext), folder: dir.name };
  } catch (e) {
    if (missing(e)) throw new Error(`「${dir.name}」 폴더를 찾지 못했습니다. 「폴더 바꾸기」를 눌러 다시 고르세요.`);
    throw e;
  }
}
