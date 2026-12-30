// ag-psd 가 레이어 정보를 읽다 실패했을 때:
//  - 스마트 필터 설정만 못 읽은 것이면 필터를 빼고 계속 읽는다 (필터가 적용된 픽셀이 PSD 에 있고, Pagefy 는 필터 설정을 쓰지 않는다)
//    예: 고급 선명 효과에 어두운/밝은 영역 설정이 없는 PSD → ag-psd 가 "reading 'Amnt'" 로 전체 읽기를 멈춤 (34.4.2 도 같음, 2026-12-30)
//  - 그 밖은 어느 레이어의 무엇이었는지 적어 두고 오류를 그대로 던진다
// 경로는 ag-psd 의 browser·main 진입점과 같은 dist/ 여야 한다 (dist-es/ 를 쓰면 라이브러리가 두 벌로 묶여 감싼 함수가 쓰이지 않음)
// ag-psd 는 오류에 레이어 이름을 남기지 않아서, 정보 종류별 읽기 함수를 감싸 알아낸다. 안내 문구는 readError.ts
import type { Layer } from 'ag-psd';
import { infoHandlersMap } from 'ag-psd/dist/additionalInfo';
import type { PsdErrorWhere } from './readError';

let last: { error: unknown; where: PsdErrorWhere } | null = null;

const tag = (v: DataView, o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

/** 실패한 자리 뒤쪽의 유니코드 이름(luni). 이름이 뒤에 오면 layer.name 은 아직 한글이 깨진 옛 형식이다 */
function nameAfter(v: DataView, from: number): string | undefined {
  let o = from;
  while (o + 12 <= v.byteLength && tag(v, o) === '8BIM') {
    const len = v.getUint32(o + 8);
    if (tag(v, o + 4) === 'luni') {
      const n = Math.min(v.getUint32(o + 12), 255);
      let s = '';
      for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint16(o + 16 + i * 2));
      return s.replace(/\0+$/, '');
    }
    o += 12 + len + (len % 2);
  }
}

const attempt = <T>(f: () => T): T | undefined => {
  try {
    return f();
  } catch {
    return undefined; // 안내를 돕는 정보일 뿐이라 못 얻으면 비운다
  }
};

for (const [key, handler] of Object.entries(infoHandlersMap)) {
  const read = handler.read;
  handler.read = (reader, target, left, psd, res) => {
    const end = reader.offset + left();
    const l = target as Layer;
    const placedBefore = l.placedLayer;
    try {
      return read(reader, target, left, psd, res);
    } catch (error) {
      // placedLayer 가 새로 채워진 뒤의 실패 = 스마트 오브젝트 정보는 다 읽었고 마지막에 읽는 필터 설정만 실패한 것
      if ((key === 'SoLd' || key === 'SoLE') && l.placedLayer && l.placedLayer !== placedBefore) {
        console.info(`[psd] 스마트 필터 설정을 읽지 못해 건너뜀 — ${attempt(() => nameAfter(reader.view, end)) ?? l.name}: ${(error as Error).message}`);
        reader.offset = end;
        return;
      }
      // 문서 전체 정보(target = psd)는 레이어가 아니다. 별칭·재사용으로 안쪽에서 이미 적었으면 그대로 둔다
      if ((target as unknown) !== psd && last?.error !== error) {
        const hasBox = (l.bottom ?? 0) > (l.top ?? 0);
        last = {
          error,
          where: { key, layer: attempt(() => nameAfter(reader.view, end)) ?? l.name ?? '', top: hasBox ? Math.max(0, l.top!) : undefined },
        };
      }
      throw error;
    }
  };
}

/** 이 오류가 레이어 정보를 읽다 난 것이면 그 자리 */
export const whereOf = (error: unknown): PsdErrorWhere | undefined => (last && last.error === error ? last.where : undefined);
