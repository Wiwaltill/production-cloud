// Synthetic complete input/send matrix: no private show data.
export function m32FxFixture(){
 const lines=['#4.0# "FX regression"'];
 for(const [kind,count] of [['ch',32],['auxin',8],['fxrtn',8]])for(let i=1;i<=count;i++){
  const path='/'+kind+'/'+String(i).padStart(2,'0'),fx=kind==='fxrtn';
  lines.push(path+'/config "" 1 OFF'+(kind==='ch'?' '+i:kind==='auxin'?' '+(i<7?32+i:0):''));
  lines.push(path+'/mix ON '+(fx?'0':'-oo')+' '+(fx?'ON':'OFF')+' '+(fx?(i%2?-100:100):0)+' OFF -oo',path+'/grp %00000000 %000000');
  if(fx){lines.push(path+'/eq OFF');for(let band=1;band<=4;band++)lines.push(path+'/eq/'+band+' '+(band===4?'HShv':'PEQ')+' 1000 +0.00 2.0');}
  for(let bus=1;bus<=16;bus++)lines.push(path+'/mix/'+String(bus).padStart(2,'0')+' ON -oo'+(bus%2?' 0 POST 0':''));
 }
 for(let bus=1;bus<=16;bus++){const path='/bus/'+String(bus).padStart(2,'0');lines.push(path+'/config "MixBus '+bus+'" 1 OFF',path+'/mix ON 0 OFF 0 OFF -oo');}
 for(let slot=1;slot<=4;slot++)lines.push('/fx/'+slot+' '+['HALL','DLY','CRS','VRM'][slot-1],'/fx/'+slot+'/source MIX'+(12+slot)+' MIX'+(12+slot));
 lines.push('/main/st/config "" 1 WH','/main/st/mix ON -oo 0');return lines.join('\n')+'\n';
}
