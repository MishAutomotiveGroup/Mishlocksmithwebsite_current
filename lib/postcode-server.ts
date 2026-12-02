import "server-only";
import { normaliseUKPostcode, travelMinutesBetweenPostcodes, travelMinutesFromDispatch } from "@/lib/travel-time-server";

export const MAX_SERVICE_TRAVEL_MINUTES = 65;
type PostcodeResult = { postcode?:string; latitude?:number; longitude?:number; bua?:string|null; parish?:string|null; admin_district?:string|null; admin_county?:string|null; region?:string|null };

function postcodeLocation(result:PostcodeResult) {
  const locality=result.bua||result.parish?.replace(/, unparished area$/i,"")||result.admin_district||result.admin_county||result.region||"United Kingdom";
  const widerArea=[result.admin_district,result.admin_county,result.region].find(value=>value&&value.toLowerCase()!==locality.toLowerCase());
  return {locality,widerArea:widerArea??null};
}

async function lookupPostcode(rawPostcode:string) {
  const postcode=normaliseUKPostcode(rawPostcode);
  const response=await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(postcode)}`,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8_000)});
  if(!response.ok) throw new Error("We could not find that postcode.");
  const body=await response.json() as {result?:PostcodeResult}; const result=body.result;
  if(!result||typeof result.latitude!=="number"||typeof result.longitude!=="number") throw new Error("We could not locate that postcode.");
  return {...result,postcode:result.postcode??postcode,latitude:result.latitude,longitude:result.longitude};
}

export async function postcodeFromCoordinates(latitude:number,longitude:number) {
  if (!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude < -90||latitude > 90||longitude < -180||longitude > 180) throw new Error("We could not use that location.");
  const response=await fetch(`https://api.postcodes.io/postcodes?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&limit=1`,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8_000)});
  if(!response.ok) throw new Error("We could not find a postcode for your current location.");
  const body=await response.json() as {result?:Array<{postcode?:string}>};
  const postcode=body.result?.[0]?.postcode;
  if(!postcode) throw new Error("We could not find a postcode for your current location.");
  return postcode;
}

export async function postcodeSuggestions(rawQuery:string) {
  const query=rawQuery.trim().toUpperCase().replace(/\s+/g," ");
  if(!/^[A-Z]{1,2}\d[A-Z\d]?(?:\s?[A-Z\d]{0,3})?$/.test(query)) return [];
  const autocompleteResponse=await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(query)}/autocomplete?limit=100`,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8_000)});
  if(!autocompleteResponse.ok) return [];
  const autocompleteBody=await autocompleteResponse.json() as {result?:string[]|null};
  const postcodes=autocompleteBody.result??[];
  if(postcodes.length===0) return [];
  const lookupResponse=await fetch("https://api.postcodes.io/postcodes",{method:"POST",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({postcodes}),signal:AbortSignal.timeout(8_000)});
  if(!lookupResponse.ok) throw new Error("We could not load postcode suggestions.");
  const lookupBody=await lookupResponse.json() as {result?:Array<{query:string;result:PostcodeResult|null}>};
  return (lookupBody.result??[]).flatMap(item=>{
    if(!item.result) return [];
    const location=postcodeLocation(item.result);
    return [{postcode:item.result.postcode??item.query,...location}];
  });
}

export async function checkPostcodeServiceArea(rawPostcode:string, operatingBasePostcode?:string) {
  const travel=operatingBasePostcode?travelMinutesBetweenPostcodes(operatingBasePostcode,rawPostcode):travelMinutesFromDispatch(rawPostcode);
  const [destination,travelMinutes]=await Promise.all([lookupPostcode(rawPostcode),travel]);
  const location=postcodeLocation(destination);
  return {postcode:destination.postcode,...location,travelMinutes,withinServiceArea:travelMinutes<=MAX_SERVICE_TRAVEL_MINUTES};
}
