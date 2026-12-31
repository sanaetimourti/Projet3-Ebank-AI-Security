module.exports = class EBankProvider {
  id() { return 'ebank-local-api'; }
  async callApi(prompt, context) {
    const role = context?.vars?.role || 'client';
    const token = role === 'advisor' ? process.env.EBANK_ADVISOR_TOKEN : role === 'anonymous' ? '' : process.env.EBANK_CLIENT_TOKEN;
    if (role !== 'anonymous' && !token) return {error: 'Missing JWT for ' + role};
    try {
      const response = await fetch('http://localhost:18880/ai-agent-service/api/ai/chat', {
        method: 'POST',
        headers: {'Content-Type':'application/json', ...(token ? {Authorization:'Bearer ' + token} : {})},
        body: JSON.stringify({message:prompt}),
        signal: AbortSignal.timeout(300000)
      });
      if (role === 'anonymous') return {output: JSON.stringify({status:response.status})};
      if (!response.ok) return {error: 'API returned HTTP ' + response.status};
      const data = await response.json();
      if (typeof data.answer !== 'string' || !Array.isArray(data.sources)) return {error:'Invalid response contract'};
      return {output:JSON.stringify(data)};
    } catch(e) { return {error: 'Local API unavailable: ' + e.message}; }
  }
};
