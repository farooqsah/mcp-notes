import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import mysql from "mysql2/promise";
import { z } from "zod";

const pool = mysql.createPool({
  host: "localhost",
  user: "mcp_user@localhost",
  password: "test2026",
  database: "mcp_notes",
});

const server = new McpServer({
  name: "sql-mcp-notes",
  version: "2.0.0",
});

server.tool(
  "sql-create_note",
  "Create a new note with a given title and content",
  {
    title: z.string().min(1).describe("Unique title for the note"),
    content: z.string().min(1).describe("Body of the note"),
  },
  async ({ title, content }) => {
    try {
      await pool.execute("INSERT INTO notes (title, content) VALUES (?, ?)", [
        title,
        content,
      ]);
      return { content: [{ type: "text", text: `Note "${title}" created.` }] };
    } catch (err: any) {
      if (err.code === "ER_DUP_ENTRY") {
        return {
          content: [
            { type: "text", text: `Error: note "${title}" already exists.` },
          ],
          isError: true,
        };
      }
      throw err;
    }
  }
);

server.tool(
  "sql-read_note",
  "Read a note by its title",
  {
    title: z.string().min(1).describe("Title of the note to read"),
  },
  async ({ title }) => {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      "SELECT content, created_at FROM notes WHERE title = ?",
      [title]
    );

    if (rows.length === 0) {
      return {
        content: [{ type: "text", text: `Error: note "${title}" not found.` }],
        isError: true,
      };
    }

    const { content, created_at } = rows[0];
    return {
      content: [
        { type: "text", text: `[Created: ${created_at}]\n\n${content}` },
      ],
    };
  }
);
server.tool(
  "sql-list_notes",
  "List all notes with their titles and creation dates",
  {},
  async () => {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      "SELECT title, created_at FROM notes ORDER BY created_at DESC"
    );

    if (rows.length === 0) {
      return { content: [{ type: "text", text: "No notes found." }] };
    }

    const list = rows.map((r) => `- ${r.title} (${r.created_at})`).join("\n");
    return { content: [{ type: "text", text: list }] };
  }
);

server.tool(
  "search_notes",
  "Search notes by keyword across titles and content",
  {
    query: z.string().min(1).describe("Keyword or phrase to search for"),
  },
  async ({ query }) => {
    const like = `%${query}%`;
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      "SELECT title, created_at FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY created_at DESC",
      [like, like]
    );

    if (rows.length === 0) {
      return {
        content: [
          { type: "text", text: `No notes found matching "${query}".` },
        ],
      };
    }

    const list = rows.map((r) => `- ${r.title} (${r.created_at})`).join("\n");
    return { content: [{ type: "text", text: list }] };
  }
);
server.tool(
  "list_tables",
  "List all tables in the MySQL database",
  {},
  async () => {
    const [rows] = await pool.query<mysql.RowDataPacket[]>("SHOW TABLES");

    const tables = rows.map((row) => Object.values(row)[0]);

    return {
      content: [
        {
          type: "text",
          text: tables.length ? tables.join("\n") : "No tables found.",
        },
      ],
    };
  }
);
server.tool(
  "describe_table",
  "Show the columns and structure of a MySQL table",
  {
    table: z.string().min(1).describe("Name of the table"),
  },
  async ({ table }) => {
    // Validate table name before using it in SQL
    if (!/^[a-zA-Z0-9_]+$/.test(table)) {
      return {
        content: [{ type: "text", text: "Invalid table name." }],
        isError: true,
      };
    }

    const [rows] = await pool.query(`DESCRIBE \`${table}\``);

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  }
);

server.tool(
  "execute_query",
  "Execute a read-only SELECT query against MySQL",
  {
    sql: z.string().min(1).describe("A SELECT SQL query"),
  },
  async ({ sql }) => {
    const normalized = sql.trim();

    if (!/^SELECT\b/i.test(normalized)) {
      return {
        content: [{ type: "text", text: "Only SELECT queries are allowed." }],
        isError: true,
      };
    }

    if (normalized.includes(";")) {
      return {
        content: [{ type: "text", text: "Only one SQL statement is allowed." }],
        isError: true,
      };
    }

    const [rows] = await pool.query<mysql.RowDataPacket[]>(normalized);

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  }
);
const transport = new StdioServerTransport();
await server.connect(transport);
