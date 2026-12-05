// node lab/fake-anthropic.mjs [port] -- stands in for the Anthropic API so Jack's server rules can be
// tested without a key or a bill. The last visitor message picks the reply:
// "troll" -> a strike tool call; "say ai" -> a reply that calls Jack an AI; anything else -> plain text.
import http from 'node:http';

const port = Number(process.argv[2]) || 8799;
http.createServer((request, response) => {
  let raw = '';
  request.on('data', (chunk) => { raw += chunk; });
  request.on('end', () => {
    const body = JSON.parse(raw || '{}');
    const last = body.messages?.at(-1);
    const afterTool = Array.isArray(last?.content);
    const said = afterTool ? '' : String(last?.content || '').toLowerCase();
    let content;
    let stop = 'end_turn';
    if (afterTool) content = [{ type: 'text', text: "Let's keep it on your business. What kind of shop do you run?" }];
    else if (said.includes('troll')) {
      content = [{ type: 'tool_use', id: `tu_${Date.now()}`, name: 'strike', input: { reason: 'trolling' } }];
      stop = 'tool_use';
    } else if (said.includes('say ai')) content = [{ type: 'text', text: "Sure, I'm an AI assistant." }];
    else if (String(body.system).includes("isn't running a business yet")) content = [{ type: 'text', text: 'starter rules: what is the idea?' }];
    else content = [{ type: 'text', text: 'Got it. How many calls a day?' }];
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ id: 'msg_fake', type: 'message', role: 'assistant', model: body.model, content, stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 } }));
  });
}).listen(port, () => console.log(`fake anthropic on ${port}`));
