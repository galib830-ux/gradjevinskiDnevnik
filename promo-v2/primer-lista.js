function journalTextRows(cell){
 const value=cell.textContent||'';
 if(!value)return [];
 const node=cell.firstChild;
 if(!node||node.nodeType!==3)return value.split('\n');
 const range=document.createRange(),rows=[];
 const scale=cell.getBoundingClientRect().width/Math.max(1,cell.offsetWidth);
 const tolerance=Math.max(.1,9*scale);
 let line='',top=null,offset=0;
 for(const char of value){
  const start=offset;offset+=char.length;
  if(char==='\n'){rows.push(line);line='';top=null;continue;}
  range.setStart(node,start);range.setEnd(node,offset);
  const rect=range.getClientRects()[0];
  if(rect&&rect.height>0){
   if(top!==null&&Math.abs(rect.top-top)>tolerance){rows.push(line);line='';top=null;}
   if(top===null)top=rect.top;
  }
  line+=char;
 }
 rows.push(line);
 return rows;
}
function alignJournalRules(root=document){
 for(const body of root.querySelectorAll('.original-sheet .original-body')){
  if(body.dataset.rowLayout==='true')continue;
  const work=body.querySelector('.original-work'),remarks=body.querySelector('.original-remarks');
  if(!work||!remarks)continue;
  const workRows=journalTextRows(work),remarkRows=journalTextRows(remarks);
  const count=Math.max(19,workRows.length,remarkRows.length);
  for(const [cell,rows] of [[work,workRows],[remarks,remarkRows]]){
   const fragment=document.createDocumentFragment();
   for(let index=0;index<count;index++){
    const row=document.createElement('div');
    row.className='journal-writing-row';
    row.textContent=rows[index]||'';
    fragment.append(row);
   }
   cell.replaceChildren(fragment);
  }
  body.querySelector('.journal-rules')?.remove();
  body.dataset.rowLayout='true';
 }
}
function preparePhysicalPrint(){
 const sheets=Array.from(document.querySelectorAll('#view .original-sheet.journal-sheet'));
 if(!sheets.length)return;
 document.getElementById('physicalPrintRoot')?.remove();
 const root=document.createElement('div');root.id='physicalPrintRoot';
 root.style.cssText='display:block;position:absolute;left:-20000px;top:0;width:281.6mm;visibility:hidden;';
 document.body.append(root);
 for(const sheet of sheets){
  const page=document.createElement('div');page.className='physical-print-page';
  const clone=sheet.cloneNode(true);
  clone.style.cssText='position:absolute;top:0;left:0;width:281.6mm;max-width:none;margin:0;transform:none;transform-origin:top left;';
  page.append(clone);root.append(page);
  alignJournalRules(page);
  const pxPerMm=clone.offsetWidth/281.6;
  const height=Math.max(clone.offsetHeight,clone.scrollHeight);
  const scale=Math.min(1,177*pxPerMm/Math.max(1,height));
  clone.style.transform='scale('+scale+')';
  clone.style.left=((281.6*(1-scale))/2)+'mm';
  page.style.height=(height*scale/pxPerMm)+'mm';
 }
 root.removeAttribute('style');
 document.body.classList.add('physical-print-ready');
}
function clearPhysicalPrint(){document.body.classList.remove('physical-print-ready');document.getElementById('physicalPrintRoot')?.remove();}
const viewport=document.querySelector('#preview-viewport'),space=document.querySelector('#preview-space'),sheet=document.querySelector('#view .original-sheet');let zoom=null;function layout(){const w=sheet.offsetWidth,h=sheet.offsetHeight;const fit=Math.min(1,viewport.clientWidth/w);const scale=zoom===null?fit:Math.max(fit,Math.min(2,zoom));sheet.style.transform='scale('+scale+')';space.style.width=w*scale+'px';space.style.height=h*scale+'px';document.querySelector('#zoom-out').disabled=scale<=fit+.001;document.querySelector('#zoom-in').disabled=scale>=1.999;document.querySelector('#zoom-level').textContent=Math.round(scale*100)+'%';return scale;}document.querySelector('#zoom-in').onclick=()=>{zoom=layout()*1.35;layout();};document.querySelector('#zoom-out').onclick=()=>{zoom=layout()/1.35;layout();};document.querySelector('#zoom-fit').onclick=()=>{zoom=null;layout();};document.querySelector('#print-example').onclick=()=>window.print();window.addEventListener('beforeprint',preparePhysicalPrint);window.addEventListener('afterprint',()=>{clearPhysicalPrint();layout();});window.addEventListener('resize',layout);async function start(){await document.fonts?.ready;alignJournalRules(document.querySelector('#view'));layout();}start();