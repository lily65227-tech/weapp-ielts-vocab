/**
 * wenxin-text-generation Edge Function
 * 两种模式：
 *   1. mode=scene  → 根据单词生成情景描述+承接句，返回 JSON { scene, scene_lead }
 *   2. mode=review → 对造句进行语法点评，返回 JSON { corrected, feedback, score }
 */
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const ENDPOINT = 'https://app-bo97su0wf9xd-api-zYkZz8qovQ1L-gateway.appmiaoda.com/v2/chat/completions'

async function callLLM(apiKey: string, messages: Array<{ role: string; content: string }>): Promise<string> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({ messages, enable_thinking: false }),
  })
  if (!response.ok || !response.body) throw new Error(`Upstream error: ${response.status}`)

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf8')
  let fullContent = ''
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const raw = line.slice(6).trim()
      if (raw === '[DONE]') break
      try {
        const chunk = JSON.parse(raw)
        fullContent += chunk.choices?.[0]?.delta?.content ?? ''
      } catch { /* skip */ }
    }
  }
  return fullContent
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: corsHeaders })

  const apiKey = Deno.env.get('INTEGRATIONS_API_KEY')
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let mode: string, word: string, sentence: string, scene: string, scene_lead: string
  try {
    const body = await req.json()
    mode = body.mode
    word = body.word ?? ''
    sentence = body.sentence ?? ''
    scene = body.scene ?? ''
    scene_lead = body.scene_lead ?? ''
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    if (mode === 'scene') {
      // 生成情景描述
      if (!word) throw new Error('Missing word')
      const prompt = `You are an IELTS vocabulary teaching assistant. Generate a short realistic scenario in English for the word "${word}".

Return ONLY valid JSON (no markdown, no extra text) in this exact format:
{
  "scene": "2-3 sentence scene description in English that naturally includes context for using the word",
  "scene_lead": "1 follow-up sentence in English that sets up the student to write the next sentence using the word '${word}'"
}

Requirements:
- scene: 2-3 sentences describing a realistic situation
- scene_lead: 1 sentence that ends naturally, inviting continuation
- The word "${word}" should fit naturally in the continuation sentence
- Academic/professional register suitable for IELTS`

      const raw = await callLLM(apiKey, [{ role: 'user', content: prompt }])
      // 提取 JSON
      const jsonMatch = raw.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error('No JSON in response')
      const result = JSON.parse(jsonMatch[0])
      return new Response(JSON.stringify(result), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (mode === 'review') {
      // 语法点评
      if (!word || !sentence) throw new Error('Missing word or sentence')
      const prompt = `You are an IELTS writing examiner. Evaluate the following student sentence.

Word to use: "${word}"
Context scene: ${scene}
Lead sentence: ${scene_lead}
Student's sentence: "${sentence}"

Return ONLY valid JSON (no markdown, no extra text) in this exact format:
{
  "corrected": "improved version of the student's sentence",
  "feedback": "brief feedback in Chinese (1-2 sentences): grammar accuracy, naturalness, and vocabulary usage",
  "score": <integer 1-5>
}

Scoring guide:
1 = major grammar errors
2 = minor errors, unnatural
3 = correct but plain
4 = correct and natural
5 = native-like, idiomatic

Be encouraging. If the sentence is already good, say so.`

      const raw = await callLLM(apiKey, [{ role: 'user', content: prompt }])
      const jsonMatch = raw.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error('No JSON in response')
      const result = JSON.parse(jsonMatch[0])
      return new Response(JSON.stringify(result), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ error: 'Unknown mode' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
