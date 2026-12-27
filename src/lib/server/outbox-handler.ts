import { isSameSecret } from "./visitor";

export async function handleOutbox(request: Request, secret: string | undefined, drain: () => Promise<number>) {
  if (!secret || secret.length < 32 || !isSameSecret(request.headers.get("authorization") ?? "", "Bearer " + secret)) {
    return new Response(null, { status: 401 });
  }
  try {
    return Response.json({ processed: await drain() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
