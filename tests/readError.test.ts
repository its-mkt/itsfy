import { describe, expect, it } from 'vitest';
import { readPsd, writePsd } from 'ag-psd';
import { psdErrorHelp } from '../src/lib/psd/readError';

describe('psdErrorHelp', () => {
  it('스마트 오브젝트는 레이어 이름과 래스터화를 안내한다', () => {
    const h = psdErrorHelp('x', { key: 'SoLd', layer: '제품컷', top: 999 });
    expect(h.cause).toContain('「제품컷」');
    expect(h.steps.join()).toContain('레이어 래스터화');
  });
  it('글자 레이어는 래스터화를 권하지 않는다', () => {
    expect(psdErrorHelp('x', { key: 'TySh', layer: '제목' }).steps.join()).not.toContain('래스터화');
  });
  it('메모리 부족은 읽던 레이어 탓으로 돌리지 않는다', () => {
    expect(psdErrorHelp('Exceeded memory limit', { key: 'SoLd', layer: 'a' }).cause).toContain('메모리');
  });
  it('PSD 가 아닌 파일·잘린 파일은 ag-psd 의 실제 오류로 구분한다', () => {
    const msg = (b: Uint8Array) => {
      try {
        readPsd(b, { useImageData: true });
      } catch (e) {
        return (e as Error).message;
      }
      return '';
    };
    expect(psdErrorHelp(msg(new Uint8Array(200).fill(0x41))).cause).toContain('PSD 형식의 파일이 아닙니다');
    const ok = new Uint8Array(writePsd({ width: 20, height: 20, children: [{ name: 'a', imageData: { width: 20, height: 20, data: new Uint8ClampedArray(1600).fill(9) } }] }));
    expect(psdErrorHelp(msg(ok.slice(0, 120))).cause).toContain('손상');
  });
});
