#!/usr/bin/env node
import {readFileSync} from "node:fs";

function verifyForecast(doc,evidence){
 const assert=(ok,msg)=>{if(!ok)throw new Error(msg)};
 const keys=["a_ko","a_sub","a_dec","b_ko","b_sub","b_dec"];
 const close=(a,b)=>Math.abs(a-b)<1e-8;
 const prob=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1;
 assert(doc.schema_version===1&&typeof doc.event_id==="string","invalid schema or event id");
 assert(Number.isFinite(Date.parse(doc.forecast_at))&&Date.parse(doc.forecast_at)<Date.parse(doc.event_start),"forecast must precede first bout");
 assert(evidence.event_id===doc.event_id&&evidence.forecast_at===doc.forecast_at,"evidence identity mismatch");
 assert(Array.isArray(doc.fights)&&doc.fights.length>0&&Array.isArray(evidence.fights)&&evidence.fights.length===doc.fights.length,"fight count mismatch");
 assert(Array.isArray(evidence.sources)&&evidence.sources.length>0&&evidence.sources.every(s=>typeof s==="string"&&s.startsWith("https://")),"missing sources");
 const sim=evidence.simulation;
 assert(sim&&Number.isInteger(sim.draws_per_fight)&&sim.draws_per_fight>=100000&&Number.isInteger(sim.seed)&&typeof sim.algorithm==="string","missing simulation metadata");
 assert(sim.total_draws===sim.draws_per_fight*doc.fights.length,"incorrect total draws");
 let state=sim.seed>>>0;
 const ids=new Set();
 for(let i=0;i<doc.fights.length;i++){
  const f=doc.fights[i],e=evidence.fights[i];
  assert(f.fight_id===e.fight_id&&!ids.has(f.fight_id),"fight identity/order mismatch");
  ids.add(f.fight_id);
  assert(typeof f.fighter_a==="string"&&typeof f.fighter_b==="string"&&f.fighter_a!==f.fighter_b,"invalid fighter names");
  assert(prob(f.p_a)&&f.methods&&Object.keys(f.methods).length===6,"invalid forecast");
  const v=keys.map(k=>f.methods[k]);
  assert(v.every(prob)&&close(v.reduce((a,b)=>a+b,0),1)&&close(v[0]+v[1]+v[2],f.p_a),"invalid method distribution");
  const counts=keys.map(k=>e.counts?.[k]);
  assert(counts.every(n=>Number.isInteger(n)&&n>=0)&&counts.reduce((a,b)=>a+b,0)===sim.draws_per_fight,"invalid simulation counts");
  if(sim.algorithm.startsWith("LCG32:")){
   const cumulative=v.map((_,j)=>v.slice(0,j+1).reduce((a,b)=>a+b,0)), actual=[0,0,0,0,0,0];
   for(let j=0;j<sim.draws_per_fight;j++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    let k=cumulative.findIndex(c=>state/4294967296<c);
    actual[k<0?5:k]++;
   }
   assert(actual.every((n,j)=>n===counts[j]),"simulation replay mismatch: "+f.fight_id);
  }
 }
 return {event_id:doc.event_id,fights:doc.fights.length,total_draws:sim.total_draws,exact_replay:sim.algorithm.startsWith("LCG32:")};
}

const [forecastPath,evidencePath]=process.argv.slice(2);
if(!forecastPath||!evidencePath){console.error("Usage: node tools/verify_forecast.mjs FORECAST.json EVIDENCE.json");process.exit(2);}
try {console.log(JSON.stringify(verifyForecast(JSON.parse(readFileSync(forecastPath,"utf8")),JSON.parse(readFileSync(evidencePath,"utf8"))),null,2));} catch(e){console.error(e.message);process.exit(1);}
