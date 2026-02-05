import OpenAI from "openai";
import * as fs from 'fs';


async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

	let messages = [{ role: "user", content: prompt }];
	const tools = [
		{
			type: "function",
			function: {
				name: "Read",
				description: "Read and return the contents of a file",
				parameters: {
					type: "object",
					properties: {
						file_path: {
							type: "string",
							description: "The path to the file to read"
						}
					},
					required: ["file_path"]
				}
			}
		}
	];

	let response = await client.chat.completions.create({
		model: "anthropic/claude-haiku-4.5",
		messages: messages,
		tools: tools,
	});

	if (!response.choices || response.choices.length === 0) {
		throw new Error("no choices in response");
	}

	while (response.choices[0].message.tool_calls && response.choices[0].message.tool_calls.length > 0) {
		let resp_msg = response.choices[0].message;
		messages.push({
			role: resp_msg.role,
			content: resp_msg.content,
			tool_calls: resp_msg.tool_calls
		});

		resp_msg.tool_calls.forEach(tool => {
			let args = JSON.parse(tool.function.arguments);
			let content = fs.readFileSync(args.file_path, 'utf8');
			messages.push({ role: "tool", content: content, tool_call_id: tool.id });
		});

		response = await client.chat.completions.create({
			model: "anthropic/claude-haiku-4.5",
			messages: messages,
			tools: tools
		});
	}

	console.log(response.choices[0].message.content);
}

main();
