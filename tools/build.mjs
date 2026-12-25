// Usage: node tools/build.mjs [projects.json] [MANIFEST.json] [voice.json] [output.html]
// The equivalent named arguments are --projects, --manifest, --voice and --out.
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const { values, positionals } = parseArgs({
  options: Object.fromEntries(['projects', 'manifest', 'voice', 'out'].map(k => [k, {type: 'string'}])),
  allowPositionals: true
});
const projectsPath = resolve(values.projects ?? positionals[0] ?? join(root, 'content/projects.json'));
const manifestPath = resolve(values.manifest ?? positionals[1] ?? join(root, 'assets/media/MANIFEST.json'));
const voicePath = resolve(values.voice ?? positionals[2] ?? join(root, 'assets/voice/voice.json'));
const output = resolve(values.out ?? positionals[3] ?? join(root, 'index.html'));
const url = file => relative(dirname(output), file).split(sep).map(encodeURIComponent).join('/');
const site = path => url(join(root, path)) + (path.endsWith('/') ? '/' : '');
const exists = path => statSync(path, {throwIfNoEntry:false})?.isFile();
const read = path => readFileSync(path, 'utf8');
const warn = msg => console.warn('build: ' + msg);
function json(file, optional = false) {
  if (optional && !exists(file)) {
    warn('Missing ' + basename(file) + ', skipping optional assets');
    return {};
  }
  try { return JSON.parse(read(file)); }
  catch (error) { throw new Error(basename(file) + ': ' + error.message); }
}
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const str = s => typeof s === 'string' && s.trim().length > 0;
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const slugs = ['arm-on-a-car','flex-glove-hand','metal-pedal','headstock','jarvis',
  'barnacle-bozos','aurora-shaders'];

function check(condition, path, expectation) {
  if (!condition) throw new Error(path + ' must be ' + expectation);
}
function fields(record, keys, path) {
  for (const key of keys) check(str(record?.[key]), path + '.' + key, 'a non-empty string');
}
function validate(projects) {
  check(Array.isArray(projects), 'projects.json', 'an array');
  projects.forEach((p, i) => {
    const path = 'projects[' + i + ']';
    fields(p, ['slug','title','kind','status','oneLine','summary','limit'], path);
    check(p.slug === slugs[i], path + '.slug', slugs[i] ?? 'a known project');
    check(p.featured === (i < 3), path + '.featured', String(i < 3));
    fields(p.number, ['value','label','source'], path + '.number');
    for (const key of ['facts','tools','links']) check(Array.isArray(p[key]), path+'.'+key, 'an array');
    for (const key of ['facts','tools']) {
      p[key].forEach((s,j) => check(str(s), path+'.'+key+'['+j+']', 'a non-empty string'));
    }
    check(p.facts.length >= 2 && p.facts.length <= 4, path+'.facts', '2 to 4 items');
    check(p.tools.length <= 6, path+'.tools', 'at most 6 items');
    p.links.forEach((link,j) => {
      const loc = path+'.links['+j+']';
      fields(link, ['label','href'], loc);
      check(['https://github.com/Josh-E-W/flex-glove-robotic-hand','https://youtu.be/1JtKel0R6Ek',
        'https://github.com/Josh-E-W/metal-guitar-pedal','privacy.html'].includes(link.href),
        loc+'.href', 'a project URL from the brief');
    });
  });
  check(projects.length === slugs.length, 'projects.json', 'all listed projects in order');
}

function mediaIndex(manifest) {
  check(Array.isArray(manifest) || object(manifest), 'MANIFEST.json', 'an array or file map');
  const list = manifest.files ?? manifest;
  const rows = Array.isArray(list) ? list.map(m => [m?.file, m]) : Object.entries(list);
  const media = new Map();
  for (const [file, m] of rows) {
    check(str(file), 'manifest entry filename', 'a string');
    const name = basename(file);
    const local = join(dirname(manifestPath),name);
    if (!exists(local)) { warn('Skipping missing media ' + name); continue; }
    fields(m,['alt','origin'], name);
    for (const key of ['width','height','bytes']) {
      check(Number.isInteger(m[key]) && m[key] > 0, name+'.'+key, 'a positive integer');
    }
    media.set(name,{...m, src:url(local)});
  }
  return media;
}

function icon(path, cls = '') {
  return '<svg aria-hidden="true" class="'+cls+'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
}
const arrow = icon('M5 19 19 5M6 5h13v13');
const down = icon('M12 3v18m-7-7 7 7 7-7');
const up = icon('M12 21V3m-7 7 7-7 7 7');
const toggle = icon('M7 4 20 12 7 20Z','play') + icon('M8 5v14m8-14v14','pause');
const dimensions = m => 'width="'+m.width+'" height="'+m.height+'"';
let media, notes;
function photo(slug, sizes, eager = false) {
  const small = media.get(slug+'-800.webp');
  const image = media.get(slug+'.webp') ?? small;
  if (!image) return '';
  const set = small && image !== small ?
    ' srcset="'+small.src+' '+small.width+'w, '+image.src+' '+image.width+'w" sizes="'+sizes+'"' : '';
  return '<img src="'+image.src+'"'+set+' '+dimensions(image)+' alt="'+esc(image.alt)+'" '+
    (eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"')+'>';
}
function film(p, hero = false) {
  const poster = media.get(p.slug+'.webp') ?? media.get(p.slug+'-800.webp');
  const movie = media.get(p.slug+'.mp4');
  if (!poster) return '';
  const label = hero ? '<a href="#arm-on-a-car">Arm on a Car <span>Simulation</span></a>' : '';
  const still = photo(p.slug, '(max-width: 760px) 92vw, 54vw',hero);
  if (!movie) return '<figure class="film">'+still+label+'</figure>';
  // Native controls and poster also work with scripts disabled.
  return '<figure class="film"><video muted loop playsinline controls preload="none" '+
    (hero ? '' : 'loading="lazy" ') + dimensions(movie)+' aria-label="'+esc(movie.alt)+'" poster="'+poster.src+
    '" src="'+movie.src+'"></video><button hidden type="button" data-film aria-label="Play '+esc(p.title)+
    ' video">'+toggle+'</button>'+label+'</figure>';
}
function stamp(seconds) {
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function voice(p) {
  const note = notes[p.slug];
  if (note == null) return '';
  const path = 'voice.'+p.slug;
  fields(note, ['src','transcript'], path);
  check(Number.isFinite(note.seconds) && note.seconds > 0, path+'.seconds','a positive duration');
  check(Array.isArray(note.peaks) && note.peaks.length === 64 &&
    note.peaks.every(n => Number.isFinite(n) && n >= 0 && n <= 1), path+'.peaks','64 numbers from 0 to 1');
  const file = join(dirname(voicePath),basename(note.src));
  if (!exists(file)) { warn('Skipping missing voice file '+basename(file)); return ''; }
  const bars = note.peaks.map((peak,i) => {
    const h = Math.max(2,Math.round(peak*36));
    return '<rect x="'+(i*5+1)+'" y="'+(20-h/2)+'" width="3" height="'+h+'" rx="1.5"/>';
  }).join('');
  const title = esc(p.title);
  return '<div class="note"><audio preload="none" src="'+url(file)+'"></audio>'+
    '<div hidden class="player"><button type="button" aria-label="Play voice note for '+title+'">'+toggle+'</button>'+
    '<div class="wave"><svg aria-hidden="true" viewBox="0 0 320 40" preserveAspectRatio="none">'+bars+'</svg>'+
    '<input type="range" min="0" max="'+note.seconds+'" step="0.1" value="0" aria-label="Seek voice note for '+title+'" aria-valuetext="0:00 of '+stamp(note.seconds)+'"></div>'+
    '<span class="time"><span>0:00</span> / <span>'+stamp(note.seconds)+'</span></span></div>'+
    '<details><summary>Voice note transcript</summary><p>'+esc(note.transcript)+'</p></details></div>';
}
function links(p) {
  const list = [...p.links];
  if (p.slug==='jarvis' && !list.some(l => l.href==='privacy.html')) list.push({label:'Privacy policy',href:'privacy.html'});
  if (!list.length) return '';
  return '<div class="links">'+list.map(l => {
    const external = l.href.startsWith('https://');
    return '<a href="'+(external ? esc(l.href) : site(l.href))+'">'+esc(l.label)+
      (external ? arrow : icon('M4 12h16m-7-7 7 7-7 7'))+'</a>';
  }).join('')+'</div>';
}
function metric(p) {
  return '<p class="metric"><strong>'+esc(p.number.value)+'</strong> '+esc(p.number.label)+'</p>';
}
function details(p) {
  return '<details class="build"><summary>Project details</summary>'+
    (p.featured ? '' : '<p>'+esc(p.summary)+'</p>')+
    '<ul>'+p.facts.map(f => '<li>'+esc(f)+'</li>').join('')+'</ul>'+
    (p.tools.length ? '<p class="tools">'+p.tools.map(esc).join(' · ')+'</p>' : '')+'</details>';
}
function picture(p) {
  if (p.slug==='arm-on-a-car') return '';
  if (p.slug==='kerf') return film(p);
  const main = photo(p.slug,p.featured?'(max-width: 760px) 92vw, 48vw':'(max-width: 600px) 92vw, 24vw');
  if (p.slug==='flex-glove-hand') {
    const images = ['open','closed','cad'].map(k => photo(p.slug+'-'+k,'(max-width: 760px) 45vw, 24vw'));
    const first = images[0] || main;
    const rest = images.slice(1).join('');
    return first || rest ? '<figure class="gallery">'+first+rest+'</figure>' : '';
  }
  const drawn = media.get(p.slug+'.webp')?.origin === 'generated';
  return main ? '<figure>'+main+(drawn ? '<figcaption>AI-generated illustration</figcaption>' : '')+'</figure>' : '';
}
function project(p,i) {
  const large = p.featured || p.slug==='kerf';
  const art = picture(p);
  const heading = p.featured ? 'h2' : 'h3';
  const title = '<'+heading+' id="'+p.slug+'-title">'+esc(p.title)+'</'+heading+'>';
  const copy = '<div class="copy"><div class="heading">'+title+
    '<p class="meta">'+esc(p.kind)+' <span>'+esc(p.status)+'</span></p></div>'+
    metric(p)+'<div class="story">'+
    '<p class="description">'+esc(p.featured ? p.summary : p.oneLine)+'</p>'+
    (p.slug==='jarvis' ? read(join(here,'jarvis.html')) : '')+
    '<p class="limit"><b>Limit</b> '+esc(p.limit)+'</p>'+voice(p)+
    '<div class="actions">'+links(p)+details(p)+'</div></div></div>';
  return '<section id="'+p.slug+'" aria-labelledby="'+p.slug+'-title" class="project '+
    (large ? 'feature' : 'compact')+(!art && i!==0 ? ' text-only' : '')+'">'+
    art+copy+'</section>';
}

function build() {
  const projects = json(projectsPath);
  validate(projects);
  media = mediaIndex(json(manifestPath,true));
  notes = json(voicePath,true);
  check(object(notes), 'voice.json', 'an object keyed by project slug');
  const favicon = join(dirname(manifestPath),'favicon.svg');
  const data = {
    favicon:exists(favicon) ? '<link rel="icon" href="'+url(favicon)+'" type="image/svg+xml">' : '',
    css:site('assets/css/site.css'), js:site('assets/js/site.js'), privacy:site('privacy.html'),
    arrow, down, up, hero:film(projects[0],true),
    featured:projects.slice(0,3).map(project).join('\n'),
    more:projects.slice(3).map((p,i)=>project(p,i+3)).join('\n')
  };
  const html = read(join(here,'index.template.html')).replace(/\{\{(\w+)\}\}/g, (_,key) => data[key]);
  writeFileSync(output,html);
  console.log('Built '+relative(root,output)+' with '+projects.length+' projects and '+(html.match(/<audio /g)?.length ?? 0)+' voice notes.');
}
try { build(); }
catch (error) { console.error('Build failed: '+error.message); process.exitCode=1; }
