'use strict';
const assert=require('node:assert/strict');
const E=require('../app/src/main/assets/engine.js');
require('../app/src/main/assets/upgrade.js');
require('../app/src/main/assets/nmck-advanced.js');
const S=require('../app/src/main/assets/sheet-engine.js');
require('../app/src/main/assets/nmck-template.js');
S.setEngine(E);
let runs=0;
for(const offers of [3,4,5])for(const lots of [1,2,3])for(let i=0;i<50;i++){
 const task=E.generate('nmck','hard',{offers,lots}),w=S.create(task),sh='НМЦК';
 const avg=S.col(4+offers),sd=S.col(5+offers),cv=S.col(6+offers),cal=S.col(7+offers),unit=S.col(8+offers),amount=S.col(9+offers);
 task.rows.forEach((r,j)=>{
  const row=6+j,range='E'+row+':'+S.col(3+offers)+row;
  const formulas=[
   [avg,'=СРЗНАЧ('+range+')'],[sd,'=СТАНДОТКЛОН.В('+range+')'],
   [cv,'='+sd+row+'/'+avg+row+'*100'],[cal,'=ОКРУГЛ('+avg+row+';2)*D'+row],
   [unit,'=ОКРУГЛ('+avg+row+';2)'],[amount,'='+unit+row+'*D'+row]
  ];
  formulas.forEach(([col,form])=>S.write(w,sh,col+row,form));
 });
 S.write(w,sh,amount+(lots+6),'=СУММ('+amount+'6:'+amount+(lots+5)+')');
 let result=S.grade(w);
 assert.equal(result.passed,result.total,'Valid spreadsheet formulas must pass');
 // A branch not taken must never cause a division-by-zero error.
 S.write(w,sh,avg+'6','=ЕСЛИ(D6>0;СРЗНАЧ(E6:'+S.col(3+offers)+'6);1/0)');
 assert.equal(S.grade(w).passed,w.targets.length);
 // Matching answer without a cell reference must prompt user to use a real formula.
 const target=w.targets.find(x=>x.id==='n0avg');
 S.write(w,sh,target.addr,'='+target.answer);
 assert.equal(S.grade(w).results.find(x=>x.id==='n0avg').status,'need-formula');
 S.write(w,sh,target.addr,'=0');
 assert.equal(S.grade(w).results.find(x=>x.id==='n0avg').status,'bad');
 runs++;
}
const budget=E.generate('budget','medium'),book=S.create(budget),any=book.targets.find(x=>x.formula);
S.write(book,any.sheet,any.addr,'=ЕСЛИ(1=0;1/0;7)');
assert.equal(S.value(book,any.sheet,any.addr),7);
assert.notEqual(S.value(book,any.sheet,any.addr),'#ДЕЛ/0!');

const roundTask=E.generate('nmck','medium',{offers:3,lots:1});
const roundWorkbook=S.create(roundTask),cell=roundWorkbook.targets[0];
for(const [expression,expected] of [
 ['=ROUND(10.075;2)',10.08],['=ROUND(-10.075;2)',-10.08],['=ROUND(125;-1)',130],['=ROUND(-125;-1)',-130],['=ROUND(1.004999;2)',1],['=ROUND(1e-8;10)',1e-8],['=ROUND(-1.5;0)',-2],['=ROUND(-2.5;0)',-3],
 ['=ОКРУГЛ(-1.005;2)',-1.01],['=ROUND(1.005;2)',1.01]
]){
 S.write(roundWorkbook,cell.sheet,cell.addr,expression);
 assert.equal(S.value(roundWorkbook,cell.sheet,cell.addr),expected,'Excel ROUND mismatch: '+expression);
}

const localeTask=E.generate('nmck','easy',{offers:3,lots:1});
const localeWorkbook=S.create(localeTask),localeTarget=localeWorkbook.targets[0];
for(const [expression,expected] of [
 ['=1,25*2',2.5],
 ['=ОКРУГЛ(1,235;2)',1.24],
 ['=SUM(1,2)',3],
 ['=IF(1=1;0,5;1/0)',0.5],
 ['=ЕСЛИ(0;1/0;2,25)',2.25]
]){
 S.write(localeWorkbook,localeTarget.sheet,localeTarget.addr,expression);
 assert.equal(S.value(localeWorkbook,localeTarget.sheet,localeTarget.addr),expected,'Decimal comma formula failed: '+expression);
}
for(const expression of ['=Q1','=R20','=E999','=SUM(E6:Z6)','=SUM(E6:E999)']){
 S.write(localeWorkbook,localeTarget.sheet,localeTarget.addr,expression);
 assert.equal(S.value(localeWorkbook,localeTarget.sheet,localeTarget.addr),'#REF!','Out-of-sheet reference must be an error: '+expression);
}
S.write(localeWorkbook,localeTarget.sheet,localeTarget.addr,'=SUM(E6:G6)');
assert.equal(S.value(localeWorkbook,localeTarget.sheet,localeTarget.addr),localeTask.rows[0].prices.reduce((a,b)=>a+b,0));
console.log('PASS:',runs,'NMCK variants and budget: IF lazy evaluation, source formulas, genuine mistakes');

// Percent binds more tightly than exponentiation in Excel.
for(const [expression,expected] of [["=2^50%",Math.sqrt(2)],["=100%^2",1],["=2^200%",4],["=2^3^2",64],["=10%*200",20],["=50%%",0.005],["=2^(50%)",Math.sqrt(2)],["=2^50%+1",Math.sqrt(2)+1],["=-2^2",4],["=2^-2",0.25]]){
 S.write(localeWorkbook,localeTarget.sheet,localeTarget.addr,expression);
 assert.ok(Math.abs(S.value(localeWorkbook,localeTarget.sheet,localeTarget.addr)-expected)<1e-12,'Percent precedence: '+expression);
}

// Conditional numeric comparisons, with blank and text cells kept distinct.
const conditionalBook={sheets:{A:{cols:3,rows:5,values:{A1:{raw:2},A2:{raw:8},A3:{raw:12},A5:{raw:'Доход'},B1:{raw:10},B2:{raw:20},B3:{raw:30},B4:{raw:100},B5:{raw:50},C1:{raw:''}},editable:{C1:true}}}};
for(const [raw,expected] of [["=SUMIF(A1:A5;\">5\";B1:B5)",50],["=COUNTIF(A1:A5;\">=8\")",2],["=СУММЕСЛИ(A1:A5;\"<=8\";B1:B5)",30],["=СЧЁТЕСЛИ(A1:A5;\"<>8\")",2],["=SUMIF(A1:A5;\">7,5\";B1:B5)",50],["=COUNTIF(A1:A5;\"=8\")",1],["=COUNTIF(A1:A5;\"доход\")",1],["=SUMIF(A1:A5;\"=ДОХОД\";B1:B5)",50],["=COUNTIF(A1:A5;\">-1\")",3]]){
 S.write(conditionalBook,'A','C1',raw);
 assert.equal(S.value(conditionalBook,'A','C1'),expected,raw);
}
console.log('PASS conditional numeric and text criteria');
