export const NextResponse = {
  json: (body, init = {}) => new Response(JSON.stringify(body), { status: init.status ?? 200 }),
};
