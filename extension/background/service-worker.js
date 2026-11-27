// 서비스 워커 (설계서 3.1.2). 분석 요청, 탭별 상태 보관, 메시지 중계.
// 한동안 쓰이지 않으면 종료될 수 있으므로 상태는 모두 세션 저장소에 둔다.
import { tabStore } from './tab-store.js';
import { pushState } from './push.js';
import { onAnalyzeRequest, isInflight } from './analyze.js';

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m || typeof m.type !== 'string') return false;
  const handlers = {
    ANALYZE_REQUEST: () => onAnalyzeRequest(m.tabId),
    GET_STATE: () => onGetState(m.tabId),
    SELECT_SET: () => onSelectSet(m.tabId, m.itemIds),
    BODY_CHANGED: () => onBodyChanged(sender.tab && sender.tab.id, m.snapshotId),
    FIX_RESULT: () => onFixResult(sender.tab && sender.tab.id, m.result),
  };
  const h = handlers[m.type];
  if (!h) return false; // 다른 구성 요소가 받을 메시지
  h().then(reply, () => reply({ error: 'internal' }));
  return true;
});

async function onGetState(tabId) {
  const st = await tabStore.get(tabId);
  if (!st) return { status: 'idle' };
  // 서비스 워커가 분석 도중 종료되었다면 '분석 중'으로 남아 있을 수 있다
  if (st.status === 'analyzing' && !isInflight(tabId)) {
    return tabStore.patch(tabId, { status: 'failed', error: 'server_error' });
  }
  return st;
}

async function onSelectSet(tabId, itemIds) {
  if (!Array.isArray(itemIds)) return { error: 'bad_request' };
  const next = await tabStore.update(tabId, (cur) => {
    const valid = new Set((cur.items || []).map((i) => i.itemId));
    return { selected: itemIds.filter((id) => valid.has(id)) };
  });
  // 고른 단어를 본문에서 진하게 칠하게 한다. 페이지가 없으면(닫힘, 이동) 건너뛴다
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'HIGHLIGHT', selected: next.selected || [] });
  } catch {
    /* 콘텐츠 스크립트가 없음 */
  }
  return { ok: true };
}

async function onBodyChanged(tabId, snapshotId) {
  if (tabId == null) return;
  let changed = false;
  await tabStore.update(tabId, (cur) => {
    if (cur.status !== 'done' || cur.snapshotId !== snapshotId || cur.bodyChanged) return null;
    changed = true;
    return { bodyChanged: true };
  });
  if (changed) await pushState(tabId, 'body');
}

// 보정 결과: 항목별 마지막 결과만 보관한다. 결과에는 원문이 없다
async function onFixResult(tabId, result) {
  if (tabId == null || !result || typeof result.itemId !== 'string') return;
  await tabStore.update(tabId, (cur) => ({ fix: { ...(cur.fix || {}), [result.itemId]: result } }));
  await pushState(tabId, 'fix');
}

// 새로고침이나 다른 페이지로 이동하면 그 탭의 상태를 지운다. 새 페이지의 공통 코어는 처음 상태이기 때문이다
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading') {
    tabStore.clear(tabId).then(() => pushState(tabId, 'reset'));
  }
});
chrome.tabs.onRemoved.addListener((tabId) => {
  tabStore.clear(tabId);
});
