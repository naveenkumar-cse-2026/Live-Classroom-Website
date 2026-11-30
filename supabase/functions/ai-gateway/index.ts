// Supabase Edge Function: ai-gateway
// Secure server-side Gemini API proxy for Live AI Classroom (Deno runtime)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-auth-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY') || '';
  if (!apiKey) {
    return new Response(
      JSON.stringify({ ok: false, error: 'GEMINI_API_KEY is not configured in Supabase Edge Function Secrets.' }),
      { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = await req.json();
    const prompt = String(body?.prompt || '').trim();
    const imageBase64 = body?.imageBase64 ? String(body.imageBase64) : null;
    const mimeType = String(body?.mimeType || 'image/jpeg');
    if (!prompt) {
      return new Response(JSON.stringify({ ok: false, error: 'Prompt is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const parts: Array<Record<string, unknown>> = [{ text: prompt.slice(0, 18000) }];
    if (imageBase64) {
      parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 1600 },
        }),
      }
    );

    const data = await res.json().catch(() => ({}));
    if (res.status === 429) {
      return new Response(
        JSON.stringify({ ok: false, quotaExceeded: true, error: 'Free-tier Gemini API quota exceeded. Please try again shortly.' }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: data?.error?.message || `Gemini HTTP ${res.status}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return new Response(JSON.stringify({ ok: true, model: 'gemini-2.5-flash', text }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Edge function error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
