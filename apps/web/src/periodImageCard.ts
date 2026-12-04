// SPDX-License-Identifier: MPL-2.0
import type {DayType,WeeklyDaySummary} from '@ib-field-notes/domain';
import {renderModularImageCard,type ImageModule} from './modularImageCard';
import {formatTickRoundedPrice} from './mapFormatting';
import {periodShareSummary,type PeriodShareOptions,type PeriodSummary} from './periodShareSummary';
import {periodMarketFacts} from './weeklyMarketFacts';
import {reviewDayRows,reviewDistribution,reviewFollowThrough,reviewKnownOutcomes,reviewOutcomeColors,reviewOutcomeNames,reviewTrendModule,REVIEW_OUTCOMES,type ReviewForecast,type ReviewTrendRow} from './periodImageModules';
import {imageText as text} from './imageCardDrawing';
import {IMAGE_CARD_POLICY} from './imageCardPolicy';

export const shareOutcomeLabel=(type:DayType|null)=>type===null?'Not recorded':({IBH:'High only',IBL:'Low only',IBB:'Both sides',IBN:'Neither'})[type];
export const shareWidth=(value:number|null,tickSize=.01)=>value===null?'Not recorded':`${formatTickRoundedPrice(value,tickSize)} pt`;
const date=(s:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat('en-US',{...options,timeZone:'UTC'}).format(new Date(`${s}T12:00:00Z`));

/** One aggregate card formula. No intraday quotes, price paths or new forecasts. */
export function buildPeriodImageCard(original:PeriodSummary,instrument:string,commentary:string[]=[],options:PeriodShareOptions={}){
 const view=periodShareSummary(original,options),weekly='weekStart' in view,annual='year' in view;
 const period=weekly?'Weekly':annual?'Annual':'Monthly',tick=options.tickSize??options.sessions?.[0]?.market.tickSize??.01;
 const title=weekly?`${date(view.weekStart,{month:'short',day:'numeric'})}–${date(view.weekEnd,{month:'short',day:'numeric',year:'numeric'})}`:
  annual?view.year:date(view.monthStart,{month:'long',year:'numeric'});
 const metadata=weekly?`${date(view.weekStart,{month:'long'})} · Week ${Math.ceil(Number(view.weekStart.slice(8,10))/7)}`:undefined;
 const count=reviewKnownOutcomes(view);
 const modules:ImageModule[]=[],width=(n:number|null)=>shareWidth(n,tick);
 const widthDays=view.days.filter((day):day is WeeklyDaySummary&{finalIbWidth:number}=>day.finalIbWidth!==null&&Number.isFinite(day.finalIbWidth)&&day.finalIbWidth>=0);
 const widest=widthDays.reduce<typeof widthDays[number]|undefined>((best,day)=>!best||day.finalIbWidth>best.finalIbWidth||
  day.finalIbWidth===best.finalIbWidth&&day.rthDate<best.rthDate?day:best,undefined);
 const median=view.medianIbWidth;
 const standout=widest&&median!==null&&widest.finalIbWidth>median?widest:undefined;
 const widthDifference=standout&&median&&median>0?Math.round((standout.finalIbWidth/median-1)*100):0;
 const hero=standout?{value:width(standout.finalIbWidth),
  label:`Widest IB · ${date(standout.rthDate,{weekday:'short',month:'short',day:'numeric'})}${widthDifference?` · ${widthDifference}% wider than the ${period.toLowerCase()} median`:''}`}:undefined;
 const facts=periodMarketFacts(original,instrument,options);
 if(view.journaledDays){
  const mergedCoverage=view.journaledDays===view.finalIbAvailableDays&&view.journaledDays===count;
  modules.push({kind:'facts',id:'recorded-totals',section:{title:`${period} recorded summary`,rows:[{label:'Coverage',value:'',counters:[
   ...(mergedCoverage?[{label:'Sessions with IB ranges and outcomes',value:view.journaledDays}]:[
    {label:'Recorded sessions',value:view.journaledDays},{label:'Recorded IB ranges',value:view.finalIbAvailableDays},{label:'Classified outcomes',value:count}])]}]}});
  if(count)modules.push(reviewDistribution('review-outcomes',view.incompleteDays?'Which IB edges were recorded as broken?':'Which IB edges broke by the close?',
   REVIEW_OUTCOMES.map(key=>({key,label:`${key} · ${reviewOutcomeNames[key]}`,count:view.dayTypeCounts[key],color:reviewOutcomeColors[key]})),view.unclassifiedDayTypeCount));
  else modules.push({kind:'empty',id:'unknown-outcomes',title:'Outcomes not recorded yet',message:'Unclassified sessions are excluded from outcome percentages.'});
  if(widest)modules.push({kind:'tiles',id:'review-ranges',title:'IB range sizes',tiles:[
   ...(widthDays.some(day=>day.finalIbWidth!==widest.finalIbWidth)?
    [{id:'smallest-ib',label:'Narrowest IB',value:width(Math.min(...widthDays.map(day=>day.finalIbWidth))),role:'low' as const}]:[]),
   {id:'typical-ib',label:widthDays.length===1?'Recorded IB width':'Median IB',value:width(median),role:'width',detail:widthDays.length>1?`${widthDays.length} recorded IBs`:undefined}]});
  const dayCount=(n:number)=>`${n} ${n===1?'day':'days'}`;
  const contexts=[
   ...(facts.typicalOn===null?[]:[{label:`ON median · ${dayCount(facts.days.filter(day=>day.on).length)}`,value:width(facts.typicalOn)}]),
   ...(facts.typicalRth===null?[]:[{label:`RTH median · ${dayCount(facts.days.filter(day=>day.rth).length)}`,value:width(facts.typicalRth)}]),
   ...(weekly&&facts.weekRange!==null?[{label:'Week RTH span',value:width(facts.weekRange)}]:[])];
  if(contexts.length)modules.push({kind:'drawing',id:'review-range-context',title:'',height:weekly?80:52,svg:contexts.map((row,i)=>{const x=72+i*984/contexts.length;return weekly?text(row.label,x,24,'metric-label')+text(row.value,x,62,'metric-value'):
   text(row.label,x,31,'metric-label')+`<text x="${x+984/contexts.length-36}" y="31" text-anchor="end" class="metric-value" style="font-size:29px">${row.value}</text>`;}).join('')});
  if(view.recordedBreakDays)modules.push(reviewFollowThrough(view,view.days));
  const close=view.closeDispositionCounts,closes=close.ABOVE_IBH+close.INSIDE_OR_ON_IB+close.BELOW_IBL;
  if(closes)modules.push(reviewDistribution('review-closes','Where sessions closed relative to IB',[
   {key:'ABOVE_IBH',label:'Above IB high',count:close.ABOVE_IBH,color:IMAGE_CARD_POLICY.colors.high},
   {key:'INSIDE_OR_ON_IB',label:'Inside / on IB',count:close.INSIDE_OR_ON_IB,color:IMAGE_CARD_POLICY.colors.violet},
   {key:'BELOW_IBL',label:'Below IB low',count:close.BELOW_IBL,color:IMAGE_CARD_POLICY.colors.low}],view.unavailableCloseCount));
  const factsByDate=new Map(facts.days.map(day=>[day.date,day]));
  // Count a comparison only when the saved range outcome agrees with the card's recorded result.
  const lookupForecast=(day:WeeklyDaySummary):ReviewForecast|undefined=>{
   const market=factsByDate.get(day.rthDate);
   if(!market?.forecast)return undefined;
   return {...market.forecast,match:market.rth&&market.actual&&market.actual===day.dayType?market.forecast.types.includes(market.actual):null};
  };
  if(weekly){
   const rows=view.days.filter(day=>day.rthDate>=view.weekStart&&day.rthDate<=view.weekEnd).map(day=>({key:day.rthDate,
    label:date(day.rthDate,{weekday:'short',month:'short',day:'numeric'}),width:day.finalIbWidth,actual:day.dayType,forecast:lookupForecast(day)}));
   if(rows.length)modules.push(reviewDayRows(rows.sort((a,b)=>a.key.localeCompare(b.key)),tick));
  }else{
   const subperiods=annual?view.months:view.weeks;
   const rows:ReviewTrendRow[]=subperiods.filter(group=>group.journaledDays).map(group=>{
    const month='month' in group;
    return {key:month?group.month:group.weekStart,label:month?date(group.monthStart,{month:'long'}):`Week of ${date(group.weekStart,{month:'short',day:'numeric'})}`,
     sessions:group.journaledDays,known:reviewKnownOutcomes(group),width:group.medianIbWidth,counts:group.dayTypeCounts,
     forecasts:group.days.flatMap(day=>{const forecast=lookupForecast(day);return forecast?[forecast]:[];})};
   });
   if(rows.length)modules.push(reviewTrendModule(annual?'Months in this year':'Weeks in this month',rows.sort((a,b)=>a.key.localeCompare(b.key)),tick,annual));
  }
 }else modules.push({kind:'empty',id:'empty',title:'No recorded sessions yet',message:'This review will summarize your recorded IB ranges and outcomes.'});
 if(commentary.length)modules.push({kind:'facts',id:'commentary',section:{title:'Selected commentary',layout:'commentary',rows:commentary.map(value=>({label:'',value}))}});
 const notices=['Recorded observations may miss movement between entries.',
  ...(view.upcomingDays.length?[`${view.upcomingDays.length} upcoming ${view.upcomingDays.length===1?'day was':'days were'} excluded.`]:[]),
  ...(view.incompleteDays?[`${view.incompleteDays} ${view.incompleteDays===1?'session remains':'sessions remain'} open or incomplete; recorded results can change.`]:[]),
  ...(weekly&&facts.weekRange!==null?['Week span uses recorded RTH extremes from the same contract.']:[])];
 return renderModularImageCard({title:`${period} review`,instrument,subtitle:title,compactHeader:true,
  hero,modules,notices,
  altText:`${instrument} · ${title}${metadata?' · '+metadata:''}. ${view.journaledDays} recorded sessions, ${count} classified outcomes. ${REVIEW_OUTCOMES.map(key=>`${reviewOutcomeNames[key]} ${view.dayTypeCounts[key]}`).join('. ')}. Median IB ${width(median)}.${hero?` ${hero.value} ${hero.label}.`:''} Recorded returns ${view.returnedInsideAfterBreakDays} of ${view.recordedBreakDays} break days.`});
}
