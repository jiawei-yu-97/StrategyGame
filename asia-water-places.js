'use strict';
// Historical water access is attached to existing sites. Coordinates describe
// regional reference points, and paired landing cells are schematic.
globalThis.AsiaWaterPlaces={
 existing:[
  {id:'fort:fancheng',kind:'ferry',rivers:['汉水'],source:'https://zh.wikisource.org/wiki/三國志/卷36',note:'关羽围樊城，水淹于禁军。渡河位置按格网示意。'},
  {id:'fort:zhong',kind:'ferry',rivers:['汉水'],source:'https://zh.wikisource.org/wiki/三國志/卷36',note:'刘备自樊将南渡江。渡河位置按格网示意。'},
  {id:'city:hanzhong',kind:'port',rivers:['汉水'],source:'https://zh.wikisource.org/wiki/三國志/卷40',note:'刘封自汉中乘沔水下。具体登船点未定。'},
  {id:'city:ba',kind:'port',rivers:['长江','嘉陵江'],source:'https://zh.wikisource.org/wiki/三國志/卷32',note:'江州所在长江与嘉陵江交汇地区，岸点按格网示意。'},
  {id:'city:nan',kind:'port',rivers:['长江'],source:'https://zh.wikisource.org/wiki/三國志/卷32',note:'关羽乘船数百艘会江陵，具体岸点为示意。'},
  {id:'place:yufu',kind:'port',rivers:['长江'],source:'https://zh.wikisource.org/wiki/三國志/卷32',note:'鱼复与白帝处三峡西口，岸点为示意。'},
  {id:'fort:bo',kind:'port',rivers:['长江'],source:'https://www.sc.gov.cn/10462/10778/10876/2023/1/16/1235a74c94284404979250f4308dabec/files/宜宾市历史文化名城保护规划-说明书.pdf',note:'僰道位于今宜宾江河汇流地区。岸点为地理示意，汉末具体水运规模待核。'},
  {id:'fort:xia',kind:'port',rivers:['长江'],source:'https://zh.wikisource.org/wiki/三國志/卷58',note:'夷陵战事有水军与沿江行动记载，岸点为示意。'}
 ],
 regional:[
  {id:'port:xiakou',name:'江夏郡-夏口',landmark:'夏口',unitId:'jiangxia',unitName:'江夏郡',lon:114.28,lat:30.57,k:380797,kind:'port',rivers:['长江','汉水'],source:'https://zh.wikisource.org/wiki/三國志/卷55',note:'黄祖以战船守沔口。汉末夏口位于江汉交汇地区，古河口及城址有变迁，格位为区域示意。',pair:true},
  {id:'port:hanjin',name:'汉津',landmark:'汉津',unitId:'nan',unitName:'南郡',lon:112.57,lat:30.765,kind:'ferry',rivers:['汉水'],source:'https://zh.wikisource.org/wiki/三國志/卷32',note:'先主趋汉津与关羽船会。汉津地望有不同解释，格位为沙洋至钟祥一带的示意。',pair:true}
 ],
 paired:['city:nan']
};
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaWaterPlaces;
