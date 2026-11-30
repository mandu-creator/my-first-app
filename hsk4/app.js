(function(){
'use strict';

/* ---------- 데이터 ---------- */
var D = window.HSK_DATA || {words:[],idioms:[],sentences:[]};
var DECK_NAMES = {w:'4급 단어', b:'1~3급 단어', i:'숙어·구문', s:'문장'};
var ORDER = ['w','b','i','s'];
var ITEMS = {w:[], b:[], i:[], s:[]}, BYID = {};
D.words.forEach(function(x,k){ add({id:'w:'+x[0], deck:'w', zh:x[0], py:x[1], ko:x[2], rank:k}); });
(D.basic||[]).forEach(function(x,k){ add({id:'b:'+x[0], deck:'b', zh:x[0], py:x[1], ko:x[2], lv:x[3], rank:k}); });
D.idioms.forEach(function(x,k){ add({id:'i:'+x[0], deck:'i', zh:x[0], py:x[1], ko:x[2], ex:x[3], expy:x[4], exko:x[5], rank:k}); });
D.sentences.forEach(function(x,k){ var zh=x[0].join(''); add({id:'s:'+zh, deck:'s', zh:zh, chunks:x[0], py:x[1], ko:x[2], tag:x[3], alt:x[4]||[], rank:k}); });
function add(it){ ITEMS[it.deck].push(it); BYID[it.id]=it; }
function allItems(){ return ITEMS.w.concat(ITEMS.b, ITEMS.i, ITEMS.s); }

/* ---------- 저장 ---------- */
var KEY = 'hsk4-study-v1';
var S = load();
function load(){
  var d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch(e) {}
  if (!d || typeof d !== 'object') d = {};
  d.srs = d.srs || {};      // 카드별 복습 일정
  d.star = d.star || {};    // 즐겨찾기
  d.log = d.log || {};      // 날짜별 학습량
  d.ord = d.ord || {};      // 어순 배열 맞힌 기록
  d.set = Object.assign({newPerDay:20, front:'zh', pyFront:false, auto:false, rate:0.8, decks:{w:true,b:true,i:true,s:false}, starOnly:false}, d.set || {});
  if(d.set.decks.b===undefined) d.set.decks.b=true;
  d.sk = d.sk || {};      // 영역 연습 맞힌 기록
  return d;
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) {} }

/* ---------- 날짜 ---------- */
var DAY = 864e5;
function pad(n){ return (n<10?'0':'')+n; }
function ymd(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function today(){ return ymd(new Date()); }
function midnight(){ var d=new Date(); d.setHours(0,0,0,0); return d.getTime(); }
function tlog(){ var k=today(); if(!S.log[k]) S.log[k]={n:0,r:0,q:0,c:0,extra:0}; return S.log[k]; }
function streak(){
  var d=new Date(), n=0;
  if(!active(ymd(d))) d.setDate(d.getDate()-1);
  while(active(ymd(d))){ n++; d.setDate(d.getDate()-1); }
  return n;
}
function active(k){ var l=S.log[k]; return !!(l && (l.r||l.q)); }

/* ---------- 상태 ---------- */
function status(id){ var c=S.srs[id]; if(!c) return 'new'; return c.ivl>=21 ? 'mastered' : 'learning'; }
function counts(deck){
  var o={new:0,learning:0,mastered:0,total:ITEMS[deck].length};
  ITEMS[deck].forEach(function(it){ o[status(it.id)]++; });
  return o;
}
function selectedDecks(){ return ORDER.filter(function(k){ return S.set.decks[k]; }); }
function newLeft(){ var l=tlog(); return Math.max(0, S.set.newPerDay + (l.extra||0) - l.n); }
function dueList(decks, starOnly){
  var now=Date.now(), out=[];
  decks.forEach(function(dk){ ITEMS[dk].forEach(function(it){
    var c=S.srs[it.id]; if(!c || c.due>now) return;
    if(starOnly && !S.star[it.id]) return;
    out.push(it);
  }); });
  out.sort(function(a,b){ return S.srs[a.id].due - S.srs[b.id].due; });
  return out;
}
function newList(decks, starOnly, limit){
  var lists = decks.map(function(dk){ return ITEMS[dk].filter(function(it){ return !S.srs[it.id] && (!starOnly || S.star[it.id]); }); });
  var out=[], i=0;
  // 덱끼리 번갈아 가며 꺼내기 (단어 → 숙어 → 문장 …)
  while(out.length<limit){
    var any=false;
    for(var k=0;k<lists.length && out.length<limit;k++){ if(lists[k][i]){ out.push(lists[k][i]); any=true; } }
    if(!any) break; i++;
  }
  return out;
}

/* ---------- 복습 간격 (SM-2 간소화) ---------- */
function plan(id, g){
  var c=S.srs[id] || {ivl:0, ease:2.5, reps:0, lapses:0};
  var r={ivl:c.ivl, ease:c.ease, reps:c.reps, lapses:c.lapses, requeue:0};
  if(g===0){ r.ivl=0; r.reps=0; r.ease=Math.max(1.3,c.ease-0.2); if(c.ivl>=1) r.lapses++; r.requeue=3; return r; }
  if(c.ivl<1){
    if(g===1){ r.requeue=6; return r; }
    r.ivl = g===2 ? 1 : 4;
  } else if(g===1){ r.ivl=Math.max(c.ivl+1, Math.round(c.ivl*1.2)); r.ease=Math.max(1.3,c.ease-0.15); }
  else if(g===2){ r.ivl=Math.max(c.ivl+1, Math.round(c.ivl*c.ease)); }
  else { r.ivl=Math.max(c.ivl+2, Math.round(c.ivl*c.ease*1.3)); r.ease=c.ease+0.15; }
  r.ivl=Math.min(r.ivl,365); r.reps=c.reps+1;
  return r;
}
function label(r){
  if(r.requeue) return r.requeue<=3 ? '곧 다시' : '잠시 후';
  if(r.ivl<30) return r.ivl+'일';
  if(r.ivl<365) return Math.round(r.ivl/30)+'개월';
  return '1년';
}
function apply(id, g){
  var isNew=!S.srs[id], r=plan(id,g), l=tlog();
  S.srs[id]={ivl:r.ivl, ease:r.ease, reps:r.reps, lapses:r.lapses, due: r.requeue ? Date.now() : midnight()+r.ivl*DAY};
  if(isNew) l.n++;
  l.r++;
  save();
  return r;
}

/* ---------- 발음 (브라우저 TTS) ---------- */
var TTS = 'speechSynthesis' in window, VOICE=null;
function pickVoice(){
  if(!TTS) return;
  var vs=speechSynthesis.getVoices();
  VOICE = vs.filter(function(v){ return /zh[-_]CN/i.test(v.lang); })[0] || vs.filter(function(v){ return /^zh|cmn/i.test(v.lang); })[0] || null;
}
if(TTS){ pickVoice(); speechSynthesis.onvoiceschanged=pickVoice; }
function speak(t){
  if(!TTS || !t) return;
  speechSynthesis.cancel();
  var u=new SpeechSynthesisUtterance(t.replace(/…/g,'，'));
  u.lang='zh-CN'; if(VOICE) u.voice=VOICE; u.rate=S.set.rate;
  speechSynthesis.speak(u);
}

/* ---------- 유틸 ---------- */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function shuffle(a){ a=a.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
function hzSize(t){ var n=t.replace(/[…，。？！、]/g,'').length; return n<=2?'s1':n<=4?'s2':n<=9?'s3':'s4'; }
function spk(text){ return TTS ? '<button class="ico" data-act="say" data-t="'+esc(text)+'" aria-label="발음 듣기" title="발음 듣기">🔊</button>' : ''; }
function starBtn(id){ var on=!!S.star[id]; return '<button class="ico'+(on?' on':'')+'" data-act="star" data-id="'+esc(id)+'" aria-pressed="'+on+'" aria-label="즐겨찾기" title="즐겨찾기">'+(on?'★':'☆')+'</button>'; }
var toastT;
function toast(msg){
  var el=document.querySelector('.toast'); if(!el){ el=document.createElement('div'); el.className='toast'; el.setAttribute('role','status'); document.body.appendChild(el); }
  el.textContent=msg; el.hidden=false; clearTimeout(toastT); toastT=setTimeout(function(){ el.hidden=true; },1800);
}

/* ---------- 라우팅 ---------- */
var main=document.getElementById('main'), tab='home';
function go(t){
  if(t!=='skill' || tab!=='skill') recReset();
  tab=t;
  document.querySelectorAll('#tabs button').forEach(function(b){ if(b.dataset.tab===t) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  if(t==='study') startStudy();
  if(t==='skill' && sk.view==='order' && !ord) startOrder();
  render();
  window.scrollTo(0,0);
}
function render(){
  if(TTS) speechSynthesis.cancel();
  main.innerHTML = ({home:vHome, study:vStudy, quiz:vQuiz, skill:vSkill, list:vList})[tab]();
  if(tab==='list') bindList();
}

/* ================= 홈 ================= */
function vHome(){
  var decks=selectedDecks(), due=dueList(decks,false).length, nl=Math.min(newLeft(), newList(decks,false,9999).length), l=tlog();
  var h='<section class="card hero"><h2>오늘의 학습</h2>'+
    '<div class="stats"><div class="stat"><b>'+due+'</b><span>복습할 카드</span></div>'+
    '<div class="stat"><b>'+nl+'</b><span>새 카드</span></div>'+
    '<div class="stat"><b>'+streak()+'일</b><span>연속 학습</span></div></div>'+
    '<p class="small muted" style="margin:10px 0 0">오늘 '+l.r+'장 넘김 · 새로 본 카드 '+l.n+'장'+(l.q?' · 퀴즈 '+l.c+'/'+l.q:'')+'</p>'+
    '<button class="btn big" data-act="tab" data-t="study">'+(due+nl? '학습 시작하기' : '오늘 분량 끝! 카드 보러 가기')+'</button></section>';

  h+='<section class="card"><h2>진도</h2>';
  ORDER.forEach(function(k){
    var c=counts(k), pm=c.mastered/c.total*100, pl=c.learning/c.total*100;
    h+='<div class="deckrow"><div class="row"><b>'+DECK_NAMES[k]+'</b><span class="small muted">'+c.mastered+' / '+c.total+' 외움</span></div>'+
      '<div class="bar" role="img" aria-label="'+DECK_NAMES[k]+' 외움 '+c.mastered+'개, 학습 중 '+c.learning+'개, 새 카드 '+c.new+'개"><i class="m" style="width:'+pm+'%"></i><i class="l" style="width:'+pl+'%"></i></div></div>';
  });
  h+='<div class="legend" style="margin-top:8px"><span><i style="background:var(--ok)"></i>외움(복습 간격 21일 이상)</span><span><i style="background:var(--warn)"></i>학습 중</span><span><i style="background:var(--line)"></i>새 카드</span></div></section>';

  h+='<section class="quick">'+
    '<button data-act="tab" data-t="quiz"><b>✅</b>4지선다 퀴즈</button>'+
    '<button data-act="tab" data-t="skill"><b>🎯</b>영역 연습</button>'+
    '<button data-act="tab" data-t="list"><b>📖</b>단어 목록</button></section>';

  h+='<section class="card info small"><h3>HSK 3.0 4급 기준</h3>'+
    '<p>HSK 3.0(국제중국어교육 중문수평등급표준)에서 4급은 1~4급 누적 어휘가 약 3,245개이고, 그중 <b>4급에서 새로 추가되는 어휘가 약 1,000개</b>예요.</p>'+
    '<p>이 앱에는 4급 신규 어휘 '+ITEMS.w.length+'개와 1~3급 기존 어휘 '+ITEMS.b.length+'개(급수별·자주 쓰이는 순), 숙어·접속 구문 '+ITEMS.i.length+'개, 어순 연습 문장 '+ITEMS.s.length+'개가 들어 있어요. 「영역 연습」에서 듣기·독해·쓰기·말하기를 따로 연습할 수 있어요.</p>'+
    '<p class="muted">단어 뜻은 대표 의미 위주로 정리했어요. 시험 영역과 문항 유형은 시행 방식에 따라 달라질 수 있으니 접수 전 공식 안내를 확인하세요.</p></section>';

  h+='<section class="card"><details class="set"><summary>⚙️ 설정</summary>'+
    field('하루 새 카드 수','<select data-set="newPerDay">'+[10,20,30,50,80].map(function(n){ return '<option'+(S.set.newPerDay===n?' selected':'')+'>'+n+'</option>'; }).join('')+'</select>')+
    field('카드 앞면','<select data-set="front"><option value="zh"'+(S.set.front==='zh'?' selected':'')+'>중국어 → 뜻</option><option value="ko"'+(S.set.front==='ko'?' selected':'')+'>뜻 → 중국어</option></select>')+
    field('앞면에 병음 표시','<input type="checkbox" class="switch" data-set="pyFront"'+(S.set.pyFront?' checked':'')+'>')+
    (TTS? field('정답 볼 때 자동 발음','<input type="checkbox" class="switch" data-set="auto"'+(S.set.auto?' checked':'')+'>')+
      field('발음 속도','<select data-set="rate">'+[[0.6,'느리게'],[0.8,'조금 느리게'],[1,'보통']].map(function(o){ return '<option value="'+o[0]+'"'+(S.set.rate===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select>')
      : '<p class="small muted">이 브라우저는 발음 듣기(음성 합성)를 지원하지 않아요.</p>')+
    '<div class="field"><label>기록 백업</label><span class="row"><button class="btn" data-act="export">내보내기</button><button class="btn" data-act="import">가져오기</button></span></div>'+
    '<div class="field"><label>학습 기록 초기화</label><button class="btn" data-act="reset">초기화</button></div>'+
    '<p class="small muted" style="margin:8px 0 0">기록은 이 기기의 브라우저에만 저장돼요. 다른 기기로 옮길 땐 백업을 이용하세요.</p>'+
    '</details></section>';
  return h;
}
function field(lab, ctl){ return '<div class="field"><label>'+lab+'</label>'+ctl+'</div>'; }

/* ================= 암기 (플래시카드) ================= */
var st=null; // {queue, idx, flipped, total, done}
function startStudy(){
  var decks=selectedDecks();
  var due=dueList(decks,S.set.starOnly), fresh=newList(decks,S.set.starOnly,newLeft());
  // 복습 카드 3장마다 새 카드 1장씩 섞기
  var q=[], i=0, j=0;
  while(i<due.length || j<fresh.length){
    for(var k=0;k<3 && i<due.length;k++) q.push(due[i++]);
    if(j<fresh.length) q.push(fresh[j++]);
  }
  st={queue:q, flipped:false, total:q.length, done:0};
}
function vStudy(){
  var h='<div class="studyhead"><div class="chips" role="group" aria-label="학습할 덱">'+
    ORDER.map(function(k){ return '<button class="chip" data-act="deck" data-k="'+k+'" aria-pressed="'+!!S.set.decks[k]+'">'+DECK_NAMES[k]+'</button>'; }).join('')+
    '<button class="chip" data-act="staronly" aria-pressed="'+!!S.set.starOnly+'">★만</button></div>'+
    '<span class="small muted">남은 카드 '+st.queue.length+'</span></div>';
  h+='<div class="prog" aria-hidden="true"><i style="width:'+(st.total? st.done/(st.done+st.queue.length)*100 : 0)+'%"></i></div>';
  if(!selectedDecks().length) return h+'<section class="card done"><div class="em">🗂️</div><b>학습할 덱을 하나 이상 골라 주세요.</b></section>';
  var it=st.queue[0];
  if(!it){
    var more=newList(selectedDecks(),S.set.starOnly,1).length;
    return h+'<section class="card done"><div class="em">🎉</div><b style="font-size:18px">오늘 학습 끝!</b>'+
      '<span class="muted small">'+(st.done? '이번에 '+st.done+'장을 넘겼어요. ' : '')+'다음 복습 카드는 내일 다시 준비돼요.</span>'+
      '<div class="row" style="justify-content:center">'+(more?'<button class="btn primary" data-act="more">새 카드 10장 더</button>':'')+
      '<button class="btn" data-act="tab" data-t="quiz">퀴즈 풀기</button><button class="btn" data-act="tab" data-t="skill">영역 연습</button></div></section>';
  }
  var isNew=!S.srs[it.id], front=S.set.front;
  h+='<section class="card flash" data-act="flip" tabindex="0" role="button" aria-label="'+(st.flipped?'카드':'카드 뒤집기')+'">'+
     '<span class="tag">'+DECK_NAMES[it.deck]+(it.lv?' · '+it.lv+'급':'')+(isNew?' · 새 카드':'')+(it.tag?' · '+esc(it.tag):'')+'</span>'+
     '<span class="tools">'+(st.flipped||front==='zh'? spk(it.zh):'')+starBtn(it.id)+'</span>';
  if(front==='ko' && !st.flipped){
    h+='<div class="ko front">'+esc(it.ko)+'</div><div class="hint">어떻게 말할까요? 탭해서 확인</div>';
  } else {
    h+='<div class="hz '+hzSize(it.zh)+'">'+esc(it.zh)+'</div>';
    if(st.flipped || S.set.pyFront) h+='<div class="py">'+esc(it.py)+'</div>';
    if(!st.flipped) h+='<div class="hint">뜻을 떠올려 보고 탭해서 확인</div>';
    else {
      h+='<div class="ko">'+esc(it.ko)+'</div>';
      if(it.ex) h+='<div class="ex"><div class="row"><span class="zh">'+esc(it.ex)+'</span>'+spk(it.ex)+'</div><span class="py">'+esc(it.expy)+'</span><span class="small muted">'+esc(it.exko)+'</span></div>';
    }
  }
  h+='</section>';
  if(!st.flipped){
    h+='<button class="btn primary big" data-act="flip">정답 보기 <span class="small" style="opacity:.75">(Space)</span></button>';
  } else {
    var names=['모름','헷갈림','알아요','쉬워요'];
    h+='<div class="rate">'+[0,1,2,3].map(function(g){ return '<button class="r'+g+'" data-act="rate" data-g="'+g+'">'+names[g]+'<small>'+label(plan(it.id,g))+'</small></button>'; }).join('')+'</div>'+
       '<p class="small muted" style="margin:0;text-align:center">키보드: 1 모름 · 2 헷갈림 · 3 알아요 · 4 쉬워요</p>';
  }
  return h;
}
function flip(){
  if(!st.queue[0]) return;
  st.flipped=!st.flipped; render();
  if(st.flipped && S.set.auto) speak(st.queue[0].zh);
}
function rate(g){
  var it=st.queue.shift(); if(!it) return;
  var r=apply(it.id,g);
  if(r.requeue) st.queue.splice(Math.min(r.requeue, st.queue.length), 0, it); else st.done++;
  st.flipped=false; render();
}

/* ================= 퀴즈 ================= */
var qz={deck:'w', type:'mix', range:'all', n:10, run:null};
function vQuiz(){
  if(qz.run) return qz.run.end ? vQuizEnd() : vQuizQ();
  function chips(key, opts){ return '<div class="chips">'+opts.map(function(o){ return '<button class="chip" data-act="qset" data-k="'+key+'" data-v="'+o[0]+'" aria-pressed="'+(String(qz[key])===String(o[0]))+'">'+o[1]+'</button>'; }).join('')+'</div>'; }
  return '<section class="card"><h2>4지선다 퀴즈</h2>'+
    '<div style="display:grid;gap:14px">'+
    '<div><h3 class="small muted">범위</h3>'+chips('deck',[['w','4급 단어'],['b','1~3급 단어'],['i','숙어·구문']])+'</div>'+
    '<div><h3 class="small muted">문제 유형</h3>'+chips('type',[['zh2ko','중국어 → 뜻'],['ko2zh','뜻 → 중국어']].concat(TTS?[['listen','듣고 고르기']]:[]).concat([['mix','섞어서']]))+'</div>'+
    '<div><h3 class="small muted">출제 대상</h3>'+chips('range',[['all','전체'],['seen','공부한 카드'],['star','★ 즐겨찾기']])+'</div>'+
    '<div><h3 class="small muted">문제 수</h3>'+chips('n',[[10,'10문제'],[20,'20문제'],[30,'30문제']])+'</div>'+
    '<button class="btn primary big" data-act="qstart">시작하기</button>'+
    '<p class="small muted" style="margin:0">틀린 문제는 암기 카드의 복습 목록에 자동으로 들어가요.</p></div></section>';
}
function qStart(){
  var pool=ITEMS[qz.deck];
  var cand=pool.filter(function(it){ return qz.range==='all' || (qz.range==='seen' ? !!S.srs[it.id] : !!S.star[it.id]); });
  if(cand.length<4){ toast(qz.range==='star'?'즐겨찾기한 카드가 4개 이상 있어야 해요':'공부한 카드가 아직 부족해요 — 전체에서 출제할게요'); if(qz.range==='star') return; cand=pool; }
  var picks=shuffle(cand).slice(0,qz.n);
  var types=TTS?['zh2ko','ko2zh','listen']:['zh2ko','ko2zh'];
  qz.run={i:0, ok:0, wrong:[], end:false, qs:picks.map(function(it){
    var t=qz.type==='mix'? types[Math.floor(Math.random()*types.length)] : qz.type;
    var others=shuffle(pool.filter(function(o){ return o.id!==it.id && o.ko!==it.ko && o.zh!==it.zh; }));
    // 비슷한 글자 수의 보기를 우선
    var same=others.filter(function(o){ return o.zh.length===it.zh.length; });
    var ds=same.slice(0,3); if(ds.length<3) ds=ds.concat(others.filter(function(o){ return ds.indexOf(o)<0; }).slice(0,3-ds.length));
    return {it:it, type:t, opts:shuffle([it].concat(ds)), picked:null};
  })};
  render();
  var q=qz.run.qs[0]; if(q.type==='listen') setTimeout(function(){ speak(q.it.zh); },250);
}
function vQuizQ(){
  var R=qz.run, q=R.qs[R.i], it=q.it, ans=q.picked!=null;
  var h='<div class="studyhead"><b>'+(R.i+1)+' / '+R.qs.length+'</b><span class="small muted">맞힘 '+R.ok+'</span><button class="btn ghost" data-act="qquit">그만하기</button></div>'+
    '<div class="prog" aria-hidden="true"><i style="width:'+(R.i/R.qs.length*100)+'%"></i></div>';
  h+='<section class="card q-prompt">';
  if(q.type==='zh2ko') h+='<span class="small muted">알맞은 뜻은?</span><div class="hz '+hzSize(it.zh)+'">'+esc(it.zh)+'</div>'+(ans?'<div class="py">'+esc(it.py)+'</div>':'');
  else if(q.type==='ko2zh') h+='<span class="small muted">알맞은 중국어는?</span><div class="ko front">'+esc(it.ko)+'</div>';
  else h+='<span class="small muted">들리는 말의 뜻은?</span><button class="btn primary" data-act="say" data-t="'+esc(it.zh)+'" style="font-size:18px;padding:12px 22px">🔊 다시 듣기</button>'+(ans?'<div class="hz s3">'+esc(it.zh)+'</div><div class="py">'+esc(it.py)+'</div>':'');
  h+='</section><div class="opts">';
  var zhOpt=q.type==='ko2zh';
  q.opts.forEach(function(o,k){
    var cls='opt'+(zhOpt?' zhopt':'');
    if(ans){ if(o===it) cls+=' right'; else if(q.picked===k) cls+=' wrong'; }
    h+='<button class="'+cls+'" data-act="qpick" data-k="'+k+'"'+(ans?' disabled':'')+'><span class="n">'+(k+1)+'</span><span>'+esc(zhOpt?o.zh:o.ko)+(ans&&zhOpt?' <span class="small muted" style="font-family:var(--f-body)">'+esc(o.py)+'</span>':'')+'</span></button>';
  });
  h+='</div>';
  if(ans){
    var good=q.opts[q.picked]===it;
    h+='<div class="fb '+(good?'good':'bad')+'"><b>'+(good?'정답이에요!':'아쉬워요')+'</b><span><span class="zh">'+esc(it.zh)+'</span> '+esc(it.py)+' — '+esc(it.ko)+'</span></div>'+
      '<div class="row"><span class="spacer"></span>'+spk(it.zh)+starBtn(it.id)+'<button class="btn primary" data-act="qnext">'+(R.i+1<R.qs.length?'다음 문제':'결과 보기')+' →</button></div>';
  }
  return h;
}
function qPick(k){
  var R=qz.run, q=R.qs[R.i]; if(q.picked!=null) return;
  q.picked=k;
  var good=q.opts[k]===q.it, l=tlog();
  l.q++; if(good){ R.ok++; l.c++; }
  else {
    R.wrong.push(q.it);
    var c=S.srs[q.it.id];
    // 틀린 카드는 오늘 바로 복습하도록
    S.srs[q.it.id]={ivl:0, ease:c?Math.max(1.3,c.ease-0.2):2.5, reps:0, lapses:c?(c.lapses+(c.ivl>=1?1:0)):0, due:Date.now()};
  }
  save(); render();
  if(q.type!=='listen' && good && S.set.auto) speak(q.it.zh);
}
function qNext(){
  var R=qz.run; R.i++;
  if(R.i>=R.qs.length){ R.end=true; render(); return; }
  render();
  var q=R.qs[R.i]; if(q.type==='listen') setTimeout(function(){ speak(q.it.zh); },200);
}
function vQuizEnd(){
  var R=qz.run, pct=Math.round(R.ok/R.qs.length*100);
  var h='<section class="card done"><div class="em">'+(pct>=90?'🏆':pct>=60?'👍':'💪')+'</div><div class="score">'+R.ok+' / '+R.qs.length+'</div>'+
    '<span class="muted">정답률 '+pct+'%</span><div class="row" style="justify-content:center"><button class="btn primary" data-act="qstart">한 번 더</button><button class="btn" data-act="qquit">설정으로</button></div></section>';
  if(R.wrong.length){
    h+='<section class="card"><h3>틀린 문제 ('+R.wrong.length+') — 복습 목록에 추가됐어요</h3><div class="wl">'+
      R.wrong.map(function(it){ return '<div><span class="zh" style="font-size:19px">'+esc(it.zh)+'</span><span class="py small">'+esc(it.py)+'</span><span class="spacer"></span><span class="small">'+esc(it.ko)+'</span></div>'; }).join('')+'</div></section>';
  }
  return h;
}

/* ================= 어순 배열 ================= */
var ord=null; // {list, i, picked:[idx], pool:[idx], checked, good, hint}
function startOrder(){
  var list=ITEMS.s.slice().sort(function(a,b){ return (S.ord[a.id]||0)-(S.ord[b.id]||0) || Math.random()-0.5; });
  ord={list:list, i:0, hint:true};
  loadOrder();
}
function loadOrder(){
  var it=ord.list[ord.i], idx=it.chunks.map(function(_,k){ return k; }), sh;
  do { sh=shuffle(idx); } while(sh.join()===idx.join() && idx.length>1);
  ord.pool=sh; ord.picked=[]; ord.checked=false; ord.good=false;
}
function vOrder(){
  var it=ord.list[ord.i], solved=ITEMS.s.filter(function(s){ return S.ord[s.id]; }).length;
  var h=skBack()+'<div class="studyhead"><b>쓰기 · 어순 배열</b><span class="small muted">'+(ord.i+1)+' / '+ord.list.length+' · 맞힌 문장 '+solved+'개</span></div>';
  h+='<section class="card" style="display:grid;gap:12px">'+
     '<div class="row"><span class="small muted">'+esc(it.tag)+'</span><span class="spacer"></span><button class="chip" data-act="ohint" aria-pressed="'+ord.hint+'">우리말 힌트</button></div>'+
     (ord.hint||ord.checked? '<div class="ko" style="font-size:16px">'+esc(it.ko)+'</div>' : '<div class="small muted">조각을 눌러 올바른 순서로 문장을 완성하세요.</div>')+
     '<div class="answer'+(ord.checked?(ord.good?' right':' wrong'):'')+'">'+
       (ord.picked.length? ord.picked.map(function(k,p){ return '<button class="tk" data-act="ounpick" data-p="'+p+'"'+(ord.checked?' disabled':'')+'>'+esc(it.chunks[k])+'</button>'; }).join('') : '<span class="ph">여기에 순서대로 놓여요</span>')+
     '</div>'+
     '<div class="pool">'+ord.pool.map(function(k,p){ return '<button class="tk" data-act="opick" data-p="'+p+'">'+esc(it.chunks[k])+'</button>'; }).join('')+'</div>';
  if(ord.checked){
    h+='<div class="fb '+(ord.good?'good':'bad')+'"><b>'+(ord.good?'정답이에요!':'정답은 이렇게 돼요')+'</b>'+
       '<div class="row"><span class="zh" style="font-size:19px">'+esc(it.zh)+'</span>'+spk(it.zh)+'</div><span class="py small">'+esc(it.py)+'</span></div>'+
       '<div class="row"><span class="spacer"></span>'+(ord.good?'':'<button class="btn" data-act="oretry">다시 풀기</button>')+'<button class="btn primary" data-act="onext">다음 문장 →</button></div>';
  } else {
    h+='<div class="row"><button class="btn ghost" data-act="oskip">건너뛰기</button><span class="spacer"></span><button class="btn" data-act="oclear"'+(ord.picked.length?'':' disabled')+'>초기화</button>'+
       '<button class="btn primary" data-act="ocheck"'+(ord.pool.length?' disabled':'')+'>확인</button></div>';
  }
  h+='</section><p class="small muted" style="margin:0">HSK 4급 쓰기 영역의 「단어 배열해 문장 만들기」 유형을 연습해요. 주어·부사·조동사·개사구·동사·목적어 순서를 떠올려 보세요.</p>';
  return h;
}
function oCheck(){
  var it=ord.list[ord.i];
  var built=ord.picked.map(function(k){ return it.chunks[k]; }).join('');
  ord.checked=true; ord.good = built===it.zh || it.alt.indexOf(built)>=0;
  if(ord.good){ S.ord[it.id]=(S.ord[it.id]||0)+1; }
  var l=tlog(); l.q++; if(ord.good) l.c++;
  save(); render();
  if(S.set.auto) speak(it.zh);
}
function oNext(){ ord.i=(ord.i+1)%ord.list.length; if(ord.i===0) startOrder(); else loadOrder(); render(); }

/* ================= 영역 연습 (듣기 · 독해 · 쓰기 · 말하기) ================= */
var sk={view:'hub'};
var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
var CAN_REC = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
var PUNC_RE=/[，。？！、：；“”‘’,.?!:;\s…（）()]/g;
function skBack(){ return '<button class="btn ghost back" data-act="skback">← 영역 연습</button>'; }
function skDone(key){ var n=0; Object.keys(S.sk).forEach(function(k){ if(k.indexOf(key+':')===0) n++; }); return n; }
function skMark(key,id){ S.sk[key+':'+id]=1; }

// 연습 문장 모음: 어순 문장 + 숙어 예문
function practiceSentences(){
  return ITEMS.s.map(function(it){ return {zh:it.zh, py:it.py, ko:it.ko, id:it.id}; })
    .concat(ITEMS.i.map(function(it){ return {zh:it.ex, py:it.expy, ko:it.exko, id:'ex:'+it.zh}; }));
}
// 빈칸 채우기 문제 만들기: 문장 안의 4급 단어 하나를 빈칸으로
function makeBlanks(){
  var words=ITEMS.w.filter(function(w){ return w.zh.length>=2 && !/[儿…]/.test(w.zh); });
  var out=[];
  practiceSentences().forEach(function(s){
    var hits=words.filter(function(w){ return s.zh.indexOf(w.zh)>=0; });
    if(!hits.length) return;
    var w=hits[Math.floor(Math.random()*hits.length)];
    var ds=shuffle(words.filter(function(o){ return o.zh.length===w.zh.length && o.zh!==w.zh && s.zh.indexOf(o.zh)<0 && o.zh[0]!==w.zh[0]; })).slice(0,3);
    if(ds.length<3) return;
    var opts=shuffle([w].concat(ds));
    out.push({id:s.id, text:s.zh.replace(w.zh,'（　　）'), full:s.zh, py:s.py, ko:s.ko, opts:opts.map(function(o){ return o.zh; }), optpy:opts.map(function(o){ return o.py; }), optko:opts.map(function(o){ return o.ko; }), ans:opts.indexOf(w)});
  });
  return shuffle(out);
}

function skStart(view){
  recReset(); sk={view:view, i:0, picked:null, showPy:false, input:'', checked:false, model:false, sr:null};
  if(view==='listen') sk.list=shuffle(D.listen.map(function(x,k){ return k; }));
  if(view==='read') sk.list=shuffle(D.read.map(function(x,k){ return k; }));
  if(view==='blank') sk.list=makeBlanks();
  if(view==='abc'){ sk.list=shuffle(D.abc.map(function(x,k){ return k; })); abcLoad(); }
  if(view==='compose' || view==='shadow') sk.list=shuffle(practiceSentences());
  if(view==='answer') sk.list=D.speak.map(function(x,k){ return k; });
  if(view==='order'){ if(!ord) startOrder(); }
  render(); window.scrollTo(0,0);
}
function skNext(){
  recReset(); sk.i=(sk.i+1)%sk.list.length; sk.picked=null; sk.showPy=false; sk.input=''; sk.checked=false; sk.model=false; sk.sr=null;
  if(sk.view==='abc') abcLoad();
  render(); window.scrollTo(0,0);
}
function skPrev(){ recReset(); sk.i=(sk.i-1+sk.list.length)%sk.list.length; sk.picked=null; sk.model=false; sk.sr=null; render(); }

function vSkill(){
  switch(sk.view){
    case 'listen': return vListen();
    case 'read': return vRead();
    case 'blank': return vBlank();
    case 'abc': return vAbc();
    case 'order': return vOrder();
    case 'compose': return vCompose();
    case 'shadow': return vShadow();
    case 'answer': return vAnswer();
  }
  function b(view, icon, name, sub){ return '<button class="skbtn" data-act="skgo" data-v="'+view+'"><span class="si">'+icon+'</span><span><b>'+name+'</b><small>'+sub+'</small></span></button>'; }
  return '<section class="card skcard"><h2>🎧 듣기</h2><div class="skgrid">'+
      b('listen','💬','대화 듣고 답하기','대화 '+D.listen.length+'개 · 맞힘 '+skDone('listen'))+
      (TTS?'<button class="skbtn" data-act="qlisten"><span class="si">🔊</span><span><b>단어 듣기 퀴즈</b><small>듣고 뜻 고르기</small></span></button>':'')+
    '</div></section>'+
    '<section class="card skcard"><h2>📖 독해</h2><div class="skgrid">'+
      b('blank','✏️','빈칸 채우기','문장 속 4급 단어 고르기 · 맞힘 '+skDone('blank'))+
      b('read','📰','단문 독해','지문 '+D.read.length+'개 · 맞힘 '+skDone('read'))+
      b('abc','🔀','문장 순서 배열','A·B·C 순서 맞히기 '+D.abc.length+'개 · 맞힘 '+skDone('abc'))+
    '</div></section>'+
    '<section class="card skcard"><h2>✍️ 쓰기</h2><div class="skgrid">'+
      b('order','🧩','어순 배열','조각 맞춰 문장 완성 '+ITEMS.s.length+'개')+
      b('compose','📝','한→중 작문','우리말을 중국어로 써 보고 비교')+
    '</div></section>'+
    '<section class="card skcard"><h2>🗣️ 말하기</h2><div class="skgrid">'+
      b('shadow','🔁','따라 읽기','듣고 따라 말하고 녹음해서 비교')+
      b('answer','🎙️','질문에 답하기','주제 '+D.speak.length+'개 · 모범 답안 포함')+
    '</div>'+(CAN_REC?'':'<p class="small muted" style="margin:8px 0 0">이 브라우저에서는 녹음 기능을 쓸 수 없어요. 소리 내어 연습한 뒤 모범 답안과 비교해 보세요.</p>')+'</section>'+
    '<p class="small muted" style="margin:0">문제와 답안은 4급 수준에 맞춰 직접 만든 연습용이에요. 실제 시험의 영역 구성·문항 유형은 시행 방식에 따라 다를 수 있으니 공식 안내를 함께 확인하세요.</p>';
}
function skHead(title){
  return skBack()+'<div class="studyhead"><b>'+title+'</b><span class="small muted">'+(sk.i+1)+' / '+sk.list.length+'</span></div>';
}
function optsHtml(opts, optSub, ans, zh){
  var done=sk.picked!=null;
  return '<div class="opts">'+opts.map(function(o,k){
    var cls='opt'+(zh?' zhopt':'');
    if(done){ if(k===ans) cls+=' right'; else if(sk.picked===k) cls+=' wrong'; }
    return '<button class="'+cls+'" data-act="skpick" data-k="'+k+'"'+(done?' disabled':'')+'><span class="n">'+'ABCD'[k]+'</span><span>'+esc(o)+(done&&optSub&&optSub[k]?' <span class="small muted" style="font-family:var(--f-body)">'+esc(optSub[k])+'</span>':'')+'</span></button>';
  }).join('')+'</div>';
}
function skPick(k){
  if(sk.picked!=null) return;
  sk.picked=k;
  var ans, id, key=sk.view;
  if(key==='listen'){ id=sk.list[sk.i]; ans=D.listen[id][5]; }
  else if(key==='read'){ id=sk.list[sk.i]; ans=D.read[id][4]; }
  else { var q=sk.list[sk.i]; id=q.id; ans=q.ans; }
  var l=tlog(); l.q++;
  if(k===ans){ l.c++; skMark(key,id); }
  save(); render();
}
function nextBtn(){ return '<div class="row"><span class="spacer"></span><button class="btn primary" data-act="sknext">다음 문제 →</button></div>'; }

/* --- 듣기: 대화 --- */
function speakSeq(texts){
  if(!TTS) return;
  speechSynthesis.cancel();
  texts.forEach(function(t){ var u=new SpeechSynthesisUtterance(t); u.lang='zh-CN'; if(VOICE) u.voice=VOICE; u.rate=S.set.rate; speechSynthesis.speak(u); });
}
function playListen(){ var x=D.listen[sk.list[sk.i]]; speakSeq(x[0].map(function(l){ return l[1]; }).concat(['问：'+x[1]])); }
function vListen(){
  var x=D.listen[sk.list[sk.i]], done=sk.picked!=null;
  var h=skHead('듣기 · 대화 듣고 답하기');
  h+='<section class="card q-prompt">'+
     (TTS?'<button class="btn primary" data-act="lplay" style="font-size:17px;padding:12px 22px">🔊 대화 듣기</button><span class="small muted">두 사람의 대화와 질문을 듣고 알맞은 답을 고르세요.</span>'
         :'<span class="small muted">이 브라우저는 음성 재생을 지원하지 않아 대본을 보여 드려요.</span>');
  if(done || !TTS){
    h+='<div class="script">'+x[0].map(function(l){ return '<div><b>'+esc(l[0])+'：</b><span class="zh">'+esc(l[1])+'</span>'+(done?'<br><span class="py small">'+esc(l[2])+'</span>':'')+'</div>'; }).join('')+
       '<div><b>问：</b><span class="zh">'+esc(x[1])+'</span>'+(done?'<br><span class="py small">'+esc(x[2])+'</span>':'')+'</div></div>';
  }
  h+='</section>'+optsHtml(x[3], x[4], x[5], true);
  if(done){
    var good=sk.picked===x[5];
    h+='<div class="fb '+(good?'good':'bad')+'"><b>'+(good?'정답이에요!':'정답은 '+'ABCD'[x[5]]+' '+esc(x[3][x[5]]))+'</b><span class="small">'+esc(x[6])+'</span><span class="small muted">질문: '+esc(x[7])+'</span></div>'+nextBtn();
  }
  return h;
}

/* --- 독해: 빈칸 / 단문 / 순서 --- */
function vBlank(){
  if(!sk.list.length) return skBack()+'<section class="card">문제를 만들 수 없어요.</section>';
  var q=sk.list[sk.i], done=sk.picked!=null;
  var h=skHead('독해 · 빈칸 채우기');
  h+='<section class="card q-prompt"><span class="small muted">빈칸에 들어갈 알맞은 단어를 고르세요.</span><div class="hz s4" style="text-align:left">'+esc(done?q.full:q.text)+'</div>'+
     (done?'<div class="py small">'+esc(q.py)+'</div><div class="small">'+esc(q.ko)+'</div>':'')+'</section>';
  h+=optsHtml(q.opts, done?q.opts.map(function(o,k){ return q.optpy[k]+' · '+q.optko[k]; }):null, q.ans, true);
  if(done) h+=nextBtn();
  return h;
}
function vRead(){
  var x=D.read[sk.list[sk.i]], done=sk.picked!=null;
  var h=skHead('독해 · 단문 독해');
  h+='<section class="card"><div class="row" style="margin-bottom:8px"><span class="small muted">지문을 읽고 질문에 답하세요.</span><span class="spacer"></span><button class="chip" data-act="skpy" aria-pressed="'+sk.showPy+'">병음</button></div>'+
     '<p class="zh passage">'+esc(x[0])+'</p>'+(sk.showPy||done?'<p class="py small" style="margin:6px 0 0">'+esc(x[1])+'</p>':'')+
     (done?'<p class="small" style="margin:8px 0 0">'+esc(x[5])+'</p>':'')+'</section>'+
     '<section class="card q-prompt" style="padding:14px"><b class="zh" style="font-size:18px">'+esc(x[2])+'</b></section>';
  h+=optsHtml(x[3], null, x[4], true);
  if(done) h+=nextBtn();
  return h;
}
function abcLoad(){
  var x=D.abc[sk.list[sk.i]], idx=[0,1,2], p;
  do { p=shuffle(idx); } while(p.join()===idx.join());
  sk.perm=p; sk.seq=[]; sk.checked=false;
}
function vAbc(){
  var x=D.abc[sk.list[sk.i]], L='ABC';
  var h=skHead('독해 · 문장 순서 배열');
  h+='<section class="card" style="display:grid;gap:10px"><span class="small muted">세 문장을 알맞은 순서로 눌러 주세요.</span>'+
    sk.perm.map(function(orig,k){
      var pos=sk.seq.indexOf(k);
      return '<button class="abc'+(pos>=0?' on':'')+'" data-act="abcpick" data-k="'+k+'"'+(sk.checked?' disabled':'')+'><span class="n">'+L[k]+'</span><span class="zh">'+esc(x[0][orig][0])+'</span>'+(pos>=0?'<span class="ord">'+(pos+1)+'</span>':'')+'</button>';
    }).join('')+
    '<div class="answer'+(sk.checked?(sk.good?' right':' wrong'):'')+'" style="min-height:48px">'+(sk.seq.length?sk.seq.map(function(k){ return '<span class="tk">'+L[k]+'</span>'; }).join(''):'<span class="ph">순서대로 쌓여요</span>')+'</div>';
  if(sk.checked){
    var right=[0,1,2].map(function(o){ return L[sk.perm.indexOf(o)]; }).join('');
    h+='<div class="fb '+(sk.good?'good':'bad')+'"><b>'+(sk.good?'정답이에요!':'정답: '+right)+'</b><span class="zh">'+esc(x[0].map(function(s){ return s[0]; }).join('，')+'。')+'</span>'+
       '<span class="py small">'+esc(x[0].map(function(s){ return s[1]; }).join(', '))+'</span><span class="small">'+esc(x[1])+'</span></div>'+nextBtn();
  } else {
    h+='<div class="row"><span class="spacer"></span><button class="btn" data-act="abcclear"'+(sk.seq.length?'':' disabled')+'>초기화</button><button class="btn primary" data-act="abccheck"'+(sk.seq.length===3?'':' disabled')+'>확인</button></div>';
  }
  return h+'</section>';
}
function abcCheck(){
  sk.checked=true;
  sk.good=sk.seq.every(function(k,i){ return sk.perm[k]===i; });
  var l=tlog(); l.q++; if(sk.good){ l.c++; skMark('abc',sk.list[sk.i]); }
  save(); render();
}

/* --- 쓰기: 한→중 작문 --- */
function lcsMarks(a,b){
  var n=a.length, m=b.length, dp=[], i, j;
  for(i=0;i<=n;i++){ dp.push(new Array(m+1).fill(0)); }
  for(i=n-1;i>=0;i--) for(j=m-1;j>=0;j--) dp[i][j]= a[i]===b[j] ? dp[i+1][j+1]+1 : Math.max(dp[i+1][j],dp[i][j+1]);
  var ma=new Array(n).fill(false), mb=new Array(m).fill(false); i=0; j=0;
  while(i<n && j<m){ if(a[i]===b[j]){ ma[i]=mb[j]=true; i++; j++; } else if(dp[i+1][j]>=dp[i][j+1]) i++; else j++; }
  return {len:dp[0][0], a:ma, b:mb};
}
function markHtml(str, marks){
  var out='', k=0;
  Array.from(str).forEach(function(ch){
    if(PUNC_RE.test(ch)){ PUNC_RE.lastIndex=0; out+=esc(ch); return; }
    PUNC_RE.lastIndex=0;
    out+= marks[k++] ? esc(ch) : '<mark>'+esc(ch)+'</mark>';
  });
  return out;
}
function clean(s){ return Array.from(String(s).replace(PUNC_RE,'')); }
function similarity(user, model){
  var a=clean(user), b=clean(model); if(!b.length) return 0;
  var r=lcsMarks(a,b); return Math.round(r.len/Math.max(a.length,b.length)*100);
}
function vCompose(){
  var x=sk.list[sk.i];
  var h=skHead('쓰기 · 한→중 작문');
  h+='<section class="card" style="display:grid;gap:10px"><span class="small muted">다음 우리말을 중국어로 써 보세요. (휴대폰·PC의 중국어 입력기를 켜 주세요)</span>'+
     '<div class="ko" style="font-size:18px">'+esc(x.ko)+'</div>'+
     '<textarea id="cin" class="zh" rows="3" placeholder="여기에 중국어로 입력" '+(sk.checked?'disabled':'')+'>'+esc(sk.input)+'</textarea>';
  if(sk.checked){
    var a=clean(sk.input), b=clean(x.zh), r=lcsMarks(a,b), sc=similarity(sk.input,x.zh);
    h+='<div class="fb '+(sc>=90?'good':'bad')+'"><b>모범 답안과 '+sc+'% 일치</b>'+
       '<span class="small muted">내 답안 (모범 답안에 없는 글자 표시)</span><span class="zh cmp">'+(sk.input.trim()?markHtml(sk.input, r.a):'(입력 없음)')+'</span>'+
       '<span class="small muted">모범 답안 (내 답안에서 빠진 글자 표시)</span><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="zh cmp" style="flex:1">'+markHtml(x.zh, r.b)+'</span>'+spk(x.zh)+'</div>'+
       '<span class="py small">'+esc(x.py)+'</span></div>'+
       '<p class="small muted" style="margin:0">뜻이 같다면 표현이 달라도 괜찮아요. 일치율은 참고용이에요.</p>'+nextBtn();
  } else {
    h+='<div class="row"><button class="btn ghost" data-act="sknext">건너뛰기</button><span class="spacer"></span><button class="btn" data-act="cmodel">답 보기</button><button class="btn primary" data-act="ccheck">확인</button></div>';
  }
  return h+'</section>';
}

/* --- 말하기: 녹음 · 음성 인식 --- */
var rec={mr:null, chunks:[], url:null, t0:0, timer:null};
function recStart(maxSec){
  if(!CAN_REC){ toast('이 브라우저는 녹음을 지원하지 않아요'); return; }
  if(TTS) speechSynthesis.cancel();
  navigator.mediaDevices.getUserMedia({audio:true}).then(function(stream){
    rec.chunks=[]; var mr=new MediaRecorder(stream); rec.mr=mr;
    mr.ondataavailable=function(e){ if(e.data && e.data.size) rec.chunks.push(e.data); };
    mr.onstop=function(){
      stream.getTracks().forEach(function(t){ t.stop(); });
      clearInterval(rec.timer);
      if(rec.url) URL.revokeObjectURL(rec.url);
      rec.url = rec.chunks.length ? URL.createObjectURL(new Blob(rec.chunks,{type:mr.mimeType||'audio/webm'})) : null;
      rec.mr=null; if(tab==='skill') render();
    };
    mr.start(); rec.t0=Date.now();
    rec.timer=setInterval(function(){
      var s=Math.floor((Date.now()-rec.t0)/1000), el=document.getElementById('rect');
      if(el) el.textContent=s+'초'+(maxSec?' / '+maxSec+'초':'');
      if(maxSec && s>=maxSec) recStop();
    },250);
    render();
  }).catch(function(){ toast('마이크를 쓸 수 없어요. 브라우저의 마이크 권한을 확인해 주세요'); });
}
function recStop(){ if(rec.mr && rec.mr.state!=='inactive') rec.mr.stop(); }
function recReset(){
  if(rec.mr){ rec.mr.onstop=null; try{ rec.mr.stream.getTracks().forEach(function(t){ t.stop(); }); rec.mr.stop(); }catch(e){} rec.mr=null; }
  clearInterval(rec.timer);
  if(rec.url){ URL.revokeObjectURL(rec.url); rec.url=null; }
}
function recUi(maxSec){
  if(!CAN_REC) return '';
  if(rec.mr) return '<button class="btn rec on" data-act="recstop">⏹ 녹음 멈추기 <span id="rect">0초</span></button>';
  return '<button class="btn rec" data-act="recstart" data-max="'+(maxSec||0)+'">🎙 '+(rec.url?'다시 녹음':'녹음하기')+'</button>'+
    (rec.url?'<audio controls src="'+rec.url+'" style="width:100%;max-width:320px;height:40px"></audio>':'');
}
function recognize(target){
  if(!SR) return;
  if(TTS) speechSynthesis.cancel();
  var r=new SR(); r.lang='zh-CN'; r.interimResults=false; r.maxAlternatives=1;
  sk.sr={state:'on'}; render();
  r.onresult=function(e){ var t=e.results[0][0].transcript; sk.sr={state:'done', text:t, score:similarity(t,target)}; render(); };
  r.onerror=function(e){ sk.sr={state:'err', msg: e.error==='not-allowed'?'마이크 권한이 필요해요':e.error==='no-speech'?'소리가 들리지 않았어요':'인식하지 못했어요'}; render(); };
  r.onend=function(){ if(sk.sr && sk.sr.state==='on'){ sk.sr={state:'err', msg:'소리가 들리지 않았어요'}; render(); } };
  try{ r.start(); }catch(e){ sk.sr={state:'err', msg:'음성 인식을 시작하지 못했어요'}; render(); }
}
function srUi(target){
  if(!SR) return '';
  var h='<button class="btn" data-act="srgo"'+(sk.sr&&sk.sr.state==='on'?' disabled':'')+'>🗣 '+(sk.sr&&sk.sr.state==='on'?'듣는 중… 말해 보세요':'발음 체크')+'</button>';
  if(sk.sr && sk.sr.state==='done'){
    var r=lcsMarks(clean(sk.sr.text), clean(target));
    h+='<div class="fb '+(sk.sr.score>=80?'good':'bad')+'" style="width:100%"><b>인식 결과 · 일치율 '+sk.sr.score+'%</b><span class="zh cmp">'+markHtml(sk.sr.text, r.a)+'</span>'+
       '<span class="small muted">표시된 글자는 원문과 다르게 인식된 부분이에요. 음성 인식 결과라 참고용으로만 보세요.</span></div>';
  } else if(sk.sr && sk.sr.state==='err') h+='<span class="small muted">'+esc(sk.sr.msg)+'</span>';
  return h;
}
function vShadow(){
  var x=sk.list[sk.i];
  var h=skHead('말하기 · 따라 읽기');
  h+='<section class="card" style="display:grid;gap:10px;justify-items:start">'+
     '<span class="small muted">① 듣기 → ② 소리 내어 따라 말하기 → ③ 녹음해서 원음과 비교</span>'+
     '<div class="hz s4">'+esc(x.zh)+'</div><div class="py">'+esc(x.py)+'</div><div class="small">'+esc(x.ko)+'</div>'+
     '<div class="row">'+(TTS?'<button class="btn primary" data-act="say" data-t="'+esc(x.zh)+'">🔊 원음 듣기</button>':'')+recUi(30)+'</div>'+
     srUi(x.zh)+'</section>'+
     '<div class="row"><button class="btn" data-act="skprev">← 이전</button><span class="spacer"></span><button class="btn primary" data-act="sknext">다음 문장 →</button></div>';
  return h;
}
function vAnswer(){
  var x=D.speak[sk.list[sk.i]];
  var h=skHead('말하기 · 질문에 답하기');
  h+='<section class="card" style="display:grid;gap:10px;justify-items:start">'+
     '<span class="small muted">질문을 듣고 1분 정도 중국어로 대답해 보세요. 녹음한 뒤 모범 답안과 비교해 보세요.</span>'+
     '<div class="row" style="flex-wrap:nowrap;align-items:flex-start;width:100%"><div class="hz s3" style="flex:1">'+esc(x[0])+'</div>'+spk(x[0])+'</div>'+
     '<div class="py small">'+esc(x[1])+'</div><div class="small">'+esc(x[2])+'</div>'+
     '<div class="row">'+recUi(90)+'</div>'+
     '<button class="btn" data-act="amodel" aria-expanded="'+!!sk.model+'">'+(sk.model?'모범 답안 숨기기':'모범 답안 보기')+'</button>';
  if(sk.model){
    h+='<div class="ex" style="margin-top:0"><div class="row"><span class="zh">'+esc(x[3])+'</span>'+spk(x[3])+'</div><span class="py">'+esc(x[4])+'</span><span class="small muted">'+esc(x[5])+'</span></div>'+
       '<p class="small muted" style="margin:0">팁: 「먼저 결론 → 이유 두 가지 → 마무리」 순서로 말하면 1분을 채우기 쉬워요. 首先 / 其次 / 另外 / 总之 같은 연결어를 써 보세요.</p>';
  }
  h+='</section><div class="row"><button class="btn" data-act="skprev">← 이전</button><span class="spacer"></span><button class="btn primary" data-act="sknext">다음 질문 →</button></div>';
  return h;
}

/* ================= 목록 ================= */
var ls={q:'', deck:'w', f:'all', limit:150};
function vList(){
  var h='<input type="search" id="lq" placeholder="한자 · 병음 · 뜻으로 검색" value="'+esc(ls.q)+'" aria-label="검색">'+
    '<div class="row"><div class="chips">'+ORDER.map(function(k){ return '<button class="chip" data-act="ldeck" data-k="'+k+'" aria-pressed="'+(ls.deck===k)+'">'+DECK_NAMES[k]+'</button>'; }).join('')+'</div><span class="spacer"></span>'+
    '<select id="lf" aria-label="상태 필터">'+[['all','전체'],['new','새 카드'],['learning','학습 중'],['mastered','외움'],['star','★ 즐겨찾기']].map(function(o){ return '<option value="'+o[0]+'"'+(ls.f===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select></div>'+
    '<section class="card" id="lbox" style="padding:6px 14px"></section>';
  return h;
}
function norm(s){ return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[\s'’]/g,''); }
function listRows(){
  var q=norm(ls.q.trim()), rows=ITEMS[ls.deck].filter(function(it){
    if(ls.f==='star'){ if(!S.star[it.id]) return false; }
    else if(ls.f!=='all' && status(it.id)!==ls.f) return false;
    if(!q) return true;
    return it.zh.indexOf(ls.q.trim())>=0 || norm(it.py).indexOf(q)>=0 || norm(it.ko).indexOf(q)>=0;
  });
  var box=document.getElementById('lbox');
  if(!rows.length){ box.innerHTML='<p class="muted" style="text-align:center;padding:20px 0;margin:0">해당하는 항목이 없어요.</p>'; return; }
  var st2={new:'',learning:' l',mastered:' m'}, stl={new:'새 카드',learning:'학습 중',mastered:'외움'};
  box.innerHTML='<p class="small muted" style="margin:6px 0">'+rows.length+'개</p><div class="list">'+rows.slice(0,ls.limit).map(function(it){
    var s=status(it.id);
    return '<div class="item"><span class="dot'+st2[s]+'" title="'+stl[s]+'" aria-label="'+stl[s]+'"></span><div class="w"><span class="zh">'+esc(it.zh)+(it.lv?' <span class="lv">'+it.lv+'급</span>':'')+'</span><span class="py">'+esc(it.py)+'</span><span class="k">'+esc(it.ko)+'</span>'+
      (it.ex?'<span class="small muted zh" style="font-size:14px">'+esc(it.ex)+'</span>':'')+'</div>'+spk(it.ex||it.zh)+starBtn(it.id)+'</div>';
  }).join('')+'</div>'+(rows.length>ls.limit?'<div style="text-align:center;padding:10px 0"><button class="btn" data-act="lmore">더 보기 ('+(rows.length-ls.limit)+')</button></div>':'');
}
function bindList(){
  var inp=document.getElementById('lq'), sel=document.getElementById('lf');
  inp.addEventListener('input',function(){ ls.q=inp.value; ls.limit=150; listRows(); });
  sel.addEventListener('change',function(){ ls.f=sel.value; ls.limit=150; listRows(); });
  listRows();
}

/* ---------- 백업 ---------- */
function doExport(){
  var blob=new Blob([JSON.stringify(S)],{type:'application/json'}), a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='hsk4-backup-'+today()+'.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); },1000);
}
function doImport(){
  var f=document.createElement('input'); f.type='file'; f.accept='application/json,.json';
  f.onchange=function(){
    var file=f.files[0]; if(!file) return;
    file.text().then(function(t){
      var d=JSON.parse(t); if(!d || typeof d!=='object' || !d.srs) throw new Error('bad');
      localStorage.setItem(KEY, JSON.stringify(d)); S=load(); st=null; ord=null; toast('기록을 가져왔어요'); render();
    }).catch(function(){ toast('백업 파일을 읽지 못했어요'); });
  };
  f.click();
}

/* ---------- 이벤트 ---------- */
document.getElementById('tabs').addEventListener('click',function(e){ var b=e.target.closest('button[data-tab]'); if(b) go(b.dataset.tab); });
main.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]'); if(!el) return;
  var a=el.dataset.act;
  if(a!=='flip') e.stopPropagation();
  switch(a){
    case 'tab': go(el.dataset.t); break;
    case 'say': speak(el.dataset.t); break;
    case 'star':
      var id=el.dataset.id; if(S.star[id]) delete S.star[id]; else S.star[id]=1; save();
      if(tab==='list') listRows(); else render();
      break;
    case 'flip': flip(); break;
    case 'rate': rate(+el.dataset.g); break;
    case 'deck': S.set.decks[el.dataset.k]=!S.set.decks[el.dataset.k]; save(); startStudy(); render(); break;
    case 'staronly': S.set.starOnly=!S.set.starOnly; save(); startStudy(); render(); break;
    case 'more': tlog().extra=(tlog().extra||0)+10; save(); startStudy(); render(); break;
    case 'qset': var v=el.dataset.v; qz[el.dataset.k]= el.dataset.k==='n'? +v : v; render(); break;
    case 'qstart': qStart(); break;
    case 'qpick': qPick(+el.dataset.k); break;
    case 'qnext': qNext(); break;
    case 'qquit': qz.run=null; render(); break;
    case 'ohint': ord.hint=!ord.hint; render(); break;
    case 'opick': if(ord.checked) break; ord.picked.push(ord.pool.splice(+el.dataset.p,1)[0]); render(); break;
    case 'ounpick': if(ord.checked) break; ord.pool.push(ord.picked.splice(+el.dataset.p,1)[0]); render(); break;
    case 'oclear': ord.pool=ord.pool.concat(ord.picked); ord.picked=[]; render(); break;
    case 'ocheck': oCheck(); break;
    case 'oretry': loadOrder(); render(); break;
    case 'onext': case 'oskip': oNext(); break;
    case 'skback': recReset(); sk={view:'hub'}; render(); window.scrollTo(0,0); break;
    case 'skgo': skStart(el.dataset.v); break;
    case 'qlisten': qz.deck='w'; qz.type='listen'; qz.run=null; go('quiz'); break;
    case 'skpick': skPick(+el.dataset.k); break;
    case 'sknext': skNext(); break;
    case 'skprev': skPrev(); break;
    case 'skpy': sk.showPy=!sk.showPy; render(); break;
    case 'lplay': playListen(); break;
    case 'abcpick': var ak=+el.dataset.k, ai=sk.seq.indexOf(ak); if(ai>=0) sk.seq.splice(ai,1); else sk.seq.push(ak); render(); break;
    case 'abcclear': sk.seq=[]; render(); break;
    case 'abccheck': abcCheck(); break;
    case 'ccheck': sk.checked=true; var cl=tlog(); cl.q++; if(similarity(sk.input,sk.list[sk.i].zh)>=90){ cl.c++; skMark('compose',sk.list[sk.i].id); } save(); render(); break;
    case 'cmodel': sk.checked=true; render(); break;
    case 'recstart': recStart(+el.dataset.max||0); break;
    case 'recstop': recStop(); break;
    case 'srgo': recognize(sk.view==='answer'? D.speak[sk.list[sk.i]][3] : sk.list[sk.i].zh); break;
    case 'amodel': sk.model=!sk.model; render(); break;
    case 'ldeck': ls.deck=el.dataset.k; ls.limit=150; render(); break;
    case 'lmore': ls.limit+=300; listRows(); break;
    case 'export': doExport(); break;
    case 'import': doImport(); break;
    case 'reset':
      if(confirm('모든 학습 기록과 즐겨찾기를 지울까요? 되돌릴 수 없어요.')){ var keep=S.set; S=load(); S.srs={}; S.star={}; S.log={}; S.ord={}; S.set=keep; save(); st=null; ord=null; toast('초기화했어요'); render(); }
      break;
  }
});
main.addEventListener('input',function(e){ if(e.target.id==='cin') sk.input=e.target.value; });
main.addEventListener('change',function(e){
  var el=e.target, k=el.dataset && el.dataset.set; if(!k) return;
  if(el.type==='checkbox') S.set[k]=el.checked;
  else if(k==='newPerDay'||k==='rate') S.set[k]=+el.value;
  else S.set[k]=el.value;
  save(); if(k==='newPerDay') render();
});
document.addEventListener('keydown',function(e){
  if(e.target.closest && e.target.closest('input,select,textarea')) return;
  if(e.metaKey||e.ctrlKey||e.altKey) return;
  if(tab==='study' && st && st.queue[0]){
    if((e.key===' '||e.key==='Enter') && !e.target.closest('button:not(.flash)')){ e.preventDefault(); if(!st.flipped) flip(); else rate(2); }
    else if(st.flipped && /^[1-4]$/.test(e.key)) rate(+e.key-1);
  } else if(tab==='quiz' && qz.run && !qz.run.end){
    var q=qz.run.qs[qz.run.i];
    if(q.picked==null && /^[1-4]$/.test(e.key)) qPick(+e.key-1);
    else if(q.picked!=null && e.key==='Enter'){ e.preventDefault(); qNext(); }
  }
});
document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible' && tab==='home') render(); });

go('home');
})();
