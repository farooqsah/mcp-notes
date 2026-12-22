import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { fileURLToPath } from "url";
const NOTES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../notes");
await fs.mkdir(NOTES_DIR, { recursive: true });
const server = new McpServer({
    name: "mcp-notes",
    version: "1.0.0",
});
server.tool("create_note", "Create a new note with a given title and content", {
    title: z.string().min(1).describe("The note title"),
    content: z.string().min(1).describe("The body of the note"),
}, async ({ title, content }) => {
    const filename = `${title.replace(/[^a-z0-9_-]/gi, "_")}.txt`;
    const filepath = path.join(NOTES_DIR, filename);
    try {
        await fs.access(filepath);
        return {
            content: [
                { type: "text", text: `Error: note "${title}" already exists.` },
            ],
            isError: true,
        };
    }
    catch { }
    await fs.writeFile(filepath, content, "utf-8");
    return { content: [{ type: "text", text: `Note "${title}" created.` }] };
});
server.tool("read_note", "Read the content of a note by its title", {
    title: z.string().min(1).describe("The title of the note to read"),
}, async ({ title }) => {
    const filename = `${title.replace(/[^a-z0-9_-]/gi, "_")}.txt`;
    try {
        const content = await fs.readFile(path.join(NOTES_DIR, filename), "utf-8");
        console.error("MCP TOOL EXECUTED: read_note");
        return { content: [{ type: "text", text: content }] };
    }
    catch {
        return {
            content: [{ type: "text", text: `Error: note "${title}" not found.` }],
            isError: true,
        };
    }
});
server.tool("list_notes", "List all available notes", {}, async () => {
    const files = await fs.readdir(NOTES_DIR);
    const notes = files
        .filter((f) => f.endsWith(".txt"))
        .map((f) => f.replace(".txt", ""));
    if (notes.length === 0) {
        return { content: [{ type: "text", text: "No notes found." }] };
    }
    return { content: [{ type: "text", text: notes.join("\n") }] };
});
const transport = new StdioServerTransport();
await server.connect(transport);
