import { checkPostcodeServiceArea, MAX_SERVICE_TRAVEL_MINUTES, postcodeFromCoordinates } from "@/lib/postcode-server";
import { ensureDispatchSettings } from "@/lib/booking-availability-server";

export const dynamic="force-dynamic";

export async function GET(request:Request) {
  try {
    const params=new URL(request.url).searchParams;
    const postcode=await postcodeFromCoordinates(Number(params.get("latitude")),Number(params.get("longitude")));
    const settings=await ensureDispatchSettings();
    const result=await checkPostcodeServiceArea(postcode,settings.operatingBasePostcode);
    return Response.json({...result,maxTravelMinutes:MAX_SERVICE_TRAVEL_MINUTES},{headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:"We could not use your current location."},{status:400});
  }
}
