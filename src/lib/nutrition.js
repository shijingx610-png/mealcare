export function pfcBalance({p=0,f=0,c=0}) {
  const values=[p*4,f*9,c*4].map(v=>Number.isFinite(v)&&v>0?v:0);
  const total=values.reduce((a,b)=>a+b,0);
  if(!total) return {p:0,f:0,c:0,total:0};
  const raw=values.map(v=>v/total*100), rounded=raw.map(Math.floor);
  const order=raw.map((v,i)=>({i,r:v-rounded[i]})).sort((a,b)=>b.r-a.r);
  const missing=100-rounded.reduce((a,b)=>a+b,0);
  for(let j=0;j<missing;j++) rounded[order[j].i]++;
  return {p:rounded[0],f:rounded[1],c:rounded[2],total};
}
export function getMacros(items){
  const rows=Array.isArray(items)?items:[];
  const out={cal:0,p:0,f:0,c:0,salt:0,saltComplete:rows.length>0};
  for(const it of rows){
    const q=Number.isFinite(it.qty)&&it.qty>0?it.qty:1;
    for(const k of ['cal','p','f','c']) out[k]+=(Number.isFinite(it[k])&&it[k]>=0?it[k]:0)*q;
    if(Number.isFinite(it.salt)&&it.salt>=0) out.salt+=it.salt*q;
    else out.saltComplete=false;
  }
  for(const k of ['cal','p','f','c','salt']) out[k]=Math.round(out[k]*10)/10;
  return out;
}
