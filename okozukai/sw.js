/* お小遣い帳は家計簿に統合して廃止しました。
   以前お小遣い帳を開いた端末には古い Service Worker とキャッシュが残っていて、
   ファイルを消してもキャッシュから古い画面が出続けてしまいます。
   このファイルはそれを片づけるためだけに置いています（キャッシュは一切しません）。
   - お小遣い帳のキャッシュ（名前が okozukai で始まるもの）だけを消す
   - 自分自身の登録を解除する
   - 開いていた画面はホーム（家計簿）へ移す
   記録のデータ（localStorage の okozukai.v1）には触りません。家計簿がそのまま使います。 */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('okozukai')).map(k => caches.delete(k)));
    await self.registration.unregister();
    const wins = await self.clients.matchAll({ type: 'window' });
    for (const c of wins) {
      try { await c.navigate(new URL('../#/okozukai', self.registration.scope).href); } catch (e) { /* 移せなくても登録解除は済んでいる */ }
    }
  })());
});
