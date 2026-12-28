/* Service worker web đề Toán: mở lần đầu cần mạng, sau đó mở lại/làm bài offline được.
   - Precache trang chủ.
   - Runtime cache mọi GET cùng nguồn (index, de/*-lam-bai.html) và MathJax cdnjs (kèm font nạp theo).
   - Stale-while-revalidate: có mạng thì nền tự cập nhật bản mới, mất mạng dùng bản đã lưu.
   - Link có ?v= (mã phiên bản chống cache) thì network-first để thấy bản mới ngay.
   - Không cache POST / gas_url nộp bài: nộp bài luôn cần mạng. */
var CACHE = 'onthitoan-v1';
var CDN = 'cdnjs.cloudflare.com';

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(['./', 'index.html']); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (ks) {
        return Promise.all(ks.filter(function (k) { return k !== CACHE; })
                             .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function luu(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    var ban = res.clone();
    caches.open(CACHE).then(function (c) { c.put(req, ban); });
  }
  return res;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                       /* nộp bài POST: đi thẳng mạng */
  var url = new URL(req.url);
  if (url.hostname === 'script.google.com') return;       /* gas_url: không cache */
  var cungNguon = url.origin === self.location.origin;
  if (!cungNguon && url.hostname !== CDN) return;         /* chỉ cache trang của mình + MathJax */

  if (url.searchParams.has('v')) {                        /* link ?v= : ưu tiên bản mới nhất */
    e.respondWith(
      fetch(req).then(function (res) { return luu(req, res); })
        .catch(function () {
          return caches.match(req, { ignoreSearch: true })
            .then(function (r) { return r || caches.match('./'); });
        })
    );
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (daLuu) {
      var mang = fetch(req).then(function (res) { return luu(req, res); })
        .catch(function () { return daLuu; });
      return daLuu || mang;                               /* stale-while-revalidate */
    })
  );
});
