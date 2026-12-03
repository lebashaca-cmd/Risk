import data from "@/data/risk-commands.json";

export async function GET() {
  return Response.json(data);
}
