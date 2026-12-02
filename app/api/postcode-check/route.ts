import { checkPostcodeServiceArea, MAX_SERVICE_TRAVEL_MINUTES } from "@/lib/postcode-server";
import { ensureDispatchSettings } from "@/lib/booking-availability-server";
export const dynamic="force-dynamic";
export async function GET(request:Request) {
  try { const settings=await ensureDispatchSettings(); const result=await checkPostcodeServiceArea(new URL(request.url).searchParams.get("postcode")??"",settings.operatingBasePostcode); return Response.json({...result,maxTravelMinutes:MAX_SERVICE_TRAVEL_MINUTES},{headers:{"Cache-Control":"private, no-store"}}); }
  catch(error) { return Response.json({error:error instanceof Error?error.message:"We could not find that postcode."},{status:400}); }
}
