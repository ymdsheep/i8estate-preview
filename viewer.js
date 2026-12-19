// GitHub Pages review viewer. The link fragment is never sent to the asset host.
const base = new URL('./', import.meta.url).pathname.replace(/\/$/, '');
const status = document.querySelector('#status');
const params = new URLSearchParams(location.hash.slice(1));
const access = params.get('p');
const valid = /^[\w-]{43}$/;
const current = location.pathname.slice(base.length);
const url = (asset) => base + '/payload/' + asset + '.bin';

async function download(file, key, context) {
  const response = await fetch(url(file), { credentials:'omit', referrerPolicy:'no-referrer' });
  if (!response.ok) throw new Error('Load failed');
  const buf = new Uint8Array(await response.arrayBuffer());
  const options = {
    name:'AES-GCM', iv:buf.subarray(0,12),
    additionalData:new TextEncoder().encode(context)
  };
  return crypto.subtle.decrypt(options, key, buf.subarray(12));
}

function scrollToSection() {
  const at = new URLSearchParams(location.hash.slice(1)).get('at');
  if (at) document.getElementById(at)?.scrollIntoView();
}

async function openPreview() {
  if (!access || !valid.test(access)) {
    status.textContent='ご案内した確認用リンクを、末尾まで含めて開いてください。';
    return;
  }
  if (!crypto.subtle) {
    status.textContent='Safari または Chrome で確認用リンクを開いてください。';
    return;
  }
  const bytes = Uint8Array.from(atob(access.replaceAll('-','+').replaceAll('_','/')+'='), c=>c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
  const buffer = await download(status.dataset.view, key, current);
  const view = JSON.parse(new TextDecoder().decode(buffer));
  let markup = view.html;
  const portrait = matchMedia('(max-width:760px)').matches;
  const images = Object.entries(view.images);
  images.sort(([a],[b]) => Number(b.includes(portrait?'garden-mobile.':'garden.'))-Number(a.includes(portrait?'garden-mobile.':'garden.')));
  const loadImage = async ([src,file])=>{
    const content=await download(file,key,src);
    const type=src.endsWith('.webp')?'image/webp':'image/jpeg';
    return [src,URL.createObjectURL(new Blob([content],{type}))];
  };
  const links = await Promise.all(images.map(loadImage));
  for (const [src,objectUrl] of links) markup = markup.replaceAll(src, objectUrl);
  const page = new DOMParser().parseFromString(markup, 'text/html');
  for (const a of page.querySelectorAll('a[href]')) {
    const dest=a.getAttribute('href');
    if (!/^[/#]/.test(dest)) continue;
    const [path,at] = dest.split('#');
    a.dataset.page=dest;
    a.href = (path ? base+path : location.pathname+location.search) + '#p=' + access +
      (at ? '&at='+encodeURIComponent(at) : '');
  }
  for (const form of page.forms) {
    form.action = base + form.getAttribute('action') + '#p=' + access;
  }
  const scripts = Array.from(page.querySelectorAll('script'));
  for (const s of scripts) s.remove();
  document.title = page.title;
  document.documentElement.dataset.shareBase = base;
  document.body.replaceWith(page.body);
  for (const style of document.querySelectorAll('[data-cover]'))style.remove();
  for (const original of scripts) {
    const script=document.createElement('script');
    script.type='module';
    script.async=false;
    if(original.src) script.src=original.src;
    else script.textContent=original.textContent;
    document.body.append(script);
  }
  window.addEventListener('hashchange',scrollToSection);
  requestAnimationFrame(scrollToSection);
}
openPreview().catch(()=>{
  status.textContent='見本を読み込めませんでした。通信環境を確認し、お送りしたリンクをもう一度開いてください。';
});
