import './layout-care.mjs?v=26';
let engine;
export function mathBlock(latex,fallback=''){
 const node=document.createElement('div');node.className='math-display';node.textContent=fallback||latex;
 if(!latex)return node;
 engine??=import('../../SJTU-mmWave-RadarLab/assets/vendor/katex.mjs').then(m=>m.default);
 engine.then(katex=>{katex.render(latex,node,{displayMode:true,throwOnError:true,trust:false,strict:'ignore',output:'htmlAndMathml'});}).catch(()=>{node.textContent=fallback||latex;});
 return node;
}
