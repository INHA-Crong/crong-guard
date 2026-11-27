// 엔진이 주는 사유 코드를 화면 문구로 바꾼다 (설계서 reasonToText). 서버 warnings는 그대로 보여 준다.
import { CONFIG } from '../config.js';

const TEXT = {
  // 분석
  server_error: '분석 실패, 서버 응답 오류',
  too_long: `본문이 너무 깁니다. ${CONFIG.MAX_BODY_CHARS.toLocaleString()}자 이하로 줄여 주세요.`,
  empty_body: '분석할 내용이 없습니다.',
  no_editor: '작성창을 찾지 못했습니다. 글쓰기 화면에서 사용해 주세요.',
  unsupported_page: '지원하지 않는 페이지입니다.',
  body_changed: '분석하는 동안 본문이 바뀌었습니다. 다시 분석해 주세요.',
  // 변환
  timeout: '변환에 실패했습니다. 다시 시도해주세요.',
  render_failed: '변환에 실패했습니다. 다시 시도해주세요.',
  invalid_text: '변환할 수 없는 문자열입니다. (빈 값, 64자 초과, 제어 문자)',
  unsupported_char: '번들 폰트에 없는 글자가 있어 변환할 수 없습니다.',
  self_check_failed: '변환 결과가 비어 있습니다. 다시 시도해주세요.',
  worker_restarted: '변환 도구를 다시 시작했습니다. 다시 시도해주세요.',
  page_lost: '페이지와 연결이 끊겼습니다. 다시 분석해 주세요.',
  // 본문에 넣기
  changed: '탐지한 뒤 이 단어가 바뀌어 넣지 못했습니다. 다시 분석해 주세요.',
  reverted: '넣지 못했습니다: 에디터가 변경을 되돌렸습니다',
};

export function reasonToText(code) {
  if (!code) return '';
  if (TEXT[code]) return TEXT[code];
  if (code.startsWith('font_fallback')) return `폰트가 적용되지 않아 변환할 수 없습니다 (${code})`;
  if (code.startsWith('font_load_failed')) return `폰트를 불러오지 못해 변환할 수 없습니다 (${code})`;
  return `알 수 없는 오류 (${code})`;
}
