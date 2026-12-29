import test from 'node:test';
import assert from 'node:assert/strict';
import {bahrainDate,formatDate,formatMoney,requireBahrainWorkspace,savedLanguage,setDisplayPreferences,DEMO_STORAGE_KEY} from '../../src/locale.ts';
import {blankState,demoState} from '../../src/finance.ts';

test('Bahrain civil date crosses midnight and month boundary at UTC+3',()=>{
 assert.equal(bahrainDate(new Date('2026-10-31T20:59:59Z')),'2026-10-31');
 assert.equal(bahrainDate(new Date('2026-10-31T21:00:00Z')),'2026-11-01');
 assert.equal(formatDate('2026-10-15'),'15 Oct');
});
test('all workspaces use BHD and money always includes three decimal places',()=>{
 assert.equal(blankState().currency,'BHD');assert.equal(demoState().currency,'BHD');
 assert.match(formatMoney(0.001),/BHD\s*0\.001/);
 assert.match(formatMoney(1250.5),/BHD\s*1,250\.500/);
 assert.match(formatMoney(-0.001),/0\.001/);
 assert.notEqual(DEMO_STORAGE_KEY,'northline-demo');
 assert.throws(()=>requireBahrainWorkspace({...blankState(),currency:'USD'}),/preserved/);
});
test('dates and money build each formatter once and still follow the preferences',t=>{
 let built=0;
 const {DateTimeFormat,NumberFormat}=Intl;
 class CountedDates extends DateTimeFormat{constructor(...options:ConstructorParameters<typeof DateTimeFormat>){super(...options);built++;}}
 class CountedMoney extends NumberFormat{constructor(...options:ConstructorParameters<typeof NumberFormat>){super(...options);built++;}}
 t.after(()=>{Object.assign(Intl,{DateTimeFormat,NumberFormat});setDisplayPreferences();});
 Object.assign(Intl,{DateTimeFormat:CountedDates,NumberFormat:CountedMoney});
 const show=()=>[bahrainDate(new Date('2026-10-31T21:00:00Z')),formatDate('2026-10-15'),formatDate('2026-10-15',{month:'long',year:'numeric'}),formatMoney(1.5),formatMoney(1.5,'USD')].map(text=>text.replace(/\s/g,' ')),
  views=[{},{base:'USD'},{language:'ar'},{dateFormat:'ymd'},{language:'ar',dateFormat:'mdy'}] satisfies Parameters<typeof setDisplayPreferences>[0][],
  all=()=>views.map(view=>{setDisplayPreferences(view);return show();});
 const first=all(),after=built;
 assert.ok(after>0);
 assert.deepEqual(all(),first);
 assert.equal(built,after);
 const [english,dollars,arabic,ordered,arabicOrdered]=first;
 assert.deepEqual(english,['2026-11-01','15 Oct','October 2026','BHD 1.500','USD 1.500']);
 assert.equal(dollars?.[3],'USD 1.500');
 assert.match(String(arabic?.[1]),/أكتوبر/);
 assert.notEqual(arabic?.[3],english?.[3]);
 assert.equal(ordered?.[1],'2026 / 10 / 15');
 assert.notEqual(arabicOrdered?.[1],ordered?.[1]);
});
test('the saved start language is English unless it is exactly Arabic',()=>{
 assert.equal(savedLanguage('ar'),'ar');
 for(const value of ['en',null,undefined,'','AR','"ar"','fr',1])assert.equal(savedLanguage(value),'en');
});
