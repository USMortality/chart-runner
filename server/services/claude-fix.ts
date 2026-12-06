import { query } from "@anthropic-ai/claude-agent-sdk";

export async function fixScript(
  script: string,
  errorLog: string,
  filename: string
): Promise<{ fixedScript: string; explanation: string }> {
  const oauthToken = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!oauthToken && !apiKey) {
    throw new Error(
      "Set CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY to enable Claude fixes"
    );
  }

  const claudeEnv = { ...process.env };
  if (oauthToken) {
    claudeEnv.CLAUDE_CODE_OAUTH_TOKEN = oauthToken;
    delete claudeEnv.ANTHROPIC_API_KEY;
  } else {
    claudeEnv.ANTHROPIC_API_KEY = apiKey;
  }

  const prompt = `This R script "${filename}" failed with the following error. Please fix it.

Return ONLY the fixed R script inside a \`\`\`r code block, followed by a brief explanation of what you changed.

## Script
\`\`\`r
${script}
\`\`\`

## Error
\`\`\`
${errorLog}
\`\`\``;

  let response = "";
  for await (const message of query({
    prompt,
    options: {
      // Resolve through Claude Code so OAuth accounts use an available Sonnet model.
      model: "sonnet",
      maxTurns: 1,
      tools: [],
      settingSources: [],
      persistSession: false,
      cwd: "/tmp",
      env: claudeEnv,
    },
  })) {
    if (message.type === "result") {
      if (message.subtype !== "success" || message.is_error) {
        throw new Error(message.result || "Claude Agent SDK request failed");
      }
      response = message.result;
    }
  }

  const codeMatch = response.match(/```r\s*([\s\S]*?)```/i);
  if (!codeMatch) {
    throw new Error("Claude did not return a valid R code block");
  }

  const fixedScript = codeMatch[1]!.trim();
  const explanation = response.slice(codeMatch.index! + codeMatch[0].length).trim();

  return { fixedScript, explanation };
}
