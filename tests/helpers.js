export function headerMarkup() {
  return `<div class="d-header-wrap"><header class="d-header"><div class="wrap"><div class="contents">
    <div class="title"><a href="/"><img id="site-logo" alt="Linux DO"></a></div>
    <div class="panel"><ul class="d-header-icons"><li class="search-dropdown"><button class="fk-d-menu__trigger" aria-label="搜索">search</button></li><li id="current-user"><button>me</button></li></ul></div>
  </div></div></header></div>`;
}

export function listMarkup() {
  return `${headerMarkup()}
  <div id="main-outlet-wrapper"><aside class="sidebar-wrapper"><div class="sidebar-container"><a href="/latest">最新</a></div></aside>
  <main id="main-outlet">
    <div class="list-controls"><a href="/latest">最新</a><a href="/hot">热门</a><button id="create-topic">新建话题</button></div>
    <section class="welcome-banner --location-above-topic-content"><div class="custom-search-banner-wrap welcome-banner__wrap"><div class="welcome-banner__title">Where possible begins</div><div class="search-menu welcome-banner__search-menu"><form><input aria-label="搜索"></form></div></div></section>
    <div class="show-more has-topics"><a class="alert alert-info clickable" href=""><span>查看新话题</span></a></div>
    <table class="topic-list"><thead class="topic-list-header"><tr><th class="main-link">Subject</th><th class="posters">Author</th><th class="posts">Replies</th><th class="views">Views</th><th class="activity">Updated</th></tr></thead>
    <tbody class="topic-list-body">
      <tr class="topic-list-item pinned" data-topic-id="101"><td class="main-link"><span class="link-top-line"><span class="topic-statuses"><svg class="d-icon"></svg></span><a class="title raw-topic-link" href="/t/alpha/101">如何构建可靠 userscript</a></span><div class="link-bottom-line"><a class="badge-category__wrapper"><span class="badge-category"><svg class="d-icon"></svg><span class="badge-category__name">开发调优</span></span></a><ul class="discourse-tags"><li><a class="discourse-tag"><span class="tag-icon"><svg class="d-icon"></svg></span>javascript</a></li><li><a class="discourse-tag">userscript</a></li></ul></div></td><td class="posters"><a data-user-card="alice"><img alt="alice"></a><a data-user-card="neo"><img alt="neo"></a></td><td class="posts"><span class="number">42</span></td><td class="views"><span class="number">2.4k</span></td><td class="activity"><span>3m</span></td></tr>
      <tr class="topic-list-item unseen-topic" data-topic-id="102"><td class="main-link"><span class="link-top-line"><a class="title raw-topic-link" href="/t/beta/102">保留鼠标与键盘导航</a></span><div class="link-bottom-line"><a class="badge-category__wrapper"><span class="badge-category"><span class="badge-category__name">前端</span></span></a></div></td><td class="posters"><a data-user-card="neo"><img alt="neo"></a></td><td class="posts"><span class="number">18</span></td><td class="views"><span class="number">932</span></td><td class="activity"><span>9m</span></td></tr>
      <tr class="topic-list-item" data-topic-id="103"><td class="main-link"><span class="link-top-line"><a class="title raw-topic-link" href="/t/gamma/103">Discourse SPA 生命周期</a></span><div class="link-bottom-line"></div></td><td class="posters"><a data-user-card="river"><img alt="river"></a></td><td class="posts"><span class="number">9</span></td><td class="views"><span class="number">512</span></td><td class="activity"><span>18m</span></td></tr>
    </tbody></table>
    <div class="topic-navigation"><div class="timeline-container"><div class="topic-timeline">list route residue</div></div></div>
  </main></div>`;
}

export function topicMarkup({ composer = false } = {}) {
  return `${headerMarkup()}
  <div id="main-outlet-wrapper"><aside class="sidebar-wrapper"><a href="/latest">最新</a></aside>
  <main id="main-outlet"><div class="container posts"><div class="row"><div id="topic-title"><h1 class="fancy-title">用 Tampermonkey 给 LinuxDo 做一套 TUI 交互</h1></div>
    <div class="post-stream">
      <div class="topic-post" data-post-number="1"><article class="boxed"><div class="post__row row"><div class="topic-body"><div class="post__regular"><div class="topic-meta-data"><div class="names"><span class="full-name"><a data-user-card="twelve">twelve</a></span></div><span class="relative-date">2h</span></div><div class="cooked"><p>正文必须保持原生富文本。</p><pre><code>// userscript</code></pre><img alt="preview" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div><section class="post__menu-area post-menu-area clearfix" aria-label="帖子操作"><nav class="post-controls expanded"><div class="actions"><button>赞</button><button class="reply">回复</button></div></nav></section></div></div></div></article></div>
      <div class="topic-post" data-post-number="12"><article class="boxed"><div class="post-notice new-user"><span>这是新用户的第一篇帖子</span></div><div class="post__row row"><div class="topic-body"><div class="post__regular"><div class="topic-meta-data"><div class="names"><span class="full-name"><a data-user-card="neo">neo</a></span></div><span class="reply-to-tab">回复 #1</span><span class="relative-date">8m</span></div><div class="cooked"><p>键盘和鼠标应该同时可用。</p><blockquote>复用原生 composer。</blockquote></div><section class="post__menu-area post-menu-area clearfix" aria-label="帖子操作"><nav class="post-controls expanded"><div class="actions"><button>赞</button><button class="reply">回复</button></div></nav></section></div></div></div></article></div>
    </div>
    <div class="topic-navigation"><div class="timeline-container"><div class="topic-timeline">1 / 12 posts</div></div></div>
    <div id="topic-footer-buttons"><button class="reply btn-primary">回复话题</button></div>
    <table class="topic-list related-topics"><thead class="topic-list-header"><tr><th class="main-link">Subject</th><th class="posters">Author</th><th class="posts">Replies</th><th class="views">Views</th><th class="activity">Updated</th></tr></thead><tbody class="topic-list-body"><tr class="topic-list-item" data-topic-id="77"><td class="main-link"><span class="link-top-line"><a class="title raw-topic-link" href="/t/related/77">关联话题也应该是 TUI</a></span><div class="link-bottom-line"><a class="discourse-tag">userscript</a></div></td><td class="posters"><a data-user-card="alice">alice</a></td><td class="posts">8</td><td class="views">320</td><td class="activity">4m</td></tr></tbody></table>
  </div></div></main></div>
  ${composer ? `<div id="reply-control" class="open" style="display:block"><button class="grippie" aria-label="调整编辑器大小"></button><div class="reply-area" role="dialog" aria-label="回复编辑器"><div class="reply-to"><span class="reply-details">回复主题</span><button class="toggle-toolbar">工具栏</button></div><div class="d-editor"><div class="composer-fields"><span class="composer-open-plugin-outlet-container"></span></div><div class="d-editor-container"><div class="d-editor-textarea-column"><div class="d-editor-button-bar"><button>B</button><button>upload</button></div><div class="d-editor-textarea-wrapper"><textarea class="d-editor-input">draft stays here</textarea></div></div><div class="d-editor-preview-wrapper"><div class="d-editor-preview">Preview</div></div></div></div><div class="submit-panel"><div class="save-or-cancel"><button class="discard-button">取消</button><button class="btn-primary create">回复</button></div></div></div></div>` : ""}`;
}
