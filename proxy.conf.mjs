// Proxy of the dev server (`npm start`): the requests of the app to /anthropic (AssistantService)
// are answered by Claude, the key never reaching the browser nor the repository:
// - with an API key (ANTHROPIC_API_KEY in the environment or in `.env.local`, ignored by git, see
//   `.env.example`): sent to the Claude API, the key added here;
// - without: by Claude Code on this computer (`claude -p`, the account it is logged in with), through
//   a small local server that answers like the API (only what the app reads: the text of the answer).
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

function apiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const file = new URL('./.env.local', import.meta.url);
  if (!existsSync(file)) return '';
  const line = readFileSync(file, 'utf-8')
    .split(/\r?\n/)
    .find((entry) => entry.trim().startsWith('ANTHROPIC_API_KEY='));
  return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '') : '';
}

/**
 * Claude Code: CLAUDE_PATH, else the one of the VS Code extension (the latest), else `claude` on
 * the PATH
 */
function claudePath() {
  if (process.env.CLAUDE_PATH) return process.env.CLAUDE_PATH;
  const extensions = join(homedir(), '.vscode', 'extensions');
  const binary = process.platform === 'win32' ? 'claude.exe' : 'claude';
  if (existsSync(extensions)) {
    const found = readdirSync(extensions)
      .filter((name) => name.startsWith('anthropic.claude-code-'))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((name) => join(extensions, name, 'resources', 'native-binary', binary))
      .find((path) => existsSync(path));
    if (found) return found;
  }
  return 'claude';
}

/**
 * One request of the app (Messages API: system, one user message, a JSON schema) answered by
 * `claude -p`: no tools, its own system prompt only, run outside the project (its CLAUDE.md, its
 * settings), nothing kept. The answer: a message holding the JSON as text, as the API gives it.
 */
function askClaudeCode(request) {
  const system = (Array.isArray(request.system) ? request.system.map((block) => block.text) : [request.system ?? '']).join('\n\n');
  const said = request.messages.map((message) => (typeof message.content === 'string' ? message.content : '')).join('\n\n');
  const systemFile = join(tmpdir(), 'greasy-notes-system.txt');
  writeFileSync(systemFile, system, 'utf-8');
  const args = [
    '-p',
    '--output-format', 'json',
    '--tools', '',
    '--system-prompt-file', systemFile,
    '--model', request.model,
    '--no-session-persistence',
    '--strict-mcp-config',
    '--disable-slash-commands',
  ];
  if (request.output_config?.effort) args.push('--effort', request.output_config.effort);
  if (request.output_config?.format?.schema) args.push('--json-schema', JSON.stringify(request.output_config.format.schema));

  return new Promise((resolve, reject) => {
    const child = spawn(claudePath(), args, { cwd: tmpdir(), windowsHide: true });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        const result = JSON.parse(out);
        if (result.is_error) throw new Error(result.result || result.subtype);
        const text = result.structured_output ? JSON.stringify(result.structured_output) : result.result;
        resolve({
          id: `local-${result.session_id}`,
          type: 'message',
          role: 'assistant',
          model: request.model,
          content: [{ type: 'text', text }],
          stop_reason: 'end_turn',
          stop_sequence: null,
          usage: { input_tokens: 0, output_tokens: 0 },
        });
      } catch (error) {
        reject(new Error(`claude -p (exit ${code}): ${error.message} ${err}`.trim()));
      }
    });
    child.stdin.end(said);
  });
}

/** The local server answering like the API, on a free port */
async function startClaudeCodeBridge() {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      res.setHeader('content-type', 'application/json');
      try {
        const answer = await askClaudeCode(JSON.parse(body));
        res.end(JSON.stringify(answer));
      } catch (error) {
        console.error('[proxy] Claude Code:', error.message);
        // 422: not retried by the SDK (a failed run would fail again)
        res.statusCode = 422;
        res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: error.message } }));
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

const key = apiKey();
const target = key ? 'https://api.anthropic.com' : await startClaudeCodeBridge();
console.log(
  key
    ? '[proxy] Live voice understood by the Claude API (key from the environment or .env.local).'
    : `[proxy] No API key: live voice understood by Claude Code on this computer (${claudePath()}).`,
);

export default {
  '/anthropic': {
    target,
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/anthropic/, ''),
    configure: (proxy) => {
      proxy.on('proxyReq', (request) => {
        // The placeholder key of the browser replaced by the real one (none for Claude Code)
        if (key) request.setHeader('x-api-key', key);
        else request.removeHeader('x-api-key');
        request.removeHeader('origin');
        request.removeHeader('referer');
      });
    },
  },
};
