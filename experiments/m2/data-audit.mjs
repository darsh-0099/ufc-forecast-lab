import {parseCSV} from './chronological.mjs';
function audit(rows){
 const ids=new Set(),names=new Map(),aliases=new Map(),events=new Set(),pairs=new Set(),sameDay=new Set(),duplicateFighterDays=new Set(),methods={},outcomes={},missing={},odds={open:0,close:0,openInvalid:0,closeInvalid:0,dateMismatch:0,dateMissing:0,openArithmeticMismatch:0,openArithmeticChecked:0},rank={present:0,onOrAfter:0},errors={duplicateId:0,duplicatePairDay:0,invalidIdentity:0,invalidDate:0}, dates=[];
 const n=x=>x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
 const norm=x=>String(x||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const implied=o=>o<0?-o/(100-o):100/(100+o);
 for(const r of rows){
 if(ids.has(r.fight_id))errors.duplicateId++;ids.add(r.fight_id);
 if(!r.fight_id||!r.f1_id||!r.f2_id||r.f1_id===r.f2_id)errors.invalidIdentity++;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(r.event_date)||!Number.isFinite(Date.parse(r.event_date)))errors.invalidDate++;
 dates.push(r.event_date);events.add(r.event_date+"|"+r.event_name);
 const pair=r.event_date+"|"+[r.f1_id,r.f2_id].sort().join("|");if(pairs.has(pair))errors.duplicatePairDay++;pairs.add(pair);
 const outcome=r.result_f1+"/"+r.result_f2;outcomes[outcome]=(outcomes[outcome]||0)+1;const method=r.finish_type||"(missing)";methods[method]=(methods[method]||0)+1;
 for(const side of ["f1","f2"]){const id=r[side+"_id"],name=norm(r[side+"_name"]);if(!names.has(id))names.set(id,new Set());names.get(id).add(name);if(!aliases.has(name))aliases.set(name,new Set());aliases.get(name).add(id);
 const day=r.event_date+"|"+id;if(sameDay.has(day))duplicateFighterDays.add(day);sameDay.add(day);
 for(const field of ["age","reach_cm","height_cm","stance","tot_sig_str_landed","tot_td_landed","tot_kd","tot_ctrl_sec"]){if(!String(r[side+"_"+field]??"").trim())missing[field]=(missing[field]||0)+1}
 const rd=r[side+"_rank_board_date"];if(rd){rank.present++;if(rd>=r.event_date)rank.onOrAfter++}
 }
 for(const kind of ["open","close"]){const a=n(r["f1_"+kind+"_prob_novig"]),b=n(r["f2_"+kind+"_prob_novig"]);if(a!==null&&b!==null){odds[kind]++;if(a<0||a>1||b<0||b>1||Math.abs(a+b-1)>.00021)odds[kind+"Invalid"]++}}
 if(r.bfo_date){if(r.bfo_date!==r.event_date)odds.dateMismatch++}else if(r.has_odds==="True")odds.dateMissing++;
 const a=n(r.f1_open),b=n(r.f2_open),pa=n(r.f1_open_prob_novig);if(a!==null&&b!==null&&pa!==null&&Math.abs(a)>=100&&Math.abs(b)>=100){odds.openArithmeticChecked++;if(Math.abs(implied(a)/(implied(a)+implied(b))-pa)>.00011)odds.openArithmeticMismatch++}
 }
 dates.sort();return {rows:rows.length,events:events.size,fighters:names.size,dateRange:[dates[0],dates.at(-1)],errors,normalizedNameCollisions:[...aliases.values()].filter(s=>s.size>1).length,idsWithMultipleNormalizedNames:[...names.values()].filter(s=>s.size>1).length,duplicateFighterDays:duplicateFighterDays.size,outcomes,methods,missingFighterRows:missing,rank,odds};
}
export {audit};
