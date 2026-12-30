import { beforeAll, expect, it } from 'vitest';
import { initializeCanvas, readPsd, writePsd, type Layer } from 'ag-psd';
import { infoHandlersMap } from 'ag-psd/dist/additionalInfo';

const pixels = () => ({ width: 10, height: 10, data: new Uint8ClampedArray(400).fill(9) });
const make = (l: Layer) => writePsd({ width: 20, height: 20, children: [{ top: 5, left: 0, imageData: pixels(), ...l }] });
let whereOf: typeof import('../src/lib/psd/readTrace').whereOf;
let failFilter = false;

beforeAll(async () => {
  initializeCanvas(() => ({}) as HTMLCanvasElement, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }) as ImageData);
  // 감싸기 전에 실패하는 읽기 함수로 바꿔 둔다 (ag-psd 가 이 표를 실제로 쓰는지도 함께 확인)
  infoHandlersMap['lyid'].read = () => {
    throw new Error('boom');
  };
  const read = infoHandlersMap['SoLd'].read;
  infoHandlersMap['SoLd'].read = (reader, target, left, psd, res) => {
    if (failFilter) (target as Layer).placedLayer = { ...(target as Layer).placedLayer! }; // 스마트 오브젝트 정보까지 읽고 필터에서 실패
    if (failFilter) throw new Error("Cannot read properties of undefined (reading 'Amnt')");
    return read(reader, target, left, psd, res);
  };
  ({ whereOf } = await import('../src/lib/psd/readTrace'));
});

it('레이어 정보를 읽다 실패하면 레이어의 한글 이름과 정보 종류를 알려 준다', () => {
  let err: unknown;
  try {
    readPsd(make({ name: '제품컷', id: 7 }), { useImageData: true });
  } catch (e) {
    err = e;
  }
  expect(whereOf(err)).toMatchObject({ key: 'lyid', layer: '제품컷', top: 5 });
  expect(whereOf(new Error('다른 오류'))).toBeUndefined();
});

it('스마트 필터 설정만 못 읽으면 건너뛰고 이름·픽셀까지 끝까지 읽는다', () => {
  failFilter = true;
  const transform = [0, 5, 10, 5, 10, 15, 0, 15];
  const psd = readPsd(make({ name: '필터 레이어', placedLayer: { id: '20953ddb-9391-11ec-b4f1-c15674f50bc4', type: 'raster', transform, width: 10, height: 10 } }), { useImageData: true });
  expect(psd.children![0].name).toBe('필터 레이어');
  expect(psd.children![0].placedLayer).toBeTruthy();
  expect(psd.children![0].imageData!.data[0]).toBe(9);
});
