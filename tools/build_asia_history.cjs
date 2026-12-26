'use strict';
// Rebuild the curated historical layer and modern river reference from local Natural Earth.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..');
function unzip(buf) {
  let end=-1;
  for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--)
    if(buf.readUInt32LE(i)===0x06054b50){end=i;break;}
  if(end<0)throw Error('ZIP directory missing');
  const files=new Map();
  let p=buf.readUInt32LE(end+16);
  for(let n=buf.readUInt16LE(end+10);n--;){
    if(buf.readUInt32LE(p)!==0x02014b50)throw Error('Invalid ZIP directory');
    const method=buf.readUInt16LE(p+10),size=buf.readUInt32LE(p+20);
    const nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32);
    const name=buf.toString('utf8',p+46,p+46+nl),offset=buf.readUInt32LE(p+42);
    const start=offset+30+buf.readUInt16LE(offset+26)+buf.readUInt16LE(offset+28);
    const raw=buf.subarray(start,start+size);
    files.set(name,method===0?raw:method===8?zlib.inflateRawSync(raw):(()=>{throw Error('Unsupported ZIP method')})());
    p+=46+nl+el+cl;
  }
  return files;
}
function readNaturalEarth(zip) {
  const files=unzip(zip),base='ne_10m_rivers_lake_centerlines';
  const db=files.get(base+'.dbf'),sh=files.get(base+'.shp');
  if(!db||!sh)throw Error('Natural Earth river files missing');
  const fields=[];
  for(let p=32;db[p]!==13;p+=32)
    fields.push([db.toString('ascii',p,p+11).split('\0')[0],db[p+16]]);
  const head=db.readUInt16LE(8),len=db.readUInt16LE(10),records=db.readUInt32LE(4);
  const out=[];
  let pos=100;
  for(let i=0;i<records&&pos+8<=sh.length;i++){
    const bytes=sh.readUInt32BE(pos+4)*2, start=pos+8;pos=start+bytes;
    let q=head+i*len+1;const props={};
    for(const [field,width] of fields){props[field]=db.toString('utf8',q,q+width).replace(/\0.*$/s,'').trim();q+=width;}
    const type=sh.readUInt32LE(start);
    if(type!==3&&type!==13&&type!==23)continue;
    const parts=sh.readUInt32LE(start+36),points=sh.readUInt32LE(start+40);
    const indices=Array.from({length:parts},(_,j)=>sh.readUInt32LE(start+44+j*4));
    indices.push(points);
    const xy=start+44+parts*4,lines=[];
    for(let j=0;j<parts;j++){
      const line=[];
      for(let k=indices[j];k<indices[j+1];k++)
        line.push([sh.readDoubleLE(xy+16*k),sh.readDoubleLE(xy+16*k+8)]);
      if(line.length>1)lines.push(line);
    }
    out.push({props,lines});
  }
  return out;
}
const sources={
  luoyang:'https://www.ndrc.gov.cn/xwdt/ztzl/dyhgjwhgy/202209/t20220921_1335876.html',
  xuchang:'https://wgl.xuchang.gov.cn/zcfg/004006/20221228/d1fe2a74-9452-4c05-a7fc-332f0e86e1cf.html',
  xiapi:'https://jsnews.jschina.com.cn/zt2023/ztgk_2023/202303/t20230324_3186764.shtml',
  nanyang:'https://wlt.hubei.gov.cn/bmdt/ztzl/zshb/201912/t20191226_1799409.shtml',
  jiangling:'https://m-www.hbww.org.cn/kgyj/p/6388.html',
  jianye:'https://dfz.nanjing.gov.cn/gzdt/202403/t20240315_4186987.html',
  shouchun:'https://www.shouxian.gov.cn/group1/M00/16/8E/rB406mS6VrGAFNzGAI2Kb7RtUQY512.pdf',
  panyu:'https://www.beijinglu.yuexiu.gov.cn/bjl/sj_bjl/lydl_bjl_sj/jd_bjl_sj/qnsy_bjl_sj/index.shtml',
  linzi:'https://archaeology.pku.edu.cn/info/1031/4579.htm',
  ye:'https://wenwu.hebei.gov.cn/system/2025/04/22/030339660.shtml',
  yumen:'https://story.gscn.com.cn/system/2023/09/13/013024477.shtml',
  yangguan:'https://paper.people.com.cn/fcyym/html/2023-11/24/content_26030434.htm',
  hulao:'https://www.xingyang.gov.cn/bmdt/9869939.jhtml',
  dianchi:'https://paper.people.com.cn/rmrb/pc/content/202501/25/content_30053868.html',
  jiaozhi:'https://www.toua-u.ac.jp/wp-content/uploads/2023/04/5ee9481d438c39bb8277f4a86e4e8875.pdf',
  yiling:'https://cssn.cn/lsx/lsx_zgs/202210/t20221024_5552501.shtml',
  tongguan:'https://hzdqw.hanzhong.gov.cn/hzdfz/zjsy/202211/b1c7dbe37fd54eadbe05d199901144a4.shtml',
  wuchi:'https://www.thepaper.cn/newsDetail_forward_22919826',
  lingqu:'https://m.ccdi.gov.cn/content/ba/29/80927.html',
  xiangyang:'https://news.cjn.cn/hbpd_19912/yw_19915/202610/t5351518.htm',
  hanwei:'https://zh.wikisource.org/wiki/三國志/卷01',
  junEast:'https://zh.wikisource.org/wiki/後漢書/卷111',
  junSouth:'https://zh.wikisource.org/wiki/後漢書/卷112',
  junNorth:'https://zh.wikisource.org/wiki/後漢書/卷113',
  junCentral:'https://zh.wikisource.org/wiki/後漢書/卷110',
  jingRoad:'https://www.nywwkg.com/index.php?a=show&c=index&catid=42&id=134&m=content',
  shu:'https://zh.wikisource.org/wiki/三國志/卷32',
  wu:'https://zh.wikisource.org/wiki/三國志/卷47',
  zhouyu:'https://zh.wikisource.org/wiki/三國志/卷54',
  hexi:'https://www.gswbj.gov.cn/a/2023/09/15/18638.html',
  qinchu:'https://www.cssn.cn/skgz/bwyc/202211/t20221111_5563221.shtml',
  xiaohan:'https://silkroadshow.cn/relics_12_show.html',
  guan:'https://news.12371.cn/2012/12/24/ARTI1356334950824203.shtml',
  lingqu:'https://m.fx361.com/news/2019/1215/12968188.html',
  changjiang:'https://www.cssn.cn/dkzgxp/zgxp_zgshkx/2021nd2q/202208/t20220822_5479763.shtml',
  ne:'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/'
};
// Coordinates are approximate modern reference locations. Archaeological sites
// are identified in the notes; these points do not describe city walls.
const siteRows=[
  ['洛阳',112.65,34.73,'luoyang','汉魏洛阳故城'],
  ['许',113.93,33.89,'xuchang','汉魏许都故城'],
  ['邺',114.55,36.27,'ye','邺北城附近，曹操于 204 年攻取'],
  ['下邳',117.95,34.20,'xiapi','今睢宁古邳镇附近'],
  ['宛',112.53,32.99,'nanyang','汉宛城一带'],
  ['襄阳',112.14,32.01,'xiangyang','汉魏襄阳城一带'],
  ['江陵',112.20,30.42,'jiangling','郢城与江陵治所的对应仍有讨论'],
  ['建业',118.78,32.06,'jianye','秣陵改名建业，城址范围示意',211],
  ['寿春',116.79,32.56,'shouchun','今寿县古城一带'],
  ['番禺',113.27,23.13,'panyu','秦汉番禺城一带'],
  ['临淄',118.31,36.86,'linzi','齐故城一带'],
  ['平舆',114.62,32.96,'junCentral','汉汝南郡属县，今平舆一带'],
  ['陈留',114.46,34.75,'hanwei','今陈留镇附近'],
  ['濮阳',115.03,35.69,'hanwei','古濮阳城区域参考'],
  ['邯郸',114.48,36.60,'hanwei','古邯郸区域参考'],
  ['蓟',116.36,39.88,'hanwei','今北京西南古蓟城一带'],
  ['晋阳',112.47,37.71,'hanwei','今太原晋阳古城一带'],
  ['襄平',123.17,41.28,'hanwei','今辽阳一带'],
  ['彭城',117.19,34.26,'junEast','今徐州一带'],
  ['谯',115.78,33.86,'hanwei','今亳州一带'],
  ['合肥',117.28,31.86,'junSouth','汉合肥旧城区域参考，非曹魏新城'],
  ['广陵',119.44,32.39,'junEast','今扬州一带'],
  ['吴',120.62,31.30,'junSouth','今苏州一带'],
  ['山阴',120.58,30.00,'junSouth','会稽郡山阴县，今绍兴一带'],
  ['武昌',114.89,30.39,'jianye','今鄂州一带，鄂改武昌',221],
  ['柴桑',115.93,29.46,'junSouth','今九江附近，治所待核'],
  ['南昌',115.86,28.68,'junSouth','豫章郡南昌县，今南昌一带'],
  ['临湘',112.98,28.20,'junSouth','长沙郡临湘县，今长沙一带'],
  ['泉陵',111.60,26.23,'junSouth','零陵郡泉陵县，今永州一带'],
  ['郴',112.75,25.74,'junSouth','桂阳郡郴县，今郴州一带'],
  ['始安',110.29,25.28,'junSouth','今桂林一带'],
  ['合浦',109.20,21.66,'junNorth','今合浦一带，治所待核'],
  ['羸𨻻',106.06,21.03,'jiaozhi','红河三角洲候选城址，交趾郡治有争议'],
  ['姑臧',102.64,37.93,'hexi','今武威一带'],
  ['张掖',100.45,38.93,'hexi','汉张掖郡治觻得区域参考'],
  ['酒泉',98.51,39.74,'hexi','汉酒泉郡治禄福区域参考'],
  ['敦煌',94.66,40.14,'hexi','汉敦煌郡区域参考'],
  ['新野',112.37,32.51,'shu','今新野一带'],
  ['樊城',112.14,32.07,'shu','襄阳汉水北岸一带'],
  ['公安',112.23,29.80,'zhouyu','今公安一带'],
  ['夷陵',111.29,30.70,'yiling','今宜昌一带'],
  ['滇池',102.75,24.70,'dianchi','今晋城附近，汉滇池县区域参考'],
  ['上庸',110.05,32.26,'junNorth','今竹山一带，古县位置待核'],
  ['房陵',110.74,32.06,'junNorth','今房县一带'],
  ['鱼复',109.56,31.04,'junNorth','今奉节一带，古城位置待核'],
  ['秭归',110.97,30.83,'junSouth','今秭归旧县城一带，古县位置待核'],
  ['僰道',104.63,28.77,'wuchi','今宜宾一带'],
  ['朱提',103.72,27.34,'wuchi','今昭通一带，汉末郡县范围参考'],
  ['味',103.79,25.49,'wuchi','今曲靖一带，蜀汉建宁郡治参考',225],
  ['广信',111.29,23.48,'junNorth','今梧州一带，古县范围待核'],
  ['涿',115.97,39.49,'junNorth','今涿州一带'],
  ['武关',110.70,33.49,'qinchu','今丹凤武关附近',190,280,'pass'],
  ['汉函谷关',112.16,34.74,'guan','今新安东关村附近',190,280,'pass'],
  ['虎牢关',113.19,34.85,'hulao','今荥阳汜水镇附近，关址范围参考',190,280,'pass'],
  ['玉门关',93.86,40.37,'yumen','敦煌小方盘城附近，汉末关址有争议',190,280,'pass'],
  ['阳关',94.06,39.92,'yangguan','敦煌西南古董滩附近，关址参考',190,280,'pass'],
  ['潼关',110.25,34.55,'tongguan','今潼关一带，汉末关址参考',211,280,'pass']
];
const roadRows=[
  ['崤函古道',[[108.89,34.33],[110.10,34.55],[111.20,34.78],[112.16,34.74],[112.65,34.73]],'xiaohan','长安至洛阳的通道，节点之间仅示意'],
  ['秦楚古道',[[108.89,34.33],[109.25,34.16],[110.70,33.49],[111.50,33.30],[112.53,32.99],[112.14,32.01]],'qinchu','经蓝田、武关通往襄阳的区域走向'],
  ['河西走廊',[[102.64,37.93],[101.1,38.2],[100.45,38.93],[99.1,39.4],[98.51,39.74],[94.66,40.14]],'hexi','河西绿洲间的道路走廊，不能作为精确路迹'],
  ['陇西丝路',[[108.89,34.33],[107.6,34.6],[105.3,34.74],[104.0,35.5],[103.0,36.1],[102.64,37.93]],'hexi','经陇山、兰州及乌鞘岭的概略走向'],
  ['湘桂通道',[[112.98,28.20],[111.60,26.23],[110.90,25.95],[110.29,25.28]],'lingqu','湘江至桂林区域，含灵渠水陆联系'],
  ['荆襄通道',[[112.53,32.99],[112.37,32.51],[112.14,32.01],[112.20,30.42]],'jingRoad','宛、襄阳与江陵间的区域联系，具体线路待核'],
  ['三峡通道',[[112.20,30.42],[111.29,30.70],[110.97,30.83],[109.56,31.04]],'yiling','江陵经夷陵、秭归至鱼复的水陆走廊'],
  ['五尺道',[[104.07,30.66],[104.63,28.77],[103.72,27.34],[103.79,25.49],[102.75,24.70]],'wuchi','蜀郡经僰道、朱提通往南中的区域联系']
];
const riverNames={Yangtze:'长江',Yellow:'黄河',Pearl:'珠江',Huai:'淮河',Liao:'辽河',
  Songhua:'松花江',Amur:'黑龙江',Mekong:'湄公河',Salween:'怒江',Irrawaddy:'伊洛瓦底江',Brahmaputra:'雅鲁藏布江',
  Xi:'西江',Bei:'北江',Dong:'东江',Xiang:'湘江',Gan:'赣江',Red:'红河'};
function buildHistory(rows,grid) {
  const sites=siteRows.map(([name,lon,lat,ref,note,from=190,to=280,type='city'])=>({
    name,type,lon,lat,k:grid.at(lon,lat),from,to,
    source:sources[ref==='hanwei'?(
      ['陈留','濮阳'].includes(name)?'junEast':
      ['蓟','晋阳','襄平'].includes(name)?'junNorth':'junCentral'
    ):ref],
    note:note+'。坐标为区域参考，城址及年代需核验。',precision:'regional'
  }));
  const roads=roadRows.map(([name,points,ref,note])=>({name,points,from:190,to:280,
    source:sources[ref],note:note+'。节点连线不代表实测古道。',kind:'schematic'}));
  const rivers=[];
  for(const {props,lines} of rows){
    const name=props.name_en==='Han'&&props.name_zh==='汉水'?'汉水':riverNames[props.name_en];
    if(!name)continue;
    // Split at the geographic boundary. These are modern reference lines only.
    for(const line of lines){
      let points=[];
      function flush(){if(points.length>1)rivers.push({name,points,kind:'modern-reference',
        source:sources.ne,note:'Natural Earth 现代河道参照，不代表汉末河道。'});points=[];}
      for(const p of line){
        if(grid.inBounds(...p))points.push(p.map(x=>Math.round(x*10000)/10000));
        else flush();
      }
      flush();
    }
  }
  return {sites,roads,rivers,sources,notes:'城关和道路为区域示意，秦川已有编辑优先。现代河线仅供参照，不自动生成历史水域。'};
}
function run(){
  const grid=require('../asia-grid.js');
  const rows=readNaturalEarth(fs.readFileSync(path.join(root,'dist/geo/ne.zip')));
  const out=buildHistory(rows,grid);
  fs.writeFileSync(path.join(root,'asia-history.js'),
    '// Generated by tools/build_asia_history.cjs.\nglobalThis.AsiaHistory='+JSON.stringify(out)+';\n');
  console.log('历史城关 '+out.sites.length+'，示意道路 '+out.roads.length+'，现代河段 '+out.rivers.length);
}
if(require.main===module)run();
module.exports={unzip,readNaturalEarth,buildHistory};
