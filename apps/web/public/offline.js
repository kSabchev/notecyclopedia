// Only handle top-level app launches. API calls, file downloads and assets use the network as usual.
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.mode !== 'navigate') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !/^\/(?:pages\/[^/]+)?$/.test(url.pathname)) return

  // Preserve all server responses, including access denials. Never cache authenticated HTML.
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(offline, {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'Content-Security-Policy':
              "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'",
          },
        }),
    ),
  )
})

const offline = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Notecyclopedia</title>
  <style>
    :root{font:16px/1.5 system-ui;color:#16181d;background:#f3f4f0}
    body{margin:0;display:grid;min-height:100dvh;place-items:center}
    main{box-sizing:border-box;width:min(100%,42rem);padding:1.5rem;overflow-wrap:anywhere;display:flex;flex-direction:column}
    strong{order:-2}
    article{order:-1;border-block:1px solid #8886;margin-top:1.5rem}
    article h2{font:2rem/1.15 Georgia,serif;margin:1.5rem 0 .4rem}
    main:has(article:not([hidden])) div h1{font:600 1rem system-ui;margin:1rem 0 0}
    main:has(article:not([hidden])) div p{display:none}
    #text{font:1.2rem/1.6 Georgia,serif;white-space:pre-wrap}
    #remove{background:none;color:inherit;text-decoration:underline;padding-inline:0}
    strong{display:flex;align-items:center;gap:.65rem}
    span,button{background:#16181d;color:white;border-radius:.65rem}
    span{display:grid;place-items:center;width:2rem;height:2rem;font:italic 1.4rem Georgia}
    h1{font:2rem/1.15 Georgia,serif;margin:2rem 0 1rem}
    button{margin-top:.5rem;padding:.75rem 1.25rem;font:inherit;font-weight:600;border:0;cursor:pointer}
    [lang=en] .bg,[lang=bg] .en{display:none}
    @media(prefers-color-scheme:dark){
      :root{background:#16181d;color:#fafaf8}
      span,button{background:#fafaf8;color:#16181d}
    }
  </style>
</head>
<body>
  <main>
    <strong><span aria-hidden="true">∑</span>Notecyclopedia</strong>
    <div class="en">
      <h1>Connection unavailable</h1>
      <p>Reconnect to open the live page. In an open tab, choose Read offline for recent lessons.</p>
      <button type="button">Try again</button>
    </div>
    <div class="bg">
      <h1>Няма връзка</h1>
      <p>Свържете се отново, за да отворите страницата. Ако имате друг отворен раздел, изберете „Чети офлайн“ там, за да видите последните уроци.</p>
      <button type="button">Опитайте отново</button>
    </div>
    <article hidden>
      <h2></h2>
      <small></small>
      <p id="text"></p>
      <button id="remove" type="button"></button>
    </article>
  </main>
  <script>
    let language = navigator.language
    try { language = localStorage.getItem('nc.lang') || language } catch {}
    if (language.startsWith('bg')) document.documentElement.lang = 'bg'
    for (const button of document.querySelectorAll('div button')) button.onclick = () => location.reload()
    // Reload once the server answers. An online event can come before the network works, and none comes when
    // only the server was away, so keep checking, less and less often, while the page is visible.
    let retry
    let wait = 1000
    async function reconnect() {
      clearTimeout(retry)
      if (document.hidden) return
      try {
        await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(10000) })
        location.reload()
      } catch {
        clearTimeout(retry)
        retry = setTimeout(reconnect, wait)
        wait = Math.min(wait * 2, 30000)
      }
    }
    function reconnectNow() {
      wait = 1000
      reconnect()
    }
    window.addEventListener('online', reconnectNow)
    document.addEventListener('visibilitychange', reconnectNow)
    retry = setTimeout(reconnect, wait)
    const key = 'nc.offlineLesson.v1'
    const article = document.querySelector('article')
    const bg = document.documentElement.lang === 'bg'
    let timer
    function render() {
      clearTimeout(timer)
      article.hidden = true
      article.querySelector('h2').textContent = ''
      document.querySelector('#text').textContent = ''
      try {
        const lesson = JSON.parse(localStorage.getItem(key))
        if (!lesson) return
        const remaining = lesson.expires - Date.now()
        if (!Number.isFinite(remaining) || remaining <= 0 || remaining > 86400000) {
          localStorage.removeItem(key)
          return
        }
        article.querySelector('h2').textContent = lesson.title
        article.querySelector('small').textContent = (bg ? 'Офлайн копие до ' : 'Offline copy expires ') +
          new Date(lesson.expires).toLocaleString(document.documentElement.lang)
        document.querySelector('#text').textContent = lesson.text
        document.querySelector('#remove').textContent = bg ? 'Премахни копието' : 'Remove offline copy'
        article.hidden = false
        timer = setTimeout(render, remaining + 10)
      } catch {}
    }
    document.querySelector('#remove').onclick = () => {
      localStorage.removeItem(key)
      render()
    }
    window.addEventListener('storage', render)
    window.addEventListener('pageshow', render)
    document.addEventListener('visibilitychange', render)
    render()
  </script>
</body>
</html>`
