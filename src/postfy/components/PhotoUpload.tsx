import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, Undo2, Upload } from 'lucide-react';
import { Button, Spinner } from '@its-mkt/its-ui';
import { type Post, type PostImage, POST_TYPES, subjectOf } from '../../../shared/post';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import Select from '../../components/Select';
import { CheckField } from '../../components/ui';
import { altFor } from '../lib/post';
import { type Role, type Uploaded, folderUrl, targetOf, undoPhotos, uploadPhotos } from '../lib/photos';

export const ROLES: { value: Role; label: string }[] = [{ value: 'thumb', label: '목록 썸네일' }, { value: 'photo', label: '현장 사진' }, { value: 'product', label: '제품 사진' }];

interface Picked { id: string; file: File; url: string; role: Role }

/** 사진 고르기 → 쓰임·개인정보 확인 → 이미지 서버에 올리기 */
export default function PhotoUpload({ post, disabled, onUploading, onImages }: { post: Post; disabled?: boolean; /** 올리거나 지우는 중 — 다른 도구로 가도 이어서 한다 */ onUploading: (b: boolean) => void; onImages: (f: (l: PostImage[]) => PostImage[]) => void }) {
  const [list, setList] = useState<Picked[]>([]);
  const [safe, setSafe] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [last, setLast] = useState<Uploaded | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const u = urls.current;
    return () => {
      abort.current?.abort();
      u.forEach((x) => URL.revokeObjectURL(x));
    };
  }, []);

  useEffect(() => {
    onUploading(!!busy);
    return () => onUploading(false);
  }, [!!busy, onUploading]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    setError(imgs.length < files.length ? '이미지 파일만 올릴 수 있습니다. JPG·PNG·WEBP 파일을 고르세요.' : '');
    setSafe(false);
    let thumb = [...post.images, ...list].some((x) => x.role === 'thumb');
    const next = imgs.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      const role: Role = thumb && POST_TYPES[post.type].images.includes('photo') ? 'photo' : 'thumb';
      thumb = true;
      return { id: crypto.randomUUID(), file, url, role };
    });
    setList((l) => [...l, ...next]);
  };
  const work = async (f: (signal: AbortSignal) => Promise<void>) => {
    const ac = (abort.current = new AbortController());
    setError('');
    setBusy('준비하는 중');
    try {
      await f(ac.signal);
    } catch (e) {
      if (!ac.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };
  const upload = () =>
    work(async (signal) => {
      const up = await uploadPhotos(targetOf(post), list, setBusy, signal);
      const product = subjectOf(post.facts) || null;
      onImages((l) => up.urls.reduce((a, url, i) => [...a, { url, role: list[i].role, alt: altFor(product, list[i].role, a) }], l));
      setLast(up);
      setList([]);
      setSafe(false);
    });
  const undo = () =>
    work(async () => {
      setBusy('서버에서 지우는 중');
      await undoPhotos(last!);
      onImages((l) => l.filter((x) => !last!.urls.includes(x.url)));
      setLast(null);
    });

  const off = disabled || !!busy;
  return (
    <div className="pf-upload">
      <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="올릴 사진" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <div className="actions">
        <Button icon={ImagePlus} disabled={off} onClick={() => pick.current?.click()}>사진 고르기</Button>
        {last && !list.length && <Button icon={Undo2} disabled={off} onClick={undo}>방금 올린 {last.urls.length}장 서버에서 지우기</Button>}
        {busy && <span className="pf-why" role="status"><Spinner /> {busy}</span>}
      </div>
      {error && <ErrorHelpBox error={error} retry="「사진 올리기」를 다시 누르세요." />}
      {!!list.length && (
        <>
          <ul className="pf-photos">
            {list.map((x) => (
              <li key={x.id}>
                <img src={x.url} alt={`고른 사진 ${x.file.name}`} />
                <Select aria-label={`${x.file.name} 쓰임`} value={x.role} disabled={off} onChange={(role) => setList((l) => l.map((y) => (y.id === x.id ? { ...y, role } : y)))} options={ROLES.filter((r) => POST_TYPES[post.type].images.includes(r.value))} />
                <Button size="sm" iconOnly icon={Trash2} disabled={off} aria-label={`${x.file.name} 빼기`} onClick={() => setList((l) => l.filter((y) => y.id !== x.id))} />
              </li>
            ))}
          </ul>
          <CheckField checked={safe} disabled={off} onChange={setSafe}>사진에 고객사 이름·간판·명찰·얼굴·모니터 내용이 보이지 않습니다</CheckField>
          <p className="pf-why">누구나 볼 수 있는 이미지 서버에 올라갑니다. 촬영 위치 정보와 파일 이름은 빼고 올립니다. 폴더: {folderUrl(post)}</p>
          <div className="actions pf-end"><Button variant="primary" icon={Upload} disabled={off || !safe} onClick={upload}>사진 {list.length}장 올리기</Button></div>
        </>
      )}
    </div>
  );
}
