(function(g){
 const entries=[
 ['workflow','从地图到剧本','<ol><li>在<a href="studio.html?tab=map">全国地图编辑器</a>打开或编辑东亚主图，检查地形、道路、通行与城关并保存源档。</li><li>使用地图页面的游戏渲染生成地图版本；检查全幅与汉中裁切底图、城关和路线。</li><li>在<a href="studio.html?tab=scenarios">剧本编辑器</a>打开或新建剧本，配置势力、城关、武将、部队和胜利条件。东汉汉中选择对应地图版本。</li><li>保存草稿并试玩新局，核对开局位置、城关、补给与胜负条件；确认后发布。修改武将和规则时分别使用相应编辑器并保存。</li></ol>'],
 ['sources','文件与编辑器','<p><a href="studio.html?tab=officers">武将</a>维护 <code>officers.js</code>；<a href="studio.html?tab=rules">游戏机制</a>维护 <code>game-data.js</code> 和 <code>grain.js</code>。正式剧本数据位于 <code>scenarios/&lt;id&gt;.js</code>，目录是 <code>scenarios/catalog.js</code>，上架状态和顺序是 <code>scenarios/live.js</code>。草稿在本地 <code>.studio-drafts/</code>，保存草稿不等于发布。</p><p>东亚源地图用全国地图编辑器维护，秦川旧图使用<a href="studio.html?tab=qin">秦川旧图编辑器</a>。旧图和东亚主图使用不同格式，不能互换。项目数据只在对应来源维护，不手抄副本。</p>'],
 ['dependencies','剧本依赖并不相同','<p>东汉汉中使用东亚地图及 <code>hanzhong-v2.js</code>、<code>hanzhong-v2-studio.js</code> 和名单数据，正式剧本文件可包含覆盖配置；地图版本由剧本的 <code>mapVersion</code> 绑定。秦川旧剧本使用原秦川地图与各自剧本文件，旧版汉中保留原路径；不要假设更换东亚版本会改变所有剧本。</p><p>已有存档保存当局状态，修改剧本后请开新局验证。地图改动可能影响引用的城关、初始部队位置、通行和粮道，必须逐项检查。</p>'],
 ['versions','渲染与版本绑定','<p>东亚地图一键渲染生成 <code>maps/versions/&lt;16位版本ID&gt;/</code>，其中 <code>source.asia</code> 是源档，<code>map.js</code> 是地图数据，<code>full.webp</code> 是全幅游戏底图，<code>hanzhong.webp</code> 是汉中底图，<code>manifest.json</code> 记录版本信息。保留整套文件；图片和地图数据须来自同一版本。</p><p>为东汉汉中剧本选择目标版本，保存草稿后试玩，确认地图和数据一致再发布。重新渲染产生新版本，不会自动替换已绑定版本。游戏渲染底图与编辑器检查图层是不同产物。</p>'],
 ['publish','发布、回退与排错','<p>发布或撤回先更新本地正式数据，再隔离提交并推送，最后核验 Pages；本地保存成功不代表线上已更新。线上页面可能需要等待部署或刷新缓存。回退历史版本时，选择需要恢复的剧本内容和地图版本，重新提交发布，并重新验证新局。</p><p>渲染失败时检查源档、服务状态及错误提示，不要发布不完整版本；找不到地图版本时检查版本目录及清单是否齐全。试玩与预期不同，先确认所选剧本、地图版本、草稿与正式状态，再开新局检查。保存冲突时先导出草稿备份并刷新；遇到部署失败，保留错误信息，检查提交和线上实际版本后重试。</p>']
 ];
 function scenarioRows(){
  const runtime=g.StudioScenarioRuntime;
  if(!runtime)return '<p>剧本目录尚未加载。</p>';
  const rows=runtime.allCatalog(g.studioScenarios||{}).map(({id,title})=>{
   const patch=g.studioScenarios?.[id]||{}, source=patch.$base||id;
   const kind=patch.scenario?.map||g.scenarioDefinitions?.[source]?.scenario?.map||source;
   const east=kind==='hanzhong-donghan'||kind==='hanzhong'&&id==='hanzhong';
   const version=patch.mapVersion, js=east?(version?'maps/versions/'+version+'/map.js':'maps/asia-hanzhong.js'):'maps/qinchuan-10km-v2.js';
   const img=east?(version?'maps/versions/'+version+'/hanzhong.webp':'maps/asia-hanzhong-game.webp'):(typeof battleMap!=='undefined'&&battleMap.background||'未配置底图');
   const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
   return '<tr><td>'+esc(title)+'<br><code>'+esc(id)+'</code></td><td><code>scenarios/'+esc(id)+'.js</code></td><td><code>'+esc(js)+'</code><br><code>'+esc(img)+'</code></td><td><a href="studio.html?tab=scenarios">剧本编辑器</a>中选择该剧本；<a href="studio.html?tab='+ (east?'map':'qin') +'">'+(east?'全国地图':'秦川旧图')+'</a></td></tr>'
  }).join('');
  return '<p>下表从当前目录和正式配置生成。默认地图路径适用于普通剧本入口；秦川底图来自地图数据的 background，land 参数可改用逐格绘制；特殊 URL 参数可能改变渲染。</p><div style="overflow:auto"><table><thead><tr><th>剧本 / ID</th><th>正式数据</th><th>地图 JS / WebP</th><th>编辑入口</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
 }
 entries.splice(2,0,['scenario-files','逐剧本文件与入口',scenarioRows()]);
 g.EditorGuide={entries,html:()=>'<div class="notes editor-guide">'+entries.map(([id,title,content])=>'<article id="'+id+'" tabindex="-1"><h3>'+title+'</h3>'+content+'</article>').join('')+'</div>'};
})(globalThis);
