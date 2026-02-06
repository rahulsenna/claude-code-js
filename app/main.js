import OpenAI from "openai";
import * as fs from 'fs';
import * as child_process from 'child_process';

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
		},
		{
			type: "function",
			function: {
				name: "Write",
				description: "Write content to a file",
				parameters: {
					type: "object",
					properties: {
						file_path: {
							type: "string",
							description: "The path of the file to write to"
						},
						content: {
							type: "string",
							description: "The content to write to the file"
						},
					},
					required: ["file_path", "content"]
				}
			}
		},
		{
			type: "function",
			function: {
				name: "Bash",
				description: "Execute a shell command",
				parameters: {
					type: "object",
					required: ["command"],
					properties: {
						command: {
							type: "string",
							description: "The command to execute"
						}
					}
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
			if (tool.function.name === "Read")
				args.content = fs.readFileSync(args.file_path, 'utf8');
			else if (tool.function.name === "Write")
				fs.writeFileSync(args.file_path, args.content, 'utf8');
			else if (tool.function.name === "Bash")
			{
				try
				{
					args.content = child_process.execSync(args.command).toString();
				} catch (err)
				{
					args.content = err.message;
				}
			}
			
			messages.push({ role: "tool", content: args.content, tool_call_id: tool.id });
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
