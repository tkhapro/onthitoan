/* Service worker web đề Toán: mở lần đầu cần mạng, sau đó mở lại/làm bài offline được.
   - HTML (trang chủ + de/*.html): network-first — có mạng luôn tải bản mới nhất
     từ máy chủ trước, chỉ dùng bản lưu khi mất mạng/máy chủ lỗi. Học sinh bấm
     từ trang chủ không kèm ?v= vẫn thấy bản mới ngay lần mở đầu sau cập nhật.
   - MathJax cdnjs + tài nguyên tĩnh khác: stale-while-revalidate (nhanh + offline).
   - Precache trang chủ; runtime cache GET cùng nguồn và MathJax cdnjs.
   - Không cache POST / gas_url nộp bài: nộp bài luôn cần mạng. */
var CACHE = 'onthitoan-v8-de03-toan11-sua-cau13';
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

function khoa(req, url) {
  /* Lưu theo đường dẫn bỏ ?v= để bản lưu offline luôn là bản mới nhất đã tải. */
  if (url.origin === self.location.origin) return url.origin + url.pathname;
  return req;
}

function luu(req, url, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    var ban = res.clone();
    caches.open(CACHE).then(function (c) { c.put(khoa(req, url), ban); });
  }
  return res;
}

function laHTML(req, url) {
  return req.mode === 'navigate' ||
         url.pathname.endsWith('/') ||
         url.pathname.endsWith('.html');
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                       /* nộp bài POST: đi thẳng mạng */
  var url = new URL(req.url);
  if (url.hostname === 'script.google.com') return;       /* gas_url: không cache */
  var cungNguon = url.origin === self.location.origin;
  if (!cungNguon && url.hostname !== CDN) return;         /* chỉ cache trang của mình + MathJax */

  if (cungNguon && laHTML(req, url)) {                    /* HTML: network-first */
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('may-chu-loi');
          return luu(req, url, res);
        })
        .catch(function () {
          return caches.match(req, { ignoreSearch: true })
            .then(function (r) { return r || caches.match('./'); });
        })
    );
    return;
  }

  e.respondWith(                                          /* MathJax/tĩnh: stale-while-revalidate */
    caches.match(req, { ignoreSearch: true }).then(function (daLuu) {
      var mang = fetch(req).then(function (res) { return luu(req, url, res); })
        .catch(function () { return daLuu; });
      return daLuu || mang;
    })
  );
});
