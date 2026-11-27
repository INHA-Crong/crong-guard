// 공용 도구 (설계서 3.1.4 '공용 도구'). 글쓰기 페이지의 격리 환경에서만 쓴다.
// 공통 코어와 기본 어댑터가 같이 쓰는 DOM 함수 모음이다. 전역 PG.dom에 붙인다. (이미지를 넣고 칠하는 일은 word-replace.js가 한다)
(() => {
  'use strict';
  const PG = (self.PG = self.PG || {});

  const FIXED_ALT = '가려진 정보'; // 넣은 이미지의 표시 (저장 보정 모듈이 이 alt로 찾는다. word-replace.js의 ALT와 같다)
  const BLOCK = 'p,div,li,h1,h2,h3,h4,h5,h6,figure,blockquote,td,th';
  const TEXT_BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,td';

  const norm = (s) => s.replace(/[​﻿]/g, '').replace(/ /g, ' ');
  const same = (a, b) => norm(a).trim() === norm(b).trim();
  const blank = (s) => norm(s).trim() === '';

  // 최상위 contenteditable 요소와, 같은 출처 iframe 중 본문이 편집 가능한 것을 모은다
  function editableAreas(doc) {
    const out = [];
    for (const el of doc.querySelectorAll('[contenteditable="true"]')) {
      if (!el.parentElement || !el.parentElement.closest('[contenteditable="true"]')) out.push({ el, box: el });
    }
    for (const f of doc.querySelectorAll('iframe')) {
      let d = null;
      try {
        d = f.contentDocument; // 교차 출처면 null이거나 예외
      } catch {
        d = null;
      }
      if (d && d.body && (d.body.isContentEditable || d.designMode === 'on')) out.push({ el: d.body, box: f });
    }
    return out;
  }

  // 작성창의 글자 노드를 차례로 돈다
  function* walkText(editor) {
    const w = editor.ownerDocument.createTreeWalker(editor, 4 /* SHOW_TEXT */);
    for (let n = w.nextNode(); n; n = w.nextNode()) yield n;
  }

  function closestBlock(node) {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    return el ? el.closest(BLOCK) : null;
  }

  // 위치 지도(map.segs: [{node, start}])로 본문 위치의 글자 노드를 찾는다.
  // 끝 위치는 앞 글자 노드의 끝에 걸치도록 따로 계산한다
  function locate(map, off, isEnd) {
    const segs = map.segs;
    for (let i = segs.length - 1; i >= 0; i--) {
      const s = segs[i];
      const len = s.node.data.length;
      if (isEnd ? s.start < off && off <= s.start + len : s.start <= off && off < s.start + len) {
        return { node: s.node, offset: off - s.start };
      }
    }
    return null;
  }

  function nodeAt(map, off) {
    const l = locate(map, off, false) || locate(map, off, true);
    return l ? l.node : null;
  }

  // 본문 위치 구간을 작성창의 Range로 바꾼다. 문단 사이 줄바꿈 자리는 건너뛴다
  function toRange(map, start, end) {
    let s = start;
    let a = null;
    while (s < end && !(a = locate(map, s, false))) s++;
    let e = end;
    let b = null;
    while (e > s && !(b = locate(map, e, true))) e--;
    if (!a || !b) return null;
    const r = a.node.ownerDocument.createRange();
    try {
      r.setStart(a.node, a.offset);
      r.setEnd(b.node, b.offset);
    } catch {
      return null;
    }
    return r.collapsed ? null : r;
  }

  PG.dom = { FIXED_ALT, BLOCK, TEXT_BLOCK, editableAreas, walkText, closestBlock, nodeAt, toRange };
})();
