// Experimental independent model. Retrospective research only; no market or current-fight statistics.
function parseCSV(s){
 const rows=[];let row=[],field="",q=false;
 for(let i=0;i<s.length;i++){const c=s[i];if(q){if(c==='"'){if(s[i+1]==='"'){field+='"';i++}else q=false}else field+=c}
 else if(c==='"'&&!field)q=true;else if(c===','){row.push(field);field=""}else if(c==='\n'){row.push(field.replace(/\r$/,""));rows.push(row);row=[];field=""}else field+=c}
 if(q)throw Error("unterminated CSV quote");if(row.length||field){row.push(field.replace(/\r$/,""));rows.push(row)}
 const header=rows.shift();if(!header||new Set(header).size!==header.length)throw Error("invalid header");
 return rows.filter(r=>r.length>1||r[0]).map(r=>{if(r.length!==header.length)throw Error("CSV width mismatch");return Object.fromEntries(header.map((k,i)=>[k,r[i]]))})
}

function buildFeatures(rows){
 const data=[...rows].sort((a,b)=>a.event_date.localeCompare(b.event_date)||a.fight_id.localeCompare(b.fight_id));
 const num=x=>x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
 const seen=new Set(), hist=new Map(),out=[];let skipped=0;
 const fresh=()=>({elo:1500,n:0,w:0,recent:.5,last:null,stats:[0,0,0,0],counts:[0,0,0,0],sos:0,koLoss:0,finishWin:0});
 const get=id=>{if(!hist.has(id))hist.set(id,fresh());return hist.get(id)};
 const vector=(h,date)=>[ (h.elo-1500)/400,Math.log1p(h.n),(h.w+2)/(h.n+4),h.recent,h.last?Math.log1p((Date.parse(date)-Date.parse(h.last))/86400000)/7:0,...h.stats.map((v,i)=>v/(h.counts[i]+3)),h.n?h.sos/h.n/400:0,(h.koLoss+0.5)/(h.n+5),(h.finishWin+1)/(h.n+4),...h.counts.map(c=>Math.log1p(c))];
 for(let i=0;i<data.length;){
 const date=data[i].event_date;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error("invalid date");
 let j=i;while(j<data.length&&data[j].event_date===date)j++;
 const pending=[];
 for(const r of data.slice(i,j)){
 if(!r.fight_id||seen.has(r.fight_id)||!r.f1_id||!r.f2_id||r.f1_id===r.f2_id)throw Error("invalid or duplicate fight identity");seen.add(r.fight_id);
 if(!((r.result_f1==="W"&&r.result_f2==="L")||(r.result_f1==="L"&&r.result_f2==="W"))){skipped++;continue}
 const swap=r.f1_id>r.f2_id, a=swap?r.f2_id:r.f1_id,b=swap?r.f1_id:r.f2_id, h=get(a),k=get(b), y=(swap?r.result_f2:r.result_f1)==="W"?1:0;
 const va=vector(h,date),vb=vector(k,date),elo=1/(1+10**((k.elo-h.elo)/400));
 out.push({id:r.fight_id,date,a,b,y,x:va.map((v,k)=>v-vb[k]),elo});
 const duration=num(r.fight_duration_sec),metrics=["sig_str_landed","kd","td_landed","ctrl_sec"];
 const diffs=metrics.map(m=>{const a=num(r[(swap?"f2":"f1")+"_tot_"+m]),b=num(r[(swap?"f1":"f2")+"_tot_"+m]);return duration>0&&a!==null&&b!==null?(a-b)/(duration/60)/(m==="ctrl_sec"?60:1):null});
 pending.push({h,k,y,elo,he:h.elo,ke:k.elo,diffs,method:r.finish_type});
 }
 // All rows for a calendar date are emitted before any outcomes on that date are used.
 for(const p of pending){const {h,k,y,elo,he,ke,diffs,method}=p;h.elo+=24*(y-elo);k.elo-=24*(y-elo);
 for(const [f,w,opp,sign] of [[h,y,ke,1],[k,1-y,he,-1]]){f.n++;f.w+=w;f.recent=.8*f.recent+.2*w;f.last=date;f.sos+=opp-1500;if(!w&&method==="ko_tko")f.koLoss++;if(w&&["ko_tko","submission"].includes(method))f.finishWin++;diffs.forEach((v,l)=>{if(v!==null){f.stats[l]+=sign*v;f.counts[l]++}})}
 }i=j;
 }return {rows:out,skipped};
}

function train(rows,{epochs=300,lambda=.02,rate=.2}={}){
 if(!rows.length)throw Error("empty training set");const d=rows[0].x.length;
 const scale=Array.from({length:d},(_,i)=>Math.max(.05,Math.sqrt(rows.reduce((s,r)=>s+r.x[i]**2,0)/rows.length)));
 const xs=rows.map(r=>r.x.map((x,j)=>x/scale[j]));let w=Array(d).fill(0);
 const sigmoid=z=>1/(1+Math.exp(-Math.max(-35,Math.min(35,z))));
 for(let e=0;e<epochs;e++){let g=w.map(v=>lambda*v);for(let i=0;i<rows.length;i++){const x=xs[i],err=sigmoid(x.reduce((s,v,j)=>s+v*w[j],0))-rows[i].y;for(let j=0;j<d;j++)g[j]+=err*x[j]/rows.length}w=w.map((v,j)=>v-rate*g[j])}
 return {weights:w,scale};
}

function predict(model,x){return 1/(1+Math.exp(-Math.max(-35,Math.min(35,x.reduce((s,v,j)=>s+v/model.scale[j]*model.weights[j],0)))))}

function evaluate(rows,cutoffs=["2022-01-01","2023-01-01","2024-01-01","2025-01-01","2026-01-01"]){
 const output=[];for(let i=0;i<cutoffs.length;i++){const start=cutoffs[i],end=cutoffs[i+1]||"9999-12-31",past=rows.filter(r=>r.date<start),test=rows.filter(r=>r.date>=start&&r.date<end);if(!past.length||!test.length)continue;const model=train(past);
 const metric=fn=>{let b=0,l=0,c=0,picks=0;for(const r of test){const p=fn(r);b+=(p-r.y)**2;l-=Math.log(Math.max(1e-15,r.y?p:1-p));if(p!==.5){picks++;c+=Number((p>.5)===(r.y===1))}}return {n:test.length,n_picks:picks,brier:b/test.length,log_loss:l/test.length,accuracy:picks?c/picks:null}};
 output.push({start,end,n_train:past.length,model,logistic:metric(r=>predict(model,r.x)),elo:metric(r=>r.elo),constant:metric(()=>.5)});
 }return output;
}

function selfTest(){
 const fight=(id,date,a,b,y)=>({fight_id:id,event_date:date,f1_id:a,f2_id:b,result_f1:y?"W":"L",result_f2:y?"L":"W",fight_duration_sec:"300",finish_type:"decision",f1_tot_sig_str_landed:"30",f2_tot_sig_str_landed:"20"});
 const a=fight("a","2020-01-01","x","y",1),b=fight("b","2020-01-01","x","z",0),c=fight("c","2021-01-01","x","z",1),d=fight("d","2022-01-01","x","y",0);
 const xs=buildFeatures([a,b,c,d]).rows;
 if(xs[0].x.some(Boolean)||xs[1].x.some(Boolean))throw Error("same date leakage");
 const modified=buildFeatures([a,b,{...c,result_f1:"L",result_f2:"W",f1_tot_sig_str_landed:"99"},d]).rows;
 if(JSON.stringify(xs.slice(0,3).map(r=>r.x))!==JSON.stringify(modified.slice(0,3).map(r=>r.x)))throw Error("future or current leakage");
 const swapped=buildFeatures([{...a,f1_id:"y",f2_id:"x",result_f1:"L",result_f2:"W",f1_tot_sig_str_landed:"20",f2_tot_sig_str_landed:"30"},b,c,d]).rows;
 if(JSON.stringify(xs)!==JSON.stringify(swapped))throw Error("orientation bias");
 const model=train(xs.slice(0,3)),p=predict(model,xs[3].x),q=predict(model,xs[3].x.map(v=>-v));
 if(Math.abs(p+q-1)>1e-12)throw Error("symmetry");
 if(evaluate(xs,["2022-01-01"])[0].n_train!==3)throw Error("split");
 if(parseCSV('a,b\n"x,y","a""b"\n')[0].b!=='a"b')throw Error("csv");
 return 6;
}

export {parseCSV,buildFeatures,train,predict,evaluate,selfTest};
