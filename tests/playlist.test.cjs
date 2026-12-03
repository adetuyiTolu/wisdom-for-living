const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function component(desktop=true){
 const html=fs.readFileSync('index.html','utf8');
 const start=html.indexOf('class Component extends DCLogic');
 const code=html.slice(start,html.indexOf('</script>',start));
 const context={window:{matchMedia:()=>({matches:desktop})},document:{querySelector:()=>({focus(){}})},DCLogic:class {props={};setState(update,done){Object.assign(this.state,typeof update==='function'?update(this.state):update);done?.();}}};
 vm.createContext(context);vm.runInContext(code+';globalThis.instance = new Component();',context);
 const c=context.instance;c.state.active=1;c.state.activeVideoIndex=1;
 return c;
}
function videoPillarIndices(c){return c.pillarsData.map((p,i)=>p.videos?i:-1).filter(i=>i>=0);}
test('every click in both playlists requests only that exact video ID',()=>{
 const c=component();
 for(const pillarIndex of videoPillarIndices(c)){
  c.state.active=pillarIndex;c.state.activeVideoIndex=pillarIndex;const p=c.getVideoPillar();
  for(const [i,video] of p.videos.entries()){
   c._playback={restartVideo(){},capture(){c.state.playingVideoId=p.videos[(i+1)%p.videos.length].id;}};
   c.selectVideo(video.id);
   const url=new URL(c.renderVals().videoSrc);
   assert.equal(url.pathname,'/embed/'+video.id);
   assert.equal(url.searchParams.has('playlist'),false);
   assert.equal(url.searchParams.has('list'),false);
   assert.equal(c.playbackContext().videoId,video.id);
   assert.equal(c.getCurrentVideoId(p),video.id);
   assert.deepEqual(Array.from(c.renderVals().playlistVideos).filter(v=>v.isCurrent==='true').map(v=>v.id),[video.id]);
  }
 }
});
test('player metadata updates the current row without changing the requested embed',()=>{
 const c=component(),p=c.getVideoPillar();c.selectVideo(p.videos[3].id);
 const src=c.renderVals().videoSrc, playerKey=c.renderVals().videoPlayerKey;
 c.state.playingVideoId=p.videos[4].id;
 assert.equal(c.renderVals().videoSrc,src);
 assert.equal(c.renderVals().videoPlayerKey,playerKey);
 assert.equal(c.renderVals().playlistVideos.filter(v=>v.isCurrent==='true')[0].id,p.videos[4].id);
 c.playNext();assert.equal(c.state.manualVideoId,p.videos[5].id);
 c.playPrevious();assert.equal(c.state.manualVideoId,p.videos[4].id);
});
test('invalid selection cannot replace a listed video',()=>{
 const c=component();c.selectVideo('not-a-listed-video');assert.equal(c.state.manualVideoId,null);
});

test('reselecting the original video after auto-advance recreates its player',()=>{
 const c=component(),p=c.getVideoPillar();c.selectVideo(p.videos[2].id);
 const key=c.renderVals().videoPlayerKey,src=c.renderVals().videoSrc;
 c.state.playingVideoId=p.videos[3].id;c.selectVideo(p.videos[2].id);
 assert.equal(c.renderVals().videoSrc,src);
 assert.notEqual(c.renderVals().videoPlayerKey,key);
 assert.equal(c.getCurrentVideoId(p),p.videos[2].id);
});

test('desktop playlist stays open on selection; mobile overlay closes',()=>{
 for(const desktop of [true,false]){
  const c=component(desktop);const pillarIndex=c.pillarsData.findIndex(p=>p.videos&&!p.portrait);c.state.active=pillarIndex;c.state.activeVideoIndex=pillarIndex;c.state.playlistOpen=true;c.selectVideo(c.getVideoPillar().videos[1].id);
  assert.equal(c.state.playlistOpen,desktop);
 }
});

test('portrait overlay still closes after selection on narrower desktops',()=>{
 const c=component(true);c.state.playlistOpen=true;c.selectVideo(c.getVideoPillar().videos[1].id);
 assert.equal(c.state.playlistOpen,false);
});


test('a playlist choice requests sound in the initial embed; automatic advance preserves the initial mute policy',()=>{
 const c=component();
 assert.equal(new URL(c.renderVals().videoSrc).searchParams.get('mute'),'1');
 c.stepVideo(1);
 assert.equal(new URL(c.renderVals().videoSrc).searchParams.get('mute'),'1');
 c.renderVals().playlistVideos[0].onClick();
 assert.equal(new URL(c.renderVals().videoSrc).searchParams.get('mute'),'0');
 c.playNext();
 assert.equal(new URL(c.renderVals().videoSrc).searchParams.get('mute'),'0');
});

test('choosing the active channel requests sound without replacing its player',()=>{
 const c=component();let requests=0;c._playback={enableSound(){requests++;}};
 const key=c.renderVals().videoPlayerKey;c.setActive(1);
 assert.equal(requests,1);assert.equal(c.renderVals().videoPlayerKey,key);
});
