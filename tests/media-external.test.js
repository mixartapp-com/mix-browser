const test = require('node:test');
const assert = require('node:assert/strict');
const media = require('../search-engine/media-external');

test('media: parses Bing image metadata', () => {
  const html = '<a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example/a.jpg&quot;,&quot;t&quot;:&quot;A title&quot;,&quot;purl&quot;:&quot;https://page.example/a&quot;}"></a>'
    + '<a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example/a.jpg&quot;}"></a>'
    + '<a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example/b.png&quot;,&quot;t&quot;:&quot;B&quot;}"></a>';
  const out = media.parseBingImages(html, 10);
  assert.equal(out.length, 2);
  assert.equal(out[0].url, 'https://img.example/a.jpg');
  assert.equal(out[0].pageTitle, 'A title');
  assert.equal(out[1].url, 'https://img.example/b.png');
});

test('media: parses YouTube videoRenderer', () => {
  const html = '"videoRenderer":{"videoId":"abc123XYZ_","thumbnail":{},"title":{"runs":[{"text":"Video \\"title\\""}]}}'
    + '"videoRenderer":{"videoId":"def456ABC-","title":{"runs":[{"text":"Second"}]}}';
  const out = media.parseYouTubeVideos(html, 10);
  assert.equal(out.length, 2);
  assert.equal(out[0].url, 'https://www.youtube.com/watch?v=abc123XYZ_');
  assert.equal(out[0].title, 'Video "title"');
  assert.equal(out[1].thumbnail, 'https://i.ytimg.com/vi/def456ABC-/hqdefault.jpg');
});

test('media: parses Google News RSS', () => {
  const xml = '<?xml version="1.0"?><rss><channel>'
    + '<item><title>News &amp; stuff</title><link>https://news.example/x</link><pubDate>Mon, 01 Dec 2025 10:00:00 GMT</pubDate><source url="https://src.example">Source</source></item>'
    + '<item><title><![CDATA[Second]]></title><link>https://news.example/y</link></item>'
    + '<item><title>No link</title></item>'
    + '</channel></rss>';
  const out = media.parseGoogleNewsRss(xml, 10);
  assert.equal(out.length, 2);
  assert.equal(out[0].title, 'News & stuff');
  assert.equal(out[0].source, 'Source');
  assert.equal(typeof out[0].published, 'number');
  assert.equal(out[1].title, 'Second');
});

test('media: decodes entities', () => {
  assert.equal(media.decodeEntities('a &amp; b &quot;c&quot; &#39;d&#39;'), 'a & b "c" \'d\'');
});
