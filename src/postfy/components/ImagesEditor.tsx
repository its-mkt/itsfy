import { Field, TextInput } from '@its-mkt/its-ui';
import { type Post, type PostImage, POST_TYPES, subjectOf } from '../../../shared/post';
import { Fold } from '../../components/ui';
import ImageFields from './ImageFields';
import PhotoUpload, { ROLES } from './PhotoUpload';

/** 사진·링크 — 이미지 서버 경로를 넣거나 PC 에서 바로 올린다 */
export default function ImagesEditor({ post, disabled, onUploading, onChange, onImages }: { post: Post; disabled?: boolean; onUploading: (b: boolean) => void; onChange: (p: Partial<Post>) => void; /** 올리는 동안 고친 것을 잃지 않게 늘 최신 목록에 */ onImages: (f: (l: PostImage[]) => PostImage[]) => void }) {
  const name = (im: PostImage, i: number) => {
    const label = ROLES.find((r) => r.value === im.role)!.label;
    return im.role === 'photo' ? `${label} ${post.images.slice(0, i + 1).filter((x) => x.role === 'photo').length}` : label;
  };
  const setAlt = (i: number, alt: string) => onChange({ images: post.images.map((x, n) => (n === i ? { ...x, alt } : x)) });
  const def = POST_TYPES[post.type];
  const pics = def.images.length > 0;
  return (
    <fieldset className="panel" disabled={disabled}>
      <h2 className="panel__title">{pics ? '사진·링크' : '링크'} <small>{pics ? '알드라이브 경로를 그대로 붙여넣으면 아이티켓 글에 들어갑니다' : '글에 걸 주소를 넣습니다. 사진은 블로그 편집기에서 [이미지: …] 자리에 넣으세요'}</small></h2>
      <ImageFields def={def} value={post} product={subjectOf(post.facts) || null} onChange={onChange} />
      {pics && <Fold summary="PC에서 사진 올리기 (알드라이브 없이)" className="fold"><PhotoUpload post={post} disabled={disabled} onUploading={onUploading} onImages={onImages} /></Fold>}
      {post.images.length > 0 && (
        <Fold summary="사진 설명(alt) 고치기" className="fold">
          <div className="pf-cols">
            {post.images.map((im, i) => (
              <Field key={`${im.role}|${im.url}`} label={name(im, i)}>
                <TextInput value={im.alt} onChange={(e) => setAlt(i, e.target.value)} />
              </Field>
            ))}
          </div>
        </Fold>
      )}
    </fieldset>
  );
}
