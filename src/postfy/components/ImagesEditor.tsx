import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Field, TextInput, Textarea } from '@its-mkt/its-ui';
import { type Post, type PostImage, productOf } from '../../../shared/post';
import Select from '../../components/Select';
import PhotoUpload, { ROLES, altFor } from './PhotoUpload';

/** 이미지·링크 — 사진을 올리거나 이미 올린 이미지 주소를 넣는다 */
export default function ImagesEditor({ post, disabled, onChange, onImages }: { post: Post; disabled?: boolean; onChange: (p: Partial<Post>) => void; /** 올리는 동안 고친 것을 잃지 않게 늘 최신 목록에 */ onImages: (f: (l: PostImage[]) => PostImage[]) => void }) {
  const [paste, setPaste] = useState('');
  const product = productOf(post.facts);
  const set = (i: number, v: Partial<PostImage>) => onChange({ images: post.images.map((x, n) => (n === i ? { ...x, ...v } : x)) });
  const add = () => {
    const list = [...post.images];
    for (const url of paste.split(/\s+/).filter((u) => /^https?:\/\//.test(u))) {
      const role = list.some((x) => x.role === 'thumb') ? 'photo' : 'thumb';
      list.push({ url, role, alt: altFor(product, role, list) });
    }
    onChange({ images: list });
    setPaste('');
  };
  return (
    <fieldset className="panel pf-images" disabled={disabled}>
      <h2 className="panel__title">링크·이미지 <small>아이티켓 글에 들어갑니다. 이미지 주소에 고객사 이름이 없어야 합니다</small></h2>
      <div className="pf-cols">
        <Field label="제품 보러 가기"><TextInput value={post.links.product} onChange={(e) => onChange({ links: { ...post.links, product: e.target.value.trim() } })} /></Field>
        <Field label="견적문의"><TextInput value={post.links.estimate} onChange={(e) => onChange({ links: { ...post.links, estimate: e.target.value.trim() } })} /></Field>
      </div>
      <PhotoUpload post={post} disabled={disabled} onImages={onImages} />
      {post.images.map((im, i) => (
        <div className="pf-img" key={i}>
          <Select aria-label="쓰임" value={im.role} onChange={(role) => set(i, { role })} options={ROLES} />
          <TextInput aria-label="이미지 주소" value={im.url} onChange={(e) => set(i, { url: e.target.value.trim() })} />
          <TextInput aria-label="이미지 설명" placeholder="설명(alt)" value={im.alt} onChange={(e) => set(i, { alt: e.target.value })} />
          <Button size="sm" iconOnly icon={Trash2} aria-label="이미지 삭제" onClick={() => onChange({ images: post.images.filter((_, n) => n !== i) })} />
        </div>
      ))}
      <Field label="이미 올린 이미지 주소 추가" hint="여러 개를 줄마다 붙여넣으면 첫 번째는 목록 썸네일, 나머지는 현장 사진으로 넣습니다.">
        <Textarea rows={2} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://…" />
      </Field>
      <div className="actions pf-end"><Button icon={Plus} disabled={!/https?:\/\//.test(paste)} onClick={add}>이미지 추가</Button></div>
    </fieldset>
  );
}
