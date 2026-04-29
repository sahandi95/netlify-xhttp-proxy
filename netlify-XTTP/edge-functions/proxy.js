// edge-functions/proxy.js

// Pull the upstream origin from Netlify environment settings.
// The default URL is only a sample value, so set BACKEND_URL before deploying.
const REMOTE_ORIGIN = Netlify.env.get("BACKEND_URL") || "https://your-backend-server.com";

export default async function relayRequest(incomingRequest, runtimeContext) {
  try {
    const incomingAddress = new URL(incomingRequest.url);
    // Preserve the requested route and query parameters exactly as received.
    const forwardedRoute = incomingAddress.pathname + incomingAddress.search;
    const destinationAddress = new URL(forwardedRoute, REMOTE_ORIGIN).toString();

    // Duplicate client headers before sending the request upstream.
    const forwardedHeaders = new Headers(incomingRequest.headers);
    forwardedHeaders.delete("host");
    forwardedHeaders.delete("x-forwarded-proto");
    forwardedHeaders.delete("x-forwarded-host");

    // Create the upstream request while keeping the payload as a stream.
    const originRequest = new Request(destinationAddress, {
      method: incomingRequest.method,
      headers: forwardedHeaders,
      body: incomingRequest.body,   // ReadableStream is passed through directly.
      redirect: "manual",
    });

    // Send the request to the configured backend.
    const originResponse = await fetch(originRequest);

    // Rebuild response headers and omit hop-by-hop values.
    const outgoingHeaders = new Headers();
    for (const [headerName, headerValue] of originResponse.headers.entries()) {
      if (!["transfer-encoding", "connection", "keep-alive"].includes(headerName.toLowerCase())) {
        outgoingHeaders.set(headerName, headerValue);
      }
    }

    // Stream the backend response back to the client unchanged.
    return new Response(originResponse.body, {
      status: originResponse.status,
      statusText: originResponse.statusText,
      headers: outgoingHeaders,
    });
  } catch (failure) {
    console.error("Proxy error:", failure);
    return new Response(`Proxy Error: ${failure.message}`, { status: 502 });
  }
}
