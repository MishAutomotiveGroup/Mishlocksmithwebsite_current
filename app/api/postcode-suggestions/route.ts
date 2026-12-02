import { postcodeSuggestions } from "@/lib/postcode-server";

export const dynamic="force-dynamic";

export async function GET(request:Request) {
  try {
    const suggestions=await postcodeSuggestions(new URL(request.url).searchParams.get("query")??"");
    return Response.json({suggestions},{headers:{"Cache-Control":"public, max-age=300, s-maxage=86400"}});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:"We could not load postcode suggestions."},{status:400});
  }
}
