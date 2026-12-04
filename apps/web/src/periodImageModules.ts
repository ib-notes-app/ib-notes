// SPDX-License-Identifier: MPL-2.0
import type {DayType,SessionPeriodStatistics,WeeklyDaySummary} from '@ib-field-notes/domain';
import type {ImageModule} from './modularImageCard';
import {imageText as text,imageXml as xml} from './imageCardDrawing';
import {IMAGE_CARD_POLICY} from './imageCardPolicy';
import {formatTickRoundedPrice} from './mapFormatting';
import {wrapShareText} from './shareImageText';
import type {WeeklyMarketDay} from './weeklyMarketFacts';
const c=IMAGE_CARD_POLICY.colors;
export const REVIEW_OUTCOMES=['IBH','IBL','IBB','IBN'] as const;
export const reviewOutcomeNames:Record<DayType,string>={IBH:'High only',IBL:'Low only',IBB:'Both edges',IBN:'Neither edge'};
export const reviewOutcomeColors:Record<DayType,string>={IBH:c.high,IBL:c.low,IBB:c.violet,IBN:c.muted};
export const reviewKnownOutcomes=(s:SessionPeriodStatistics)=>REVIEW_OUTCOMES.reduce((sum,key)=>sum+s.dayTypeCounts[key],0);

type Category={key:string;label:string;count:number;color:string};
/** Descriptive frequency, always with a known-result denominator; not model odds. */
export function reviewDistribution(id:string,title:string,values:Category[],unknown:number):ImageModule{
 const known=values.reduce((n,row)=>n+row.count,0),w=984/values.length;
 const unit=id==='review-closes'?'close':'session';
 const caption=`${known} classified ${unit}${known===1?'':'s'}${unknown?` · ${unknown} unknown`:''}`;
 return {kind:'drawing',id,title,height:184,svg:`<g data-review-distribution="${id}" data-known="${known}" data-unknown="${unknown}">
  ${text(caption,72,23,'metric-label')}
  ${values.map((row,i)=>{const x=48+i*w;return `<g data-review-category="${row.key}" data-count="${row.count}"><rect x="${x+3}" y="40" width="${w-6}" height="130" rx="3" fill="${c.surface}"/>
   <text x="${x+18}" y="70" class="metric-label" style="fill:${row.color}">${xml(row.label)}</text>
   <text x="${x+18}" y="122" class="metric-value" style="font-size:47px">${row.count}</text>
   <text x="${x+w-18}" y="120" text-anchor="end" class="metric-label">${known?Math.round(row.count/known*100)+'%':'—'}</text>
   <rect x="${x+18}" y="148" width="${w-36}" height="5" fill="${c.line}"/>
   <rect x="${x+18}" y="148" width="${known?(w-36)*row.count/known:0}" height="5" fill="${row.color}"/></g>`;}).join('')}</g>`};
}

const dayCount=(n:number)=>`${n} ${n===1?'day':'days'}`;
const right=(value:string,x:number,y:number,style:string)=>`<text x="${x}" y="${y}" text-anchor="end" class="${style}">${xml(value)}</text>`;

export function reviewFollowThrough(s:SessionPeriodStatistics,days:WeeklyDaySummary[]):ImageModule{
 const breaks=days.filter(day=>day.firstBreakSide!==null),total=breaks.length;
 const results=[
  {key:'returns',label:'Returned inside the IB',statuses:breaks.map(day=>day.returnInsideStatus),color:c.pink},
  {key:'midpoint',label:'Reached the IB midpoint',statuses:breaks.map(day=>day.returnDepthStatus.MIDPOINT),color:c.violet},
 ];
 return {kind:'drawing',id:'review-follow-through',title:'What happened after the break?',height:200,svg:`<g data-review-follow-through="true">
  <rect x="48" width="984" height="200" rx="3" fill="${c.estimate}"/>
  ${results.map((result,i)=>{
   const x=72+i*480,yes=result.statuses.filter(status=>status==='YES').length,no=result.statuses.filter(status=>status==='NO').length,unknown=total-yes-no;
   const value=result.key==='returns'?`${yes} of ${total} break days`:dayCount(yes);
   const detail=[...(no?[`No on ${no}`]:[]),...(unknown?[`Unknown on ${unknown}`]:[])].join(' · ')||
    (result.key==='midpoint'?`Of ${total} days with a recorded break`:'');
   return `<g data-review-rate="${result.key}" data-yes="${yes}" data-total="${total}" data-unknown="${unknown}">
    ${text(result.label,x,32,'context-label')}
    <text x="${x}" y="82" class="metric-value" style="font-size:38px;fill:${result.color}">${xml(value)}</text>
    ${detail?text(detail,x,115,'metric-label'):''}</g>`;
  }).join('')}
  <line x1="72" x2="1008" y1="137" y2="137" stroke="${c.estimateBorder}" opacity=".4"/>
  ${text('Which edge broke first?',72,174,'context-label')}
  <text x="480" y="174" class="metric-value" style="font-size:27px;fill:${c.high}">High first ${s.firstBreakCounts.high}</text>
  <text x="690" y="174" class="metric-value" style="font-size:27px;fill:${c.low}">Low first ${s.firstBreakCounts.low}</text>
  ${right(`${total} recorded`,1008,174,'metric-label')}</g>`};
}

export type ReviewForecast=NonNullable<WeeklyMarketDay['forecast']>&{match:boolean|null};
export type ReviewDayRow={key:string;label:string;width:number|null;actual:DayType|null;forecast?:ReviewForecast};
export type ReviewTrendRow={key:string;label:string;sessions:number;known:number;width:number|null;counts:Record<DayType,number>;forecasts:ReviewForecast[]};
function forecastTally(forecasts:ReviewForecast[]){
 const compared=forecasts.filter(forecast=>forecast.match!==null);
 return {total:compared.length,matched:compared.filter(forecast=>forecast.match).length,
  ties:compared.filter(forecast=>forecast.types.length>1).length,early:compared.filter(forecast=>forecast.earlier).length};
}
function forecastSummary(forecasts:ReviewForecast[],sessions:number){
 const {total,matched,ties,early}=forecastTally(forecasts);
 const value=total?`${matched} of ${total} compared ${total===1?'day':'days'} matched a top pick`:forecasts.length?'No recorded results could be compared':'No saved forecasts to compare';
 const detail=total?[...(ties?[`${ties} tied`]:[]),...(early?[`${early} pre-lock`]:[]),...(sessions>total?[`${sessions-total} not compared`]:[])].join(' · '):'';
 return {height:detail?62:34,svg:`<g data-review-forecast-results="true" data-compared="${total}" data-included="${matched}" data-ties="${ties}" data-pre-lock="${early}">
  ${text(value,72,26,'context-label')}${detail?text(detail,72,55,'metric-label'):''}</g>`};
}

function widthBar(row:Pick<ReviewDayRow,'key'|'width'>,max:number,x:number,y:number,w:number){
 if(row.width===null)return '';
 const filled=max?w*row.width/max:0;
 return `<rect x="${x}" y="${y}" width="${w}" height="5" fill="${c.line}"/>
  <rect data-review-width-bar="${xml(row.key)}" x="${x}" y="${y}" width="${filled}" height="5" fill="${c.violet}"/>`;
}
const widthValue=(value:number|null,tick:number)=>value===null?'No IB width':`${formatTickRoundedPrice(value,tick)} pt`;

/** One row pairs the saved top pick and its evidence with the same day's recorded outcome. */
export function reviewDayRows(rows:ReviewDayRow[],tick:number):ImageModule{
 const widths=rows.filter(row=>row.width!==null&&Number.isFinite(row.width)&&row.width>=0);
 const max=Math.max(0,...widths.map(row=>row.width!)),widest=widths.filter(row=>row.width===max);
 const scale=widths.length>1&&max>0
  ? `Full bar = ${widthValue(max,tick)} · ${widest.length===1?widest[0]!.label:`${widest.length} days tied for widest`}` : '';
 const h=99,gap=10;
 const picks=rows.flatMap(row=>row.forecast?[row.forecast]:[]),outcomeX=picks.length?368:653;
 const forecasts=forecastSummary(picks,rows.length),start=forecasts.height+48+(scale?32:0),heading=start-20;
 return {kind:'drawing',id:'review-trend',title:'Days in this week',height:start+rows.length*(h+gap)-gap,svg:`<g data-review-trend="true">
  ${forecasts.svg}
  ${scale?`<text data-review-width-scale="true" x="72" y="${heading-32}" class="metric-label" style="fill:${c.violet}">${xml(scale)}</text>`:''}
  ${text('IB width',72,heading,'metric-label')}${text('Recorded outcome',outcomeX+12,heading,'metric-label')}${picks.length?text('Top saved forecast',659,heading,'metric-label'):''}
  ${rows.map((row,i)=>{
   const y=start+i*(h+gap),color=row.actual?reviewOutcomeColors[row.actual]:c.muted,forecast=row.forecast;
   const outcome=row.actual?`${row.actual} · ${reviewOutcomeNames[row.actual]}`:'Outcome unknown';
   const pick=forecast?.types.join(' / ')??'No saved forecast';
   const detail=forecast?[forecast.earlier?'Pre-lock':'At IB lock',...(forecast.types.length>1?['Tied']:[]),
    forecast.match===null?'Not compared':forecast.match?'Matched':'Missed'].join(' · '):'';
   return `<g data-week-day="${xml(row.key)}" data-ib-width="${row.width===null?'':formatTickRoundedPrice(row.width,tick)}" data-known="${row.actual?1:0}"
    aria-label="${xml(`${row.label}. ${widthValue(row.width,tick)}. ${outcome}${picks.length?`. ${pick}`:''}${forecast?` ${Math.round(forecast.probability*100)}%. ${detail}`:''}`)}">
    <rect x="48" y="${y}" width="984" height="${h}" rx="3" fill="${c.surface}"/>
    ${text(row.label,72,y+28,'context-label')}${text(widthValue(row.width,tick),72,y+63,'metric-value')}
    ${scale?widthBar(row,max,72,y+79,picks.length?260:520):''}
    <rect x="${outcomeX}" y="${y+26}" width="252" height="44" rx="8" fill="${c.inset}"/>
    <text data-review-outcome="${row.actual??'unknown'}" x="${outcomeX+12}" y="${y+55}" class="metric-label" style="font-weight:700;fill:${color}">${xml(outcome)}</text>
    ${picks.length?text(pick,659,y+(forecast?39:56),'context-label'):''}
    ${forecast?right(`${Math.round(forecast.probability*100)}%`,1008,y+39,'metric-value')+text(detail,659,y+72,'metric-label'):''}</g>`;
  }).join('')}</g>`};
}

/** Each subperiod keeps a median width and a real outcome mix across its recorded days. */
export function reviewTrendModule(title:string,rows:ReviewTrendRow[],tick:number,grid=false):ImageModule{
 const columns=grid?2:1,w=grid?486:984,gap=12,h=133;
 const max=Math.max(0,...rows.map(row=>row.width??0));
 const forecasts=rows.flatMap(row=>row.forecasts),showMatches=forecasts.some(forecast=>forecast.match!==null);
 const summary=forecastSummary(forecasts,rows.reduce((total,row)=>total+row.sessions,0)),start=summary.height+42;
 const legend='Width bars compare median IBs'+(rows.some(row=>row.known>1)?' · Lower bars show the mix of known outcomes':'');
 return {kind:'drawing',id:'review-trend',title,height:start+Math.ceil(rows.length/columns)*(h+gap)-gap,svg:`<g data-review-trend="true">
  ${summary.svg}
  ${text(legend,72,start-14,'metric-label')}
  ${rows.map((row,i)=>{
   const x=48+i%columns*(w+gap),y=start+Math.floor(i/columns)*(h+gap),barWidth=w-40;
   const counts=row.known?REVIEW_OUTCOMES.map(key=>`${key} ${row.counts[key]}`):['Outcomes unknown'];
   const coverage=row.known===row.sessions?`${row.sessions} ${row.sessions===1?'session':'sessions'}`:`${row.known}/${row.sessions} classified`;
   const tally=forecastTally(row.forecasts),match=showMatches?tally.total?`${tally.matched}/${tally.total} picks matched`:'No comparisons':'';
   const label=widthValue(row.width,tick);
   let left=x+20;
   const mix=row.known>1?REVIEW_OUTCOMES.map(key=>{
    const width=barWidth*row.counts[key]/row.known,segment=`<rect x="${left}" y="${y+117}" width="${width}" height="5" fill="${reviewOutcomeColors[key]}"/>`;
    left+=width;
    return segment;
   }).join(''):'';
   return `<g data-review-period="${xml(row.key)}" data-ib-width="${row.width===null?'':formatTickRoundedPrice(row.width,tick)}" data-known="${row.known}"
    aria-label="${xml(`${row.label}. Median IB ${label}. ${coverage}. ${counts.join(' · ')}${match?`. ${match}`:''}`)}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${c.surface}"/>
    ${text(row.label,x+20,y+30,'context-label')}${right(label,x+w-20,y+30,'metric-value')}
    ${widthBar(row,max,x+20,y+43,barWidth)}
    ${text(coverage,x+20,y+76,'metric-label')}${match?right(match,x+w-20,y+76,'metric-label'):''}
    ${counts.map((count,idx)=>`<text x="${x+20+idx*(barWidth/4)}" y="${y+103}" class="metric-label" style="fill:${row.known?reviewOutcomeColors[REVIEW_OUTCOMES[idx]!]:c.muted}">${xml(count)}</text>`).join('')}
    ${mix?`<g data-review-outcome-mix="true">${mix}</g>`:''}</g>`;
  }).join('')}</g>`};
}
