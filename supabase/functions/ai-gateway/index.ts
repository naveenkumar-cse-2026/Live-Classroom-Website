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

    const textPrompt = prompt.slice(0, 18000);
    const input = imageBase64
      ? [
          { type: 'text', text: textPrompt },
          { type: 'image', data: imageBase64.replace(/^data:[^;]+;base64,/, ''), mime_type: mimeType },
        ]
      : textPrompt;

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model: 'gemini-3.8-flash',
        input,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 429) {
      return new Response(
        JSON.stringify({ ok: false, quotaExceeded: true, error: 'Free-tier Gemini API quota exceeded. Please try again shortly.' }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: data?.error?.message || `Gemini Interactions HTTP ${res.status}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let text = '';
    if (typeof data?.output_text === 'string' && data.output_text.trim()) {
      text = data.output_text.trim();
    } else if (Array.isArray(data?.steps)) {
      const parts: string[] = [];
      for (const s of data.steps) {
        if (s?.type === 'model_output' && Array.isArray(s.content)) {
          for (const p of s.content) {
            if (p?.text) parts.push(String(p.text));
          }
        }
      }
      text = parts.join('\n').trim();
    } else if (Array.isArray(data?.outputs)) {
      text = data.outputs.filter((o: Record<string, unknown>) => o && (o.type === 'text' || typeof o.text === 'string')).map((o: Record<string, unknown>) => String(o.text || '')).join('\n').trim();
    }
    return new Response(JSON.stringify({ ok: true, model: 'gemini-3.8-flash', text }), {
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
