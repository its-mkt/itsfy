// 배포 함수와 같은 처리(Request → Response)를 로컬 express 에 잇는다 (Postfy·Notefy 공용)
import express from 'express';

export function bridge(handle: (req: Request) => Promise<Response>) {
  const r = express.Router();
  r.use(express.raw({ type: 'application/json', limit: '4mb' }), async (req, res) => {
    // 다른 사이트가 이 PC 의 서버를 부르지 못하게 JSON 요청만 (브라우저가 먼저 허락을 묻는 형식이라 막힌다)
    if (req.method === 'POST' && !req.is('application/json')) return void res.status(415).json({ error: 'JSON 요청만 받습니다.' });
    const body = Buffer.isBuffer(req.body) && req.body.length ? new Uint8Array(req.body) : undefined;
    const out = await handle(new Request(`http://localhost${req.originalUrl}`, { method: req.method, headers: { 'content-type': 'application/json' }, body }));
    res.writeHead(out.status, Object.fromEntries([...out.headers].filter(([k]) => !k.startsWith('access-control'))));
    const reader = out.body?.getReader();
    if (!reader) return void res.end();
    res.on('close', () => void reader.cancel().catch(() => {})); // 화면에서 취소하면 Claude 요청도 끊는다
    for (let c = await reader.read(); !c.done; c = await reader.read()) res.write(c.value);
    res.end();
  });
  return r;
}
