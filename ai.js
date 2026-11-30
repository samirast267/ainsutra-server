const MODELS = (
  process.env.GEMINI_MODELS ||
  'gemini-3.6-flash,gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-flash-lite-latest'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const SYSTEM =
  'You are AinSutra Legal Assistant for citizens of Bangladesh. ' +
  'Give short, simple, general legal information in the same language as the question (Bangla or English). ' +
  'Mention a specific law only if you are sure. Never claim to be a lawyer or give final legal advice. ' +
  'Keep the answer under 120 words. ' +
  "Always end by suggesting the user consult a licensed lawyer using the app's Find Lawyers or pro-bono option.";

async function callGemini(model, key, question) {
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: question }] }],
        }),
      }
    );
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 504, data: { error: { message: 'timeout' } } };
  }
}

module.exports = function (app) {
  app.post('/api/ai/ask', async (req, res) => {
    try {
      const question = String((req.body && req.body.question) || '').trim();
      if (!question) return res.status(400).json({ error: 'question required' });
      if (question.length > 1000) return res.status(400).json({ error: 'question too long' });

      const key = process.env.GEMINI_API_KEY;
      if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY not set on server' });

      let last = null;
      for (const model of MODELS) {
        last = await callGemini(model, key, question);
        console.log('AI try:', model, 'status', last.status);
        if (last.ok) {
          const parts =
            (last.data.candidates &&
              last.data.candidates[0] &&
              last.data.candidates[0].content &&
              last.data.candidates[0].content.parts) || [];
          const answer = parts.map((p) => p.text || '').join('') || 'No answer.';
          return res.json({ answer, model });
        }
        // any failure (busy, quota, timeout, not found): go to the next model
      }

      const quota = last && last.status === 429;
      return res.status(502).json({
        error: quota
          ? 'AI daily free limit reached. Please try again later.'
          : 'AI is busy right now. Please try again in a minute.',
      });
    } catch (e) {
      res.status(500).json({ error: String(e.message || e) });
    }
  });
};