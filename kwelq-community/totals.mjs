export function totals(items,profiles){
 return [...profiles,{game:'',name:'Unique IDs'}].map(({game,name})=>{
  const relevant=items.filter(r=>!game||r.games.includes(game)||r.matches.some(m=>m.game===game));
  const count=state=>relevant.filter(r=>r.state===state).length;
  return {name,found:relevant.length,eligible:count('eligible'),imported:relevant.filter(r=>r.active&&(!game||r.enabled.includes(game))).length,duplicate:count('duplicate'),rejected:count('rejected'),pending:count('pending'),hidden:count('hidden')};
 });
}
