// Only validated circuit graphs belong in history. Acquisitions and RF enable do not.
const copy=value=>structuredClone(value);
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
function signature(graph,layout=true){
 const nodes=graph.nodes.map(node=>{const next={...node};if(!layout){delete next.x;delete next.z;}return next;}).sort((a,b)=>a.id.localeCompare(b.id));
 const cables=graph.cables.map(cable=>({...cable})).sort((a,b)=>a.id.localeCompare(b.id));
 return JSON.stringify(canonical({...graph,nodes,cables}));
}
export function electricalEqual(a,b){return signature(a,false)===signature(b,false);}
export function createGraphHistory(initial,{limit=40,validate=value=>value}={}){
 if(!Number.isInteger(limit)||limit<1)throw Error('History limit must be a positive integer.');
 let current=copy(validate(copy(initial))),past=[],future=[];
 return {
  get canUndo(){return past.length>0;},get canRedo(){return future.length>0;},
  get current(){return copy(current);},
  commit(value){const next=copy(validate(copy(value)));if(signature(next)===signature(current))return false;past.push(current);if(past.length>limit)past.shift();current=next;future=[];return true;},
  undo(){if(!past.length)return null;future.push(current);current=past.pop();return copy(current);},
  redo(){if(!future.length)return null;past.push(current);current=future.pop();return copy(current);},
  reset(value){current=copy(validate(copy(value)));past=[];future=[];}
 };
}
export function connectionCandidates(graph,endpoint,catalog,connect){
 const valid=new Set();
 if(!endpoint)return valid;
 for(const node of graph.nodes){if(node.stored)continue;for(const port of catalog[node.type].ports){const target=node.id+':'+port.id;if(target===endpoint)continue;try{connect(graph,endpoint,target);valid.add(target);}catch{}}}
 return valid;
}
