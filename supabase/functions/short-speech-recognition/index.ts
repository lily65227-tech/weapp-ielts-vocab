const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders })
  }

  let speech: string, len: number, format: string, rate: number, cuid: string
  try {
    const body = await req.json()
    speech = body.speech
    len = body.len
    format = body.format ?? 'm4a'
    rate = body.rate ?? 16000
    cuid = body.cuid ?? 'ielts-miniprogram-cuid'
    if (!speech) throw new Error('Missing speech')
    if (typeof len !== 'number' || len <= 0) throw new Error('Missing or invalid len')
  } catch (err) {
    return new Response(JSON.stringify({ error: `Invalid request body: ${(err as Error).message}` }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const apiKey = Deno.env.get('INTEGRATIONS_API_KEY')
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const upstream = await fetch(
    'https://app-bo97su0wf9xd-api-Aa2PZnjEw5NL-gateway.appmiaoda.com/server_api',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ format, rate, cuid, speech, len }),
    }
  )

  if (upstream.status === 429 || upstream.status === 402) {
    const errText = await upstream.text()
    return new Response(errText, { status: upstream.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
  if (!upstream.ok) {
    return new Response(JSON.stringify({ error: `Upstream error: ${upstream.status}` }), {
      status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const data = await upstream.json()
  return new Response(JSON.stringify(data), {
    status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
