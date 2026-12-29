'use strict';
// 190 年附近的郡级治所与军事地点。坐标为遗址或历史地望的近似参考点。
// 区域参考点不能作为已考古确认的城址。年代以包含端点的公元年表示。
globalThis.AsiaV03Places=(()=>{
 const sources={
  s1:'https://www.shidianguji.com/book/LS0003/chapter/1j7lpp6k02wbp_286',
  s2:'https://zh.wikisource.org/wiki/後漢書/卷110',
  s3:'https://zh.wikisource.org/wiki/後漢書/卷111',
  s4:'https://zh.wikisource.org/wiki/後漢書/卷112',
  s5:'https://www.chinakongzi.org/content/2865_35846.html',
  gansu:'https://www.gsdfszw.org.cn/gssz/dyl/dsjjszx/201612/P020170214612935151730.pdf',
  wudu:'https://www.gsdfszw.org.cn/gsxz/lns_274/wdq/201708/P020180416576486874910.pdf',
  anding:'https://gsdfszw.org.cn/gsxz/qys_275/zyx/201708/P020170814644075866199.pdf',
  anyi:'https://tgaz.fudan.edu.cn/tgaz/placename/hvd_95291',
  huai:'https://tgaz.fudan.edu.cn/tgaz/placename/hvd_82504',
  gaoling:'https://dfz.shaanxi.gov.cn/zslm/fzzlk/xbsxsxz/xbsxz/xas_16198/201405/P020240923619020709431.pdf',
  huaili:'https://www.shidianguji.com/book/HY0343/chapter/1k4ic1j8peckl',
  yangdi:'https://www.changge.gov.cn/BigFileUpLoadStorage/temp/2023-06-15/ced282ca-1d3a-4b9c-9c1c-3d8bac416321/长葛史志资料及研究_79-117页.pdf',
  luoyang:'https://www.ndrc.gov.cn/xwdt/ztzl/dyhgjwhgy/202209/t20220921_1335876.html',
  xuchang:'https://wgl.xuchang.gov.cn/zcfg/004006/20221228/d1fe2a74-9452-4c05-a7fc-332f0e86e1cf.html',
  ye:'https://wenwu.hebei.gov.cn/system/2025/04/22/030339660.shtml',
  jiangling:'https://www.lsdlyj.com.cn/CN/Y2020/V40/I2/52',
  nanyang:'https://wlt.hubei.gov.cn/bmdt/ztzl/zshb/201912/t20191226_1799409.shtml',
  luo:'https://tgaz.fudan.edu.cn/tgaz/placename/hvd_44430',
  qin:'https://zh.wikisource.org/wiki/三國志/卷32',
  gates:'https://zh.wikisource.org/wiki/三國志/卷28',
  shu:'https://zh.wikisource.org/wiki/晉書/卷014',
  beidi:'https://www.nopss.gov.cn/NMediaFile/2013/0402/MAIN201304021557000480494521470.pdf#page=2',
  jieting:'https://story.gscn.com.cn/system/2025/02/19/013282665.shtml',
  tong:'https://m.fx361.com/news/2018/0307/18419729.html'
 };
 // [州, 郡级单位, 单位编号, 治所县, 经度, 纬度, 史料, 地望资料, 别名, 说明]
 // 郡国志记录的县序不能直接当作郡治，以下按治所另行选取。
 const rows=[
  ['司隶','河南尹','henan','洛阳',112.65,34.73,'s1','luoyang',['雒阳'],'汉魏洛阳故城'],
  ['司隶','河内郡','henei','怀',112.98,35.03,'s1','huai',['怀县'],'武陟怀城遗址范围'],
  ['司隶','河东郡','hedong','安邑',111.22,35.15,'s1','anyi',[],'夏县禹王城一带'],
  ['司隶','弘农郡','hongnong','弘农',110.83,34.58,'s1',null,['弘农县'],'灵宝旧城区域，东汉郡治点待核'],
  ['司隶','京兆尹','jingzhao','长安',108.89,34.33,'s1',null,['汉长安'],'汉长安城'],
  ['司隶','左冯翊','fengyi','高陵',109.10,34.48,'s1','gaoling',[],'高陵故城范围'],
  ['司隶','右扶风','fufeng','槐里',108.53,34.27,'s1','huaili',[],'兴平槐里故城范围'],
  ['凉州','汉阳郡','hanyang','冀',105.30,34.74,'s5','gansu',['冀县','天水'],'甘谷一带，治址有争议'],
  ['凉州','陇西郡','longxi','狄道',103.86,35.84,'s5','gansu',[],'临洮附近'],
  ['凉州','武都郡','wudu','下辨',105.74,33.74,'s5','wudu',['下辨道'],'成县西北与徽县西说并存'],
  ['凉州','安定郡','anding','临泾',107.19,35.58,'s5','anding',[],'镇原附近'],
  ['凉州','金城郡','jincheng','允吾',102.76,36.27,'s5','gansu',[],'永靖一带，郡治地望有争议'],
  ['凉州','北地郡','beidi','富平',106.20,37.92,'s5','beidi',[],'永初五年内徙池阳，永建四年复迁。取吴忠南关马湖附近候选点，汉末是否再徙待核'],
  ['益州','汉中郡','hanzhong','南郑',107.045,33.083,'s5',null,['南郑县'],'汉中盆地南郑'],
  ['益州','广汉郡','guanghan','雒',104.28,30.98,'s5','luo',['雒县','雒城'],'古城位置有城北与城南说'],
  ['益州','蜀郡','shu','成都',104.07,30.66,'s5',null,[],'成都古城区域'],
  ['益州','巴郡','ba','江州',106.583,29.577,'s5',null,[],'重庆古江州城区域'],
  ['益州','犍为郡','qianwei','武阳',103.83,30.20,'s5',null,[],'彭山古武阳区域'],
  ['益州','广汉属国','guanghan-suguo','阴平道',104.68,32.95,'s5',null,['阴平'],'属国都尉治与后置阴平郡须区分，治址待核'],
  ['荆州','南阳郡','nanyang','宛',112.53,32.99,'s2','nanyang',['宛县'],'汉宛城'],
  ['荆州','南郡','nan','江陵',112.20,30.42,'s4','jiangling',[],'郢城、江陵对应关系有讨论'],
  ['荆州','江夏郡','jiangxia','西陵',114.60,30.70,'s4',null,['西陵县'],'江夏郡治说有西陵、安陆等分歧，区域待核'],
  ['荆州','武陵郡','wuling','临沅',111.70,29.03,'s4',null,[],'常德古临沅区域'],
  ['荆州','长沙郡','changsha','临湘',112.98,28.20,'s4',null,['长沙'],'长沙古城区域'],
  ['豫州','颍川郡','yingchuan','阳翟',113.45,34.17,'s2','yangdi',[],'禹州古阳翟区域'],
  ['豫州','汝南郡','runan','平舆',114.62,32.96,'s2',null,[],'郡治历时变更，平舆与上蔡说须核对'],
  ['豫州','陈国','chen','陈',114.85,33.73,'s2',null,['陈县','陈都'],'淮阳古陈城区域'],
  ['豫州','梁国','liang','睢阳',115.55,34.37,'s2',null,[],'商丘古城区域'],
  ['豫州','沛国','pei','相',116.95,33.91,'s2',null,['相县'],'今淮北相城区域'],
  ['兖州','陈留郡','chenliu','陈留',114.46,34.75,'s3',null,[],'陈留镇古城区域'],
  ['兖州','东郡','dong','濮阳',115.03,35.69,'s3',null,[],'古濮阳城区域'],
  ['兖州','济阴郡','jiyin','定陶',115.56,35.07,'s3',null,[],'定陶古城区域'],
  ['兖州','山阳郡','shanyang','昌邑',116.12,35.07,'s3',null,[],'巨野昌邑故城区域'],
  ['冀州','魏郡','wei','邺',114.55,36.27,'s2','ye',[],'邺北城附近'],
  ['冀州','赵国','zhao','邯郸',114.48,36.60,'s2',null,[],'邯郸故城区域'],
  ['冀州','巨鹿郡','julu','廮陶',114.84,37.05,'s2',null,[],'古廮陶区域，治所位置待核'],
  ['并州','上党郡','shangdang','长子',112.87,36.12,'s2',null,[],'长子古城区域'],
  ['并州','西河郡','xihe','离石',111.13,37.52,'s5',null,[],'东汉末内迁后郡治复杂，待核'],
  ['并州','太原郡','taiyuan','晋阳',112.47,37.71,'s5',null,[],'晋阳古城区域'],
  ['兖州','泰山郡','taishan','奉高',117.10,36.24,'s3',null,[],'泰安东部奉高故城区域'],
  ['豫州','鲁国','lu','鲁',116.99,35.60,'s2',null,[],'曲阜鲁城区域'],
  ['冀州','平原郡','pingyuan','平原',116.44,37.17,'s3',null,[],'平原古县区域'],
  ['益州','越巂郡','yuesui','邛都',102.27,27.90,'s5',null,[],'西昌邛都区域，具体治址待核'],
  ['兖州','济北国','jibei','卢',116.42,36.41,'s3',null,[],'长清古卢县区域'],
  ['兖州','东平国','dongping','无盐',116.45,35.95,'s3',null,[],'东平古无盐县区域'],
  ['兖州','任城国','rencheng','任城',116.59,35.39,'s3',null,[],'济宁古任城区域']
 ];
 const cities=rows.map(([zhou,unitName,unitId,county,lon,lat,history,location,aliases,note])=>({
  id:'city:'+unitId,unitId,unitName,zhou,county,name:county==='冀'?'冀县':county,type:'city',lon,lat,aliases,
  from:190,to:280,source:sources[history],locationSource:location?sources[location]:null,
  confidence:location?'regional':'low',note
 }));
 // 后期拆郡和迁治独立记录。未完成治址核验的郡不自动生成。
 const changes=[
  {id:'city:hanyang',from:220,to:280,unitName:'天水郡'},
  {id:'city:ba',from:221,to:280,unitName:'巴郡'},
  {id:'fort:zhong',from:208,to:280,type:'city',unitId:'xiangyang',unitName:'襄阳郡',county:'襄阳'},
 ];
 const laterCities=[
  ['益州','巴西郡','baxi','阆中',105.97,31.58,'巴郡分置'],
  ['益州','巴东郡','badong','鱼复',109.56,31.04,'巴郡分置，先名固陵'],
  ['益州','梓潼郡','zitong','梓潼',105.17,31.64,'分广汉置'],
  ['益州','江阳郡','jiangyang','江阳',105.44,28.88,'分犍为置']
 ].map(([zhou,unitName,unitId,county,lon,lat,note])=>({
  id:unitId==='badong'?'place:yufu':'city:'+unitId,unitId,unitName,zhou,county,name:county,type:'city',lon,lat,aliases:[],
  from:221,to:280,source:sources.shu,locationSource:null,confidence:'low',note
 }));
 laterCities.push({
  id:'place:fangling',unitId:'xincheng',unitName:'新城郡',zhou:'荆州',county:'房陵',name:'房陵',type:'city',
  lon:110.74,lat:32.06,aliases:[],from:220,to:280,source:sources.shu,locationSource:null,
  confidence:'low',note:'曹魏新城郡治候选，迁治年代待核'
 });
 const forts=[
  ['jieting','街亭',106.05,34.72,'jieting','街亭战场位置有多说，取陇城附近示意',228,280],
  ['pixian','郫县',103.90,30.81,'s5','郫县附近，避让成都城池占地',190,280],
  ['fuxian','涪县',104.775,31.47,'s5','汉涪县区域参考，非独立郡治',190,280],
  ['shangyong','上庸',110.05,32.26,'s5','上庸县古址待核，后期属新城郡',190,280],
  ['fangling','房陵',110.74,32.06,'s5','房陵县区域参考',190,219],
  ['yufu','鱼复',109.56,31.04,'s5','鱼复县区域参考',190,220],
  ['zidong','葭萌',105.83,32.30,'qin','葭萌县与关址对应待核',190,280],
  ['xia','夷陵',111.29,30.70,'s4','夷陵县区域参考',190,280],
  ['xucheng','许',113.93,33.89,'xuchang','汉魏许都城址，颍川属县',190,280],
  ['xinye','新野',112.37,32.51,'s2','新野县区域参考',190,280],
  ['fancheng','樊城',112.14,32.07,'qin','襄阳北岸城寨，非郡治',190,280],
  ['zhong','襄阳',112.14,32.01,'s4','南郡属县，后期分置襄阳郡',190,213],
  ['bo','僰道',104.63,28.77,'s5','犍为属县区域参考',190,280],
  ['lu','临江',107.57,30.28,'s5','巴郡属县区域参考',190,280],
  ['zhu','朱提',103.72,27.34,'s5','县址位置待核，非 190 年郡治',190,280]
 ];
 const passes=[
  ['yangping','阳平关',106.61,33.15,'qin','勉县武侯镇附近古关说'],
  ['jianmen','剑门关',105.57,32.215,'shu','剑门山峡口，设关年代有争议'],
  ['ziwu','子午关',108.90,34.00,'qin','子午道北口示意，具体关址有争议'],
  ['wuguan','武关',110.70,33.49,'s1','丹凤武关区域'],
  ['hangu','汉函谷关',112.16,34.74,'s1','新安汉函谷关'],
  ['hulao','虎牢关',113.19,34.85,'s1','汜水虎牢区域'],
  ['tong','潼关',110.25,34.55,'tong','汉潼关与后世关址有别，211 年见载，现点为区域参考',211,280],
  ['sanguan','散关',107.10,34.25,'qin','陈仓南侧关道位置待核',190,280]
 ];
 function military(rows,type){
  return rows.map(([id,name,lon,lat,source,note,from=190,to=280])=>({
   id:id==='yufu'||id==='fangling'?'place:'+id:type+':'+id,name,type,lon,lat,from,to,source:sources[source],
   locationSource:null,confidence:'low',note,aliases:[]
  }));
 }
 // 军事地点与历史郡级单位的关系。null 表示战场归属或郡界待核。
 // 单位名称从对应年代的城市记录读取。
 const administrativeParents={
  'fort:jieting':'hanyang','fort:pixian':'shu','fort:fuxian':'guanghan',
  'fort:shangyong':'hanzhong','place:fangling':'hanzhong','place:yufu':'ba',
  'fort:zidong':'guanghan','fort:xia':'nan','fort:xucheng':'yingchuan',
  'fort:xinye':'nanyang','fort:fancheng':'nanyang','fort:zhong':'nan',
  'fort:bo':'qianwei','fort:lu':'ba','fort:zhu':'qianwei',
  'pass:yangping':'hanzhong','pass:jianmen':null,'pass:ziwu':null,
  'pass:wuguan':null,'pass:hangu':'hongnong','pass:hulao':'henan',
  'pass:tong':'hongnong','pass:sanguan':'fufeng'
 };
 // 县名与军事地标分开保存。街泉与街亭的对应存在争议，作为候选处理。
 const fortCounties={
  'fort:jieting':['街泉','街亭','街泉县与街亭的对应有争议，县名暂取候选'],
  'fort:fancheng':[null,'樊城','汉水北岸，与襄阳隔江相望；邓县治所位于北侧邓城遗址，县属仍待核'],
  'fort:zhong':['襄阳','襄阳','208 年后襄阳郡治'],
  'fort:pixian':['郫','郫县'], 'fort:fuxian':['涪','涪县'],
  'fort:shangyong':['上庸','上庸'], 'place:fangling':['房陵','房陵'],
  'place:yufu':['鱼复','鱼复'], 'fort:zidong':['葭萌','葭萌'],
  'fort:xia':['夷陵','夷陵'], 'fort:xucheng':['许','许'],
  'fort:xinye':['新野','新野'], 'fort:bo':['僰道','僰道'],
  'fort:lu':['临江','临江'], 'fort:zhu':['朱提','朱提']
 };
 // At 10 km resolution the river crosses the original Xiangyang cell. The
 // V2 game grid uses the nearest suitable southern bank cell for the city.
 const mapV2Placements={
  'fort:zhong':{k:365305,note:'V2 按汉水格网移至南岸邻格；原始经纬度仍为襄阳历史地望'}
 };
 return {sources,places:[...cities,...laterCities,...military(forts,'fort'),...military(passes,'pass')],changes,administrativeParents,fortCounties,mapV2Placements};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaV03Places;
